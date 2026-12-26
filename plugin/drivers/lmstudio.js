import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { setTimeout as delay } from 'node:timers/promises'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
export const definition = {
  name: 'LM Studio',
  exe: 'lms',
  provider: 'lmstudio-local',
  port: 1234,
  gateway: 8011,
  extra: [join(homedir(), '.lmstudio/bin/lms')],
  note: 'Install the lms and llmster CLI for windowless service.',
  fields: {
    batch: ['Batch of evaluation', 1, 2048],
    flash: ['Flash Attention · GGUF', 'toggle'],
    kvGPU: ['KV cache on GPU · GGUF', 'toggle'],
  },
}
async function status(r) {
  return JSON.parse(await r.cli(['daemon', 'status', '--json']))
}
export async function check(r) {
  if ((await status(r)).status !== 'not-running')
    throw Error('Close the external session of LM Studio or llmster.')
}
export async function start(r) {
  await check(r)
  r.notice = ''
  let info
  try {
    info = JSON.parse(await r.cli(['daemon', 'up', '--json'], 60000))
  } catch (e) {
    if (r.closing) throw e
    r.notice = 'Headless startup failed. Trying the desktop app.'
    if (
      (await status(r)).status !== 'not-running' ||
      (await r.taken()) ||
      !existsSync('/Applications/LM Studio.app')
    )
      throw Error('Could not start llmster. Check the service and port.')
    await promisify(execFile)('/usr/bin/open', ['/Applications/LM Studio.app'])
    for (let i = 0; i < 60; i++) {
      await delay(500)
      const state = await status(r)
      if (state.status === 'running' && !state.isDaemon) {
        await online(r, state)
        return
      }
    }
    throw Error('App start not confirmed. Check LM Studio.')
  }
  await online(r, info)
}
async function online(r, info) {
  if (!Number.isSafeInteger(info.pid) || info.pid < 2) throw Error('PID LM Studio not confirmed.')
  r.gui = info.isDaemon !== true
  r.daemon = info.pid
  if (!(await r.ok('/api/v1/models')))
    await r.cli(['server', 'start', '--bind', '127.0.0.1', '--port', String(r.port)], 30000)
  await r.wait('/api/v1/models')
}
// A CLI status can precede actual process exit. Never probe the server via lms
// while the old PID is draining: some versions will bootstrap a new daemon.
export async function waitForExit(
  pid,
  alive = (id) => {
    try {
      process.kill(id, 0)
      return true
    } catch (e) {
      return e.code !== 'ESRCH'
    }
  },
  pause = delay,
) {
  for (let i = 0; i < 100; i++) {
    if (!alive(pid)) return
    await pause(200)
  }
  throw Error('LM Studio is still closing. Try again soon.')
}
export async function stop(r, progress = () => {}) {
  if (!r.daemon) return
  const x = await status(r)
  if (x.status === 'not-running') {
    await waitForExit(r.daemon)
    r.daemon = null
    return
  }
  if (x.isDaemon === r.gui || x.pid !== r.daemon)
    throw Error('PID of llmster changed. Check the external service.')
  if (r.gui) {
    progress('Unloading model')
    for (const m of await catalog(r).catch(() => []))
      for (const i of m.live) await r.api('/api/v1/models/unload', { instance_id: i.id })
    await r.cli(['server', 'stop']).catch(() => {})
    const src =
      "ObjC.import('AppKit');var a=$.NSRunningApplication.runningApplicationWithProcessIdentifier(" +
      x.pid +
      ");if(a && ObjC.unwrap(a.executableURL.path).endsWith('/LM Studio.app/Contents/MacOS/LM Studio')) a.terminate"
    await promisify(execFile)('/usr/bin/osascript', ['-l', 'JavaScript', '-e', src], { timeout: 5000 })
  } else {
    // Unloading the owned instance first avoids llmster's long drain on MLX.
    // If the server is already gone, retain the original daemon shutdown path.
    if (r.instance && r.id && r.ready) {
      progress('Unloading model')
      try {
        await r.api('/api/v1/models/unload', { instance_id: r.instance }, 4000)
        r.instance = null
        r.id = ''
        r.ready = false
      } catch {
        // A timeout or an evicted instance must not strand the managed daemon.
      }
      const current = await status(r)
      if (current.status === 'not-running') {
        progress('Waiting for shutdown')
        await waitForExit(x.pid)
        r.daemon = null
        return
      }
      if (!current.isDaemon || current.pid !== x.pid)
        throw Error('PID of llmster changed. Check the external service.')
    }
    progress('Stopping service')
    await r.cli(['daemon', 'down'], 30000)
  }
  progress('Waiting for shutdown')
  await waitForExit(x.pid)
  r.daemon = null
}
function options(reason) {
  return Array.isArray(reason?.allowed_options) ? reason.allowed_options : []
}
export async function catalog(r) {
  return (await r.api('/api/v1/models')).models
    .filter((m) => m.type === 'llm' && !m.remote_host)
    .map((m) => ({
      id: m.key,
      label: m.display_name || m.key,
      bytes: m.size_bytes,
      format: m.format,
      cap: m.max_context_length,
      live: m.loaded_instances || [],
      reason: m.capabilities?.reasoning,
      canDisableThinking: options(m.capabilities?.reasoning).includes('off'),
      thinkingOptions: options(m.capabilities?.reasoning),
    }))
}
// The CLI can start a daemon on its own. Only query while our PID is confirmed.
// Unknown CLI formats must never be treated as evidence of a broken runtime.
export function selectedMLX(output) {
  const found = []
  for (const line of output.replace(/\x1b\[[0-9;]*m/g, '').split(/\r?\n/)) {
    const match = /^\s*(mlx[-\w]*)@(\d+(?:\.\d+){1,3})\s+[✓✔]\s+MLX\s*$/i.exec(line)
    if (match) found.push({ name: match[1], version: match[2] })
  }
  return found.length === 1 ? found[0] : undefined
}

export function classifyLoadError(text) {
  if (/unrecognized image processor|image_processor_type|unsupported (?:architecture|model type)|model type .*not recognized/i.test(text)) return 'compatibility'
  if (/out of memory|insufficient memory|memory limit exceeded|cannot allocate memory/i.test(text)) return 'memory'
  if (/failed to get the python codec|no module named .encodings/i.test(text)) return 'python'
}

export async function loadDiagnostic(r, error) {
  let runtime
  try {
    if (r.daemon) {
      const current = await status(r)
      if (current.status === 'running' && current.pid === r.daemon && current.isDaemon === !r.gui)
        runtime = selectedMLX(await r.cli(['runtime', 'ls'], 3500))
    }
  } catch {}
  const label = 'LM Studio · MLX ' + (runtime?.version || '(Unverified version)') + ' · '
  if (error.loadKind === 'memory') return label + 'Insufficient memory. Reduce the context or choose a smaller model.'
  if (error.loadKind === 'compatibility') return label + 'Model format or image processor not recognized. Verify runtime compatibility.'
  if (error.loadKind === 'python') return label + 'Python initialization failed. Check the selected runtime.'
  return label + 'Loading failed (' + (error.message.match(/HTTP \d{3}/)?.[0] || 'Local error') +
    '). Check the model and log of LM Studio.'
}
export async function load(r, id) {
  const models = await catalog(r),
    m = models.find((x) => x.id === id)
  if (!m) {
    r.models = models
    r.catalogRead = true
    throw Object.assign(Error('LM Studio model absent. Updated catalog.'), {code:'LIM_REMOVED'})
  }
  for (const x of models)
    for (const instance of x.live) await r.api('/api/v1/models/unload', { instance_id: instance.id })
  const p = r.profile
  if (Number.isSafeInteger(m.cap) && m.cap >= 512) p.ctx = Math.min(m.cap, p.ctx)
  const params =
    m.format?.toLowerCase() === 'gguf'
      ? { flash_attention: p.flash, offload_kv_cache_to_gpu: p.kvGPU, eval_batch_size: p.batch }
      : {}
  const result = await r.api('/api/v1/models/load', {
    model: id,
    echo_load_config: true,
    context_length: p.ctx,
    ...params,
  }).catch(async error => {
    if (['mlx','safetensors'].includes(m.format?.toLowerCase()) && /HTTP (?:5\d\d|400|422)$/.test(error.message))
      throw Error(await loadDiagnostic(r, error))
    throw error
  })
  r.attentionReport = m.format?.toLowerCase()==='gguf'&&typeof result.load_config?.flash_attention==='boolean'
    ? {id,flash:result.load_config.flash_attention}:null
  r.context = result.load_config?.context_length ?? result.context_length ?? p.ctx
  const loaded = (await catalog(r)).find(x => x.id === id)
  const instance = loaded?.live.find(x => x.id && (!result.instance_id || x.id === result.instance_id))
  if (!instance) throw Error('LM Studio does not confirm the requested model in memory.')
  r.instance = instance.id
  r.reason = m.reason
}
export function chat(r, b) {
  const allowed = options(r.reason)
  if (allowed.includes('off') && !r.profile.thinking) b.reasoning_effort = 'none'
  if (r.profile.thinking && allowed.includes('medium')) b.reasoning_effort = 'medium'
  b.model = r.instance || b.model
  return { path: '/v1/chat/completions', body: b }
}
export async function resident(r) {
  return (await catalog(r)).find((x) => x.live.length)?.id || ''
}
