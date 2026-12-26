"""Private coli launcher. Only the audited protocol pair needs a STOP workaround."""
import hashlib
import runpy
import sys
import threading
from pathlib import Path

GATEWAY = '783726cf80e5881fc4697995ffcf3b69fe78ed1c75244d7db991553293122baf'
ENGINES = {'bc60ddf903457ac1be7d2b32ef0ed4be3e1c2a170404514bf9cd10cb3ae2d10e'}
MARK = '<|end_message|>'


def digest(path):
    try:
        with open(path, 'rb') as f:
            h = hashlib.sha256()
            for chunk in iter(lambda: f.read(131072), b''):
                h.update(chunk)
            return h.hexdigest()
    except (OSError, TypeError):
        return None


def install(api):
    local = threading.local()
    chat = api.APIHandler.chat_completion
    write = api.Engine._write_frame
    stopped = api.StopFilter.stopped

    def request(handler, body, request_id):
        local.enabled = (handler.headers.get('x-colibri-boundary') == '1'
                         and body.get('stop') == [MARK]
                         and body.get('enable_thinking') is False
                         and body.get('reasoning_effort') == 'none'
                         and not any(body.get(k) for k in ('tools', 'functions', 'response_format')))
        local.matched = False
        try:
            return chat(handler, body, request_id)
        finally:
            local.enabled = local.matched = False

    def matched(filter_):
        result = stopped(filter_)
        if result and getattr(local, 'enabled', False) and filter_.matched == MARK:
            local.matched = True
        return result

    def send(engine, request_id, data, frame):
        # This build discards STOP but exits decode with a normal DONE on CANCEL.
        # Leave gateway accounting, DONE drain, user cancellation and errors intact.
        if (frame == 'STOP' and getattr(local, 'matched', False)
                and data == f'STOP {request_id}\n'.encode()):
            local.matched = False
            if not hasattr(engine, '_dsh_boundary'):
                engine._dsh_boundary = digest(engine.process.args[0]) in ENGINES
            if engine._dsh_boundary:
                return write(engine, request_id, f'CANCEL {request_id}\n'.encode(), 'CANCEL')
        return write(engine, request_id, data, frame)

    api.APIHandler.chat_completion = request
    api.StopFilter.stopped = matched
    api.Engine._write_frame = send


if __name__ == '__main__':
    sys.argv.pop(0)
    root = Path(sys.argv[0]).resolve().parent
    sys.path[0] = str(root)
    if digest(root / 'openai_server.py') == GATEWAY:
        import openai_server
        if digest(openai_server.__file__) == GATEWAY:
            install(openai_server)
    runpy.run_path(sys.argv[0], run_name='__main__')
