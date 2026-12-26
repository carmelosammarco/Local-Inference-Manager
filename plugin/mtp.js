// Only the qwen36 adapter exposes these switches. Never mutate the host environment.
import { execFile } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { promisify } from 'node:util'
import { request } from './experts.js'
import { measureResources } from './monitor.js'
import { isDeepStrictEqual } from 'node:util'

export const mtpLimits = { mtpMode: [0, 2], mtpDepth: [0, 7] }
export const overrideMtp = (env = process.env) =>
  [
    'Q36_MTP',
    'Q36_MTP_DRAFTS',
    'QWEN36_MTP',
    'COLI_DFLASH',
    'COLI_ENGINE',
    'Q36_MTP_FORCE',
    'CACHE_ROUTE',
  ].some((k) => env[k] != null)
export function canMtp(m, p = {}) {
  return (
    m?.arch === 'qwen36' &&
    ['embedded', 'external', 'container'].includes(m.mtp?.kind) &&
    (p['kv-slots'] ?? 1) === 1 &&
    (p.compute !== 2 || (!m.dense && m.mtp.kind === 'container'))
  )
}
export function checkMtp(m, p) {
  if (!p.mtpMode && p.mtpDepth == null) return
  if (m?.arch !== 'qwen36' || (p.mtpMode === 1 && !canMtp(m, p)))
    throw Error('MTP not available with these weights, processing or KV slots.')
  if (p.mtpDepth != null && (p.mtpMode !== 1 || p.compute === 2))
    throw Error('Depth available only with active MTP on the CPU.')
}
export function mtpEnv(m, p = {}, env = process.env) {
  if (m?.arch !== 'qwen36' || !p.mtpMode || overrideMtp(env)) return {}
  checkMtp(m, p)
  if (p.mtpMode === 2) return { Q36_MTP: '0', QWEN36_MTP: '0' }
  const depth = p.mtpDepth ?? (m.dense ? 3 : 1)
  return { Q36_MTP: '1', QWEN36_MTP: '1', Q36_MTP_DRAFTS: depth === 0 ? 'auto' : String(depth) }
}
export function observeMtp(e, line) {
  const r = e.mtp
  if (!r) return
  if (
    /^\[mtp\] (?:the checkpoint's head: a dense MLP |Qwen3\.6 checkpoint head: |the checkpoint's MTP head drafts, )/.test(
      line,
    )
  )
    r.loaded = true
  if (/^\[qwen36-mtp\] the MTP head drafts /.test(line)) r.loaded = true
  if (
    /^\[(?:mtp|qwen36-mtp)\] .*?(?:stays off|drafting off|no drafts:|no MTP head|refusing|failed)/.test(line)
  ) {
    r.unavailable = true
    r.loaded = false
    delete r.last
  }
  const a =
    /^\[qwen36 mtp\] turn [^:]{1,96}: [\d.]+ tokens\/forward \(\d+ forwards per (\d+) tokens\) \| acceptance [\d.]+% \((\d+)\/(\d+) drafts\) \| gate /.exec(
      line,
    )
  if (!a || process.env.COLI_DFLASH) return
  const [tokens, accepted, drafts] = a.slice(1).map(Number)
  if (![tokens, accepted, drafts].every(Number.isSafeInteger) || !drafts || accepted > drafts) return
  r.loaded = true
  r.unavailable = false
  r.last = { tokens, accepted, drafts }
}
const run = promisify(execFile)
export async function pressure() {
  if (process.platform !== 'darwin') return 1
  const { stdout } = await run('/usr/sbin/sysctl', ['-n', 'kern.memorystatus_vm_pressure_level'], {
    timeout: 1500,
  })
  return Number(stdout)
}
export async function compareMtp(e, body, signal, ask = request, level = pressure) {
  const tokens = body.tokens ?? 96
  if (![24, 96].includes(tokens)) throw Error('Select 24 or 96 tokens for the test.')
  const cfg = e.running,
    path = cfg?.selected,
    m = e.models.find((x) => x.path === path && !x.error),
    p = cfg?.profiles[path] || {}
  if (
    body.confirm !== true ||
    !cfg ||
    !e.child ||
    !m ||
    body.modelId !== e.id ||
    m.id !== e.id ||
    !canMtp(m, p) ||
    overrideMtp() ||
    !isDeepStrictEqual(p, e.cfg.profiles[path] || {}) ||
    e.pending ||
    e.forwarding ||
    e.receiving ||
    e.metrics?.active ||
    e.metrics?.queued ||
    e.metrics?.maxOutput < tokens ||
    e.metrics?.context < 256
  )
    throw Error(
      'Start an MTP-compatible model, a KV slot, and an applied profile. Wait until it\'s free.',
    )
  if ((await level()) !== 1) throw Error('Memory pressure not verified or high. Try again with a free system.')
  signal.throwIfAborted()
  const report = (e.mtpReport = { id: e.id, tokens, active: true, step: 'Preparing', rows: [] })
  let stopped = false,
    watcher,
    busy = false
  const guard = new AbortController(),
    cancel = AbortSignal.any([signal, guard.signal])
  async function check() {
    if (busy || guard.signal.aborted) return
    busy = true
    try {
      if ((await level()) !== 1) guard.abort()
    } catch {
      guard.abort()
    } finally {
      busy = false
    }
  }
  try {
    await e.stop()
    stopped = true
    watcher = setInterval(check, 1200)
    for (const enabled of [false, true]) {
      cancel.throwIfAborted()
      const values = { ...p, mtpMode: enabled ? 1 : 2 }
      if (!enabled) delete values.mtpDepth
      const trial = { ...cfg, profiles: { ...cfg.profiles, [path]: values } }
      const label = enabled ? '2/2 · With MTP' : '1/2 · Without MTP'
      report.step = label + ' · Loading'
      await e.start(trial, cancel, true, undefined, true)
      report.step = label + ' · Heating'
      await ask(e, cancel, 0, 10)
      const before = await measureResources(e)
      await check()
      cancel.throwIfAborted()
      const seen = e.mtp?.last
      report.step = label + ' · Measure'
      report.progress = { started: Date.now(), characters: 0 }
      const result = await ask(e, cancel, 2, tokens, report.progress)
      delete report.progress
      const after = await measureResources(e, before)
      // Colibrì emits the turn report after DONE. Ignore a delayed warm-up.
      if (enabled)
        for (let i = 0; i < 10 && (!e.mtp?.last || e.mtp.last === seen || e.mtp.last.tokens <= 10); i++)
          await delay(50, undefined, { signal: cancel })
      const last = seen !== e.mtp?.last && e.mtp?.last?.tokens > 10 ? e.mtp.last : undefined
      report.rows.push({
        ...result,
        enabled,
        observed: !!last,
        accepted: last?.accepted,
        drafts: last?.drafts,
        footprint: after?.footprint,
        cpu: after?.cpu,
        readMB: after?.readMB,
        backend: e.backend || 'original',
      })
      await check()
      cancel.throwIfAborted()
      await e.stop(true)
    }
    const [a, b] = report.rows
    if (!a.observed && b.observed && a.hash === b.hash && a.input === b.input && a.backend === b.backend)
      report.saving = (100 * (a.ms - b.ms)) / a.ms
    else report.uncertain = true
  } catch (err) {
    report.interrupted = true
    if (guard.signal.aborted)
      throw Error(
        'MTP test stopped for memory under pressure or not verifiable. Wait before restarting.',
      )
    if (
      !signal.aborted &&
      (err.name === 'TimeoutError' || err.errors?.some((x) => x.name === 'TimeoutError'))
    )
      throw Error('Comparison timed out. Try again when the system is idle. The chat has not been modified.')
    if (!signal.aborted) throw err
  } finally {
    clearInterval(watcher)
    delete report.progress
    report.step = 'Profile restoration'
    try {
      if (stopped) {
        await e.stop(true)
        if (!e.closed) {
          if (guard.signal.aborted || (await level()) !== 1) {
            report.paused = true
            e.held = true
            e.state = 'On break'
          } else {
            await e.start(cfg, undefined, true, undefined, true)
            report.restored = true
          }
        }
      }
    } catch (err) {
      report.restoreFailed = true
      throw Error('MTP restore failed. Press Start. ' + err.message)
    } finally {
      report.active = false
    }
  }
}
