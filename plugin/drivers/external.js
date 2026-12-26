// macOS only. Process identity is resolved locally, never supplied by the UI.
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { randomUUID } from 'node:crypto'
import { realpathSync } from 'node:fs'
import { basename, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { occupied } from '../runtime.js'
const exec = promisify(execFile)
const app = {
  ollama: '/Applications/Ollama.app/Contents/MacOS/Ollama',
  lmstudio: '/Applications/LM Studio.app/Contents/MacOS/LM Studio',
}
const run = async (cmd, args) =>
  (
    await exec(cmd, args, { timeout: 3500, maxBuffer: 524288, env: { ...process.env, LC_ALL: 'C' } })
  ).stdout.trim()
function same(a, b) {
  try {
    return !!a && !!b && realpathSync(a) === realpathSync(b)
  } catch {
    return false
  }
}
function requireOK(ok, msg = 'Process not verified. Close it from the source app or terminal.') {
  if (!ok) throw Error(msg)
}
export function localListener(output, port) {
  const pids = [...output.matchAll(/^p(\d+)$/gm)].map((m) => Number(m[1]))
  const names = output.split('\n').filter((x) => x.startsWith('n'))
  requireOK(
    pids.length === 1 &&
      names.length &&
      names.includes('n127.0.0.1:' + port) &&
      names.every((x) => ['n127.0.0.1:' + port, 'n[::1]:' + port].includes(x)),
  )
  return pids[0]
}
async function listener(port) {
  return localListener(await run('/usr/sbin/lsof', ['-nP', '-iTCP:' + port, '-sTCP:LISTEN', '-Fpn']), port)
}
async function proc(pid) {
  requireOK(Number.isSafeInteger(pid) && pid > 1 && pid !== process.pid)
  const [meta, files] = await Promise.all([
    run('/bin/ps', ['-p', String(pid), '-o', 'uid=,ppid=,lstart=']),
    run('/usr/sbin/lsof', ['-nP', '-a', '-p', String(pid), '-d', 'txt', '-Fn']),
  ])
  const m = meta.match(/^(\d+)\s+(\d+)\s+(.+)$/)
  const exe = files
    .split('\n')
    .find((x) => x.startsWith('n/'))
    ?.slice(1)
  requireOK(m && +m[1] === process.getuid() && exe)
  return { pid, parent: +m[2], born: m[3], exe }
}
async function lmPids() {
  try {
    return (await run('/usr/bin/pgrep', ['-U', String(process.getuid()), '-x', 'llmster|LM Studio']))
      .split('\n')
      .map(Number)
  } catch {
    return []
  }
}
async function info(r, args) {
  return JSON.parse(await r.cli([...args, '--json'], 6000))
}
export function describe(k, body) {
  if (k === 'ollama') {
    requireOK(Array.isArray(body?.models))
    return {
      state: body.models.length ? 'loaded' : 'idle',
      models: body.models.map((x) => x.name || x.model),
    }
  }
  if (k === 'lmstudio') {
    requireOK(Array.isArray(body?.models) && body.models.every((m) => Array.isArray(m.loaded_instances)))
    const models = body.models.filter((m) => m.loaded_instances.length).map((m) => m.key)
    return { state: models.length ? 'loaded' : 'idle', models }
  }
  if (k === 'colibri') requireOK(body?.status === 'ok' && body.arch && body.scheduler)
  if (k === 'llamacpp') requireOK(body?.default_generation_settings || body?.model_path)
  if (k === 'omlx') requireOK(Array.isArray(body?.data))
  return { state: k === 'omlx' ? 'unknown' : 'loaded', models: [] }
}
async function pythonServer(p, k, script) {
  requireOK(/^python[0-9.]*$/i.test(basename(p.exe)) && script)
  const args = await run('/bin/ps', ['-ww', '-p', String(p.pid), '-o', 'command='])
  const i = args.indexOf(' ' + script + ' ')
  requireOK(
    i > 0 &&
      !/\s-(?:c|m)\s/.test(args.slice(0, i)) &&
      /(?:^|\s)serve(?:\s|$)/.test(args.slice(i + script.length + 2)) &&
      (k === 'colibri' || basename(script) === 'omlx'),
  )
}
async function identify(manager, k, port, open, pids) {
  const r = manager.runs[k]
  if (k !== 'colibri') r.detect()
  if (r)
    requireOK(!(await occupied(r.d.gateway)), 'Gateway already in use. Check out the other Harness sessions.')
  let p,
    desktop,
    usage,
    method = 'term'
  if (k === 'lmstudio') {
    requireOK(pids.length === 1 && r.exe)
    p = await proc(pids[0])
    const state = await info(r, ['daemon', 'status'])
    requireOK(state.status === 'running' && state.pid === p.pid && typeof state.isDaemon === 'boolean')
    if (state.isDaemon && /^llmster(?:[-.].*)?$/.test(basename(p.exe))) method = 'daemon'
    else {
      requireOK(!state.isDaemon && same(p.exe, app.lmstudio))
      method = 'app'
      desktop = p
    }
    if (open) {
      requireOK((await listener(port)) === p.pid)
      const body = await r.api('/api/v1/models', null, 1800)
      if (Array.isArray(body?.models) && body.models.every((m) => Array.isArray(m.loaded_instances)))
        usage = describe(k, body)
    } else {
      // Never wake llmster from passive inspection. A daemon with no
      // HTTP endpoint is not evidence that memory is empty.
      usage = { state: 'unknown', models: [] }
    }
    if (!usage) usage = { state: 'unknown', models: [] }
  } else {
    p = await proc(await listener(port))
    if (k === 'ollama' || k === 'llamacpp') {
      requireOK(same(p.exe, r.exe) && basename(r.exe) === r.d.exe)
      if (k === 'ollama') {
        const args = await run('/bin/ps', ['-ww', '-p', String(p.pid), '-o', 'command='])
        requireOK(/(?:^|\s)serve(?:\s|$)/.test(args))
        if (p.parent > 1 && p.parent !== process.pid) {
          const parent = await proc(p.parent)
          requireOK(!parent.exe.includes('DeepSeek Harness.app/'))
          if (same(parent.exe, app.ollama)) {
            desktop = parent
            method = 'app'
          }
        }
      }
    } else if (k === 'omlx' && same(p.exe, r.exe)) {
      requireOK(
        basename(p.exe) === 'omlx' &&
          /\sserve(?:\s|$)/.test(await run('/bin/ps', ['-ww', '-p', String(p.pid), '-o', 'command='])),
      )
    } else await pythonServer(p, k, k === 'colibri' ? join(manager.engine.c, 'coli') : r.exe)
    const body =
      k === 'colibri'
        ? await (
            await fetch('http://127.0.0.1:' + port + '/health', {
              redirect: 'error',
              signal: AbortSignal.timeout(1800),
            })
          ).json()
        : await r.api({ ollama: '/api/ps', llamacpp: '/props', omlx: '/v1/models' }[k], null, 1800)
    usage = describe(k, body)
  }
  const models = usage.models.filter((x) => typeof x === 'string').sort()
  return { k, port, open, p, desktop, method, state: usage.state, models }
}
export function record(previous, item) {
  const fingerprint = JSON.stringify(item)
  const { state, port, p, models, method } = item
  return {
    item,
    fingerprint,
    public: {
      state,
      port,
      pid: p.pid,
      models: models.slice(0, 3).map((s) => s.slice(0, 100)),
      app: method === 'app',
      confirm: state !== 'idle' || method === 'app',
      token: previous?.fingerprint === fingerprint ? previous.public.token : randomUUID(),
    },
  }
}
export async function discover(manager, k, previous) {
  const r = manager.runs[k]
  if (k === 'colibri' ? manager.engine.server?.listening || manager.engine.child : r.alive) return null
  if(k==='strata'){
    const busy=await occupied(r.port)
    const detected=!busy&&r.detect().exe?await r.driver.external().catch(e=>e):false
    if(detected instanceof Error)return {public:{state:'blocked',reason:detected.message}}
    if(busy||detected)
      return {public:{state:'blocked',reason:busy?'Strata port occupied. Check Service or change the port.':'Quit Strata Desktop (⌘Q) or stop the external server before starting.'}}
    return null
  }
  const port = r?.port || 8000
  const open = await occupied(port)
  const pids = k === 'lmstudio' && process.platform === 'darwin' ? await lmPids() : []
  if (!open && !pids.length) return null
  if(k==='exo')return {public:{state:'blocked',reason:'EXO port occupied. Close the source service or change port.'}}
  if (k === 'unsloth')
    return {
      public: {
        state: 'blocked',
        port,
        reason: 'Busy port. Close External Studio or change the port to Installation.',
      },
    }
  try {
    requireOK(process.platform === 'darwin')
    const item = await identify(manager, k, port, open, pids)
    return record(previous, item)
  } catch (e) {
    const reason = /^(Different port|Gateway already)/.test(e.message)
      ? e.message
      : 'Identity or status not verifiable. Close the service from your application.'
    return { public: { state: 'blocked', port, reason } }
  }
}
export function authorize(previous, current, x) {
  requireOK(
    previous?.public.token &&
      previous.public.token === x.token &&
      current?.fingerprint === previous.fingerprint,
    'Session changed. Update the status and try again.',
  )
  requireOK(!current.public.confirm || x.confirm === true, 'Confirm the termination of the external session.')
  return current.item
}
async function quitApp(p) {
  const script =
    "ObjC.import('AppKit');var a=$.NSRunningApplication.runningApplicationWithProcessIdentifier(" +
    p.pid +
    ');if(a && ObjC.unwrap(a.executableURL.path)===' +
    JSON.stringify(p.exe) +
    ') a.terminate'
  await run('/usr/bin/osascript', ['-l', 'JavaScript', '-e', script])
}
function running(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    return e.code !== 'ESRCH'
  }
}
export async function stopExternal(manager, k, previous, x) {
  const current = await discover(manager, k, previous)
  const { p, port, method, desktop, open } = authorize(previous, current, x)
  requireOK(!manager.closing && !manager.agentBusy?.(), 'Wait for the end of the turn.')
  if (open) requireOK((await listener(port)) === p.pid)
  requireOK(JSON.stringify(await proc(p.pid)) === JSON.stringify(p))
  if (method === 'app') {
    requireOK(JSON.stringify(await proc(desktop.pid)) === JSON.stringify(desktop))
    await quitApp(desktop)
  } else if (method === 'daemon') {
    const r = manager.runs[k]
    const s = await info(r, ['daemon', 'status'])
    requireOK(s.isDaemon === true && s.pid === p.pid)
    if (!open) {
      const server = await info(r, ['server', 'status'])
      requireOK(server.running === false, 'Different port than configured. Check LM Studio.')
    }
    if (current.public.state === 'idle') {
      const rows = await info(r, ['ps'])
      requireOK(Array.isArray(rows) && !rows.length, 'Changed use. Check before closing.')
    }
    requireOK(!manager.agentBusy?.() && !manager.closing)
    await r.cli(['daemon', 'down'], 30000)
  } else process.kill(p.pid, 'SIGTERM')
  for (let i = 0; i < 48; i++) {
    if (!running(p.pid) && (!desktop || !running(desktop.pid)) && !(await occupied(port))) {
      await delay(500)
      if (await occupied(port)) break
      if (k !== 'lmstudio' || !(await lmPids()).length) return
      break
    }
    await delay(250)
  }
  throw Error('Service still active or restarted. Check the app or automatic startup.')
}
