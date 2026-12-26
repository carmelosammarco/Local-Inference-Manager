"""LIM child process. No changes to the user's EXO checkout."""
import os
import secrets
import re
import json
from urllib.parse import unquote
from time import monotonic


def addresses(state, address):
    return [(str(key), iface.interface_type) for key, net in state.node_network.items()
            for iface in net.interfaces if iface.ip_address == address]


def snapshot(node):
    view = node.membership.view()
    state = node._cluster_state()
    me = str(node.node_id)
    leader = str(node.event_router.session_id.master_node_id)
    stable = (view.self_state == "Alive" and view.quorum == "Majority"
              and view.reachable == view.last_known
              and all(m.state not in ("Suspect", "Resuming") for m in view.members))
    primary = bool(node.api and node.master and me == leader and not node.api.paused)
    nodes = []
    for m in view.members:
        if m.state == "Gone" and not m.counted:
            continue
        identity = state.node_identities.get(m.node_id)
        nodes.append(dict(id=str(m.node_id), state=m.state,
                          name=getattr(identity, "friendly_name", "") or str(m.node_id)[-8:]))
    instances = []
    for key, inst in state.instances.items():
        placement = inst.shard_assignments
        runners = [type(state.runners.get(r)).__name__ for r in placement.node_to_runner.values()]
        instances.append(dict(id=str(key), deployment=str(inst.deployment_id), model=str(placement.model_id),
                              nodes=list(map(str, placement.node_to_runner)), failed='RunnerFailed' in runners,
                              ready=bool(runners) and all(r in ("RunnerReady", "RunnerRunning") for r in runners)))
    # Saved deployments can survive a full restart without any live instance.
    deployments = []
    for key, deployment in getattr(state, "deployments", {}).items():
        hold = getattr(deployment, "hold", None)
        waiting = getattr(deployment, "waiting", None)
        deployments.append(dict(id=str(key),
            model=str(getattr(getattr(deployment, "spec", None), "model_id", "")),
            hold=getattr(hold, "kind", "Unknown") if hold else None,
            waiting=getattr(waiting, "kind", "Unknown") if waiting else None))
    # DownloadModel may stay Running after EXO has published DownloadCompleted.
    # Only skip completed transfers. Generation, warmup and active streams still lock the node.
    finished = {str(d.shard_metadata.model_card.model_id) for group in state.downloads.values()
                for d in group if type(d).__name__ == "DownloadCompleted"}
    ongoing = {str(d.shard_metadata.model_card.model_id) for group in state.downloads.values()
               for d in group if type(d).__name__ == "DownloadOngoing"}
    settled = finished - ongoing
    active = sum(t.task_status in ("Running", "Pending") and not (
        type(t).__name__ == "DownloadModel" and str(t.shard_metadata.model_card.model_id) in settled
    ) for t in state.tasks.values())
    runner_only = False
    if node.worker:
        serving = node.worker.serving
        requests = len(serving.open_requests())
        held = sum(map(len, serving.runner_tasks().values()))
        # A runner can still hold Shutdown after its deployment has disappeared.
        # Keep the activity count intact for all consumers, including switch guards.
        runner_only = bool(held and not requests and not active)
        active = max(active, requests, held)
    downloads = [str(d.shard_metadata.model_card.model_id) for d in state.downloads.get(node.node_id, ())
                 if type(d).__name__ == "DownloadOngoing"]
    completed = sorted(finished)
    return dict(completed=completed, downloads=downloads, me=me, leader=leader, stable=stable, primary=primary, nodes=nodes,
                instances=instances, deployments=deployments, active=active, runnerOnly=runner_only)


def matches_switch(state, deployment_id, encoded):
    """Recheck the live placement just before forwarding the deletion."""
    try:
        expected = json.loads(unquote(encoded))
    except (ValueError, TypeError):
        return False
    saved = state["deployments"]
    nodes = state["nodes"]
    if (not state["stable"] or not state["primary"] or state["active"]
            or state["me"] != state["leader"] or len(saved) != 1
            or saved[0]["id"] != deployment_id or saved[0]["waiting"]
            or not any(n["id"] == state["me"] for n in nodes)
            or any(n["state"] != "Alive" for n in nodes)):
        return False
    instances = state["instances"]
    current = instances[0] if instances else None
    if current:
        if (len(instances) != 1 or saved[0]["hold"] or not current["ready"]
                or current["failed"] or current["deployment"] != deployment_id
                or current["model"] != saved[0]["model"]):
            return False
    elif saved[0]["hold"] != "Restored":
        return False
    return expected == dict(model=saved[0]["model"], instance=current["id"] if current else "",
                            nodes=sorted(n["id"] for n in nodes),
                            placement=sorted(current["nodes"]) if current else [],
                            downloads=sorted(state["downloads"]))


def provenance(root):
    import hashlib
    data = {}
    try:
        path = root / ".lim-source.json"
        if path.stat().st_size <= 8192:
            source = json.loads(path.read_text())
            if (isinstance(source, dict) and source.get("repo") == "exo-explore/exo"
                    and re.fullmatch("[0-9a-f]{40}", str(source.get("sha", "")))):
                data["commit"] = source["sha"]
    except (ValueError, OSError):
        pass
    try:
        lock = root / "uv.lock"
        if lock.stat().st_size <= 8388608:
            data["lock"] = hashlib.sha256(lock.read_bytes()).hexdigest()
    except OSError:
        pass
    return data


def launch():
    import sys
    from pathlib import Path
    info = provenance(Path(sys.prefix).parent)
    try:
        from exo.routing.wire import build_id, WIRE_VERSION
        info.update(build=build_id(), wire=WIRE_VERSION)
    except Exception:
        pass
    from exo import main
    from starlette.responses import JSONResponse
    from starlette.datastructures import Headers
    token = ("Bearer " + os.environ.pop("LIM_EXO_KEY")).encode()
    port = os.environ.pop("LIM_EXO_PORT")
    run = main.Node.run

    class Guard:
        def __init__(self, app, node):
            self.app, self.node = app, node
            self.busy = False
            self.sources = {}
            self.launched = None
            self.report_until = 0
            self.other = None

        async def __call__(self, scope, receive, send):
            if scope["type"] == "lifespan":
                return await self.app(scope, receive, send)
            path = scope["path"]
            headers = Headers(scope=scope)
            if path in ("/_exo/serving", "/_exo/serve", "/_exo/deliver", "/node_id") and not headers.get("origin"):
                if path == "/_exo/serve" and scope.get("client"):
                    found = addresses(self.node._cluster_state(), scope["client"][0])
                    key = id(scope)
                    if len(found) == 1:
                        self.sources[key] = found[0][0]
                    try:
                        return await self.app(scope, receive, send)
                    finally:
                        self.sources.pop(key, None)
                return await self.app(scope, receive, send)
            host = headers.get("host")
            local = ((scope.get("client") or ("",))[0] in ("127.0.0.1", "::1")
                     and host in ("127.0.0.1:" + port, "localhost:" + port)
                     and headers.get("origin") in (None, "http://" + host)
                     and headers.get("sec-fetch-site") != "cross-site")
            trusted = local and secrets.compare_digest(headers.get("authorization", "").encode(), token)
            if scope["type"] == "websocket":
                if local and self.node.api:
                    return await self.app(scope, receive, send)
                return await send({"type": "websocket.close", "code": 1008})
            async def reject(reason, code=403):
                return await JSONResponse({"detail": reason}, code)(scope, receive, send)

            method = scope["method"]
            dashboard = (local and self.node.api and headers.get("origin") == "http://" + host
                         and headers.get("sec-fetch-site") in (None, "same-origin"))
            if trusted and method == "GET" and path == "/_lim/status":
                data = snapshot(self.node)
                data["compatibility"] = info.copy()
                if data.get("primary"):
                    # Only the informational version report can be reused.
                    # Membership, requests and deployments above are always fresh.
                    if monotonic() >= self.report_until:
                        self.report_until = monotonic() + 10
                        try:
                            report = await self.node.api.get_devices_on_other_versions()
                            self.other = len(report.devices)
                        except Exception:
                            self.other = None
                    if self.other is not None:
                        data["compatibility"]["other"] = self.other
                data.update(sources=sorted(set(self.sources.values())), dashboard=self.launched)
                data["runnerOnly"] = data.get("runnerOnly", False) and not self.sources and not self.busy
                data["active"] = max(data["active"], len(self.sources), int(self.busy))
                return await JSONResponse(data)(scope, receive, send)
            if local and self.node.api and method in ("GET", "HEAD") and not path.startswith("/_lim"):
                return await self.app(scope, receive, send)
            if not self.node.api or not (trusted or dashboard):
                return await reject('Use the local EXO dashboard.')
            if dashboard and method == "POST" and path == "/onboarding":
                return await self.app(scope, receive, send)
            is_json = headers.get("content-type", "").split(";")[0].strip().lower() == "application/json"
            if dashboard and method == "POST" and path in ("/download/start", "/download/cancel", "/models/add"):
                if not is_json:
                    return await reject('Invalid JSON request.', 415)
                if os.environ.get("EXO_OFFLINE") != "false" and path != "/download/cancel":
                    return await reject('Enable downloads in the EXO panel of LIM and restart the node.')
                return await self.app(scope, receive, send)
            start = method == "POST" and path in ("/instance", "/place_instance") and is_json
            stop = method == "DELETE" and re.fullmatch(r"/instance/([a-zA-Z0-9_-]+)", path)
            resume = method == "POST" and re.fullmatch(r"/deployments/([a-zA-Z0-9_-]+)/resume", path)
            inference = trusted and method == "POST" and path == "/v1/chat/completions"
            if not (start or stop or resume or inference):
                return await reject('For the chat use Local Inference Manager in Harness. Operation not allowed.')
            state = snapshot(self.node)
            if not state["primary"] or not state["stable"]:
                return await reject('Expect a stable cluster and use the primary Mac.', 409)
            if self.busy or state["active"] or self.sources:
                return await reject('EXO is busy. Wait for the end of the work and try again.', 409)
            if start and (state["instances"] or self.node._cluster_state().deployments):
                return await reject('Stop the current model before starting another one.', 409)
            if stop and trusted and "x-lim-switch" in headers:
                if not matches_switch(state, stop[1], headers["x-lim-switch"]):
                    return await reject("Cluster changed. Select the model again.", 409)
            if resume and trusted:
                saved = state["deployments"]
                if (state["instances"] or len(saved) != 1 or saved[0]["id"] != resume[1]
                        or saved[0]["hold"] != "Restored"):
                    return await reject("EXO state changed. Refresh the model list.", 409)
            if resume and any(str(key) != resume[1] for key in self.node._cluster_state().deployments):
                return await reject('Another model is already present.', 409)
            if dashboard and start and os.environ.get("EXO_OFFLINE") != "false":
                # When offline, reject a missing model before EXO creates a stalled deployment.
                from starlette.requests import Request
                raw = await Request(scope, receive).body()
                try:
                    doc = json.loads(raw)
                    obj = doc.get("instance", {})
                    if len(obj) == 1:
                        obj = next(iter(obj.values()))
                    assignment = obj.get("shardAssignments", obj.get("shard_assignments", doc))
                    model = assignment.get("modelId", assignment.get("model_id"))
                except (ValueError, AttributeError, TypeError):
                    return await reject('Invalid model configuration.', 400)
                if model not in state["completed"]:
                    return await reject('Model not available offline. Enable downloads in LIM and restart EXO.')
                original_receive = receive
                pending = True

                async def replay():
                    nonlocal pending
                    if pending:
                        pending = False
                        return {"type": "http.request", "body": raw, "more_body": False}
                    return await original_receive()
                receive = replay

            self.busy = True
            try:
                if not (dashboard and start):
                    return await self.app(scope, receive, send)
                result = bytearray()
                success = False

                async def forward(message):
                    nonlocal success
                    if message["type"] == "http.response.start":
                        success = 200 <= message["status"] < 300
                    elif success and message["type"] == "http.response.body":
                        result.extend(message.get("body", b""))
                        if not message.get("more_body"):
                            try:
                                doc = json.loads(result)
                                self.launched = doc.get("deployment_id") or doc.get("deploymentId")
                            except (ValueError, AttributeError):
                                pass
                    await send(message)
                return await self.app(scope, receive, forward)
            finally:
                self.busy = False

    async def guarded(node):
        (node.api or node.cluster_routes).app.add_middleware(Guard, node=node)
        await run(node)

    main.Node.run = guarded
    main.main()


if __name__ == "__main__":
    launch()
