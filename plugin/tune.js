// Explicit, synthetic local tests only. No chat data or persistent changes.
import { isDeepStrictEqual } from 'node:util'
import { setTimeout as delay } from 'node:timers/promises'
import { canMtp, overrideMtp, pressure } from './mtp.js'
import { override, request, strategies, budget, sizes, expertMax } from './experts.js'
import { measure } from './performance.js'
import { measureResources } from './monitor.js'
import { exported } from './profiles.js'

export function candidates(m, p, metal, external = overrideMtp() || override()) {
  const items = [{ name: 'Current', p: { ...p } }]
  if (external || m.arch !== 'qwen36') return items
  const active = canMtp(m, p)
  if (active) {
    const off = { ...p, mtpMode: 2 }
    delete off.mtpDepth
    items.push({ name: 'MTP off', p: off })
    if (p.mtpMode !== 1) items.push({ name: 'MTP active', p: { ...p, mtpMode: 1 } })
  }
  if (!m.dense && m.canSelectMetal && metal && process.env.COLI_METAL !== '0') {
    const cpu = { ...p, compute: 1 }
    delete cpu.metalCache
    delete cpu.metalMiB
    if (p.compute !== 1) items.push({ name: 'CPU only', p: cpu })
    // Keep the native option and only offer presets this Mac can validate.
    const currentMiB = p.compute === 2 ? budget(p) : null
    for (const mib of sizes(expertMax)) {
      if (currentMiB === mib) continue
      const size = mib / 1024
      const gpu = { ...p, compute: 2, metalCache: size }
      delete gpu.metalMiB
      delete gpu.mtpDepth
      if (gpu.mtpMode === 1 && !canMtp(m, gpu)) gpu.mtpMode = 2
      items.push({ name: 'Metal · ' + (size ? size + ' GiB' : 'Native'), p: gpu })
    }
  }
  return items.filter((x, i) => items.findIndex((y) => isDeepStrictEqual(y.p, x.p)) === i)
}
export function rank(rows) {
  const valid = rows.filter((x) => !x.error && x.short && x.long)
  if (!valid.length) return {}
  const base = valid[0]
  const aligned = valid.filter((r) =>
    ['short', 'long'].every((k) => r[k].hash === base[k].hash && r[k].input === base[k].input),
  )
  const scored = aligned.map((r, i) => ({ ...r, mib: i, bytes: r.footprint ?? Infinity }))
  const picks = strategies(scored)
  const fastest = scored.reduce((a, b) => (a.long.ms <= b.long.ms ? a : b))
  const balanced = scored.reduce((a, b) => (a.short.ms + a.long.ms <= b.short.ms + b.long.ms ? a : b))

  const smallest = scored.reduce((a, b) => (a.bytes <= b.bytes ? a : b))
  return {
    excluded: rows.length - aligned.length,
    partial: !picks,
    choices: {
      eco: picks ? aligned[picks.eco] : Number.isFinite(smallest.bytes) ? smallest : undefined,
      balanced: picks ? aligned[picks.balanced] : balanced,
      fast: picks ? aligned[picks.fast] : fastest,
    },
  }
}
export function suggestion(e, key, models, validate) {
  const r = e.tuning
  const x = ['eco', 'balanced', 'fast'].includes(key) && r?.choices?.[key]
  if (!x || r.active || r.interrupted || !isDeepStrictEqual(r.base, exported(e.cfg, models, 'model', r.path)))
    throw Error('Profile changed or no proof. Repeat the test.')
  return {
    ...r.base,
    settings: validate(
      models.find((m) => m.path === r.path),
      x.p,
    ),
  }
}
export async function tune(e, body, signal, deps = {}) {
  const cfg = e.running,
    path = cfg?.selected,
    m = e.models.find((x) => x.path === path && !x.error),
    p = cfg?.profiles?.[path] || {}
  if (
    !body ||
    body.confirm !== true ||
    !cfg ||
    !m ||
    !e.child ||
    e.externalServer ||
    body.modelId !== e.id ||
    m.id !== e.id ||
    e.pending ||
    e.forwarding ||
    e.receiving ||
    e.metrics?.active ||
    e.metrics?.queued ||
    !isDeepStrictEqual(p, e.cfg.profiles[path] || {})
  )
    throw Error('Load the saved profile and wait for the engine to be free.')
  if (e.status) {
    const status = await e.status()
    if (!status || status.active > 0 || status.queued > 0) throw Error('Engine busy or unreachable.')
  }
  const { level = pressure, ask = request, resources = measureResources, kv = measure } = deps
  const options = candidates(m, p, e.metalReady || m.metalBuild)
  const base = exported(e.cfg, e.models, 'model', path)
  const report = (e.tuning = {
    active: true,
    id: m.id,
    path,
    base,
    step: 'Memory check',
    rows: [],
    total: options.length,
    context: e.metrics?.context,
    limit: e.metrics?.maxOutput,
  })
  const guard = new AbortController(),
    cancel = AbortSignal.any([signal, guard.signal])
  let checking,
    watch,
    changed = false
  function check() {
    return (checking ??= Promise.resolve()
      .then(level)
      .then((v) => {
        if (v !== 1) guard.abort()
      })
      .catch(() => guard.abort())
      .finally(() => (checking = null)))
  }
  async function safe() {
    await check()
    cancel.throwIfAborted()
  }
  try {
    await safe()
    watch = setInterval(check, 2000)
    report.step = 'Conversation memory · 4 turns'
    try {
      await kv(e, cancel, true)
      report.kv = e.bench.rows.map(({ name, input, cached, result, first }) => ({
        name,
        input,
        cached,
        result,
        first,
      }))
    } catch {
      report.kvError = true
    }
    await safe()
    const tiny = m.dense || report.limit < 96
    const n = Math.min(tiny ? 48 : 96, report.limit || 96)
    if (n < 16 || report.context < 256) throw Error('Insufficient window or limit for comparison.')
    report.tokens = [Math.min(tiny ? 16 : 32, Math.floor(n / 2)), n]
    for (const [i, opt] of options.entries()) {
      const row = { ...opt }
      report.step = i + 1 + '/' + options.length + ' · ' + opt.name
      try {
        if (i) {
          changed = true
          await e.stop(true)
          await safe()
          await e.start(
            { ...cfg, profiles: { ...cfg.profiles, [path]: opt.p } },
            cancel,
            true,
            undefined,
            true,
          )
        }
        await safe()
        report.phase = 'Warm-up'
        await ask(e, cancel, 0, 10)
        row.backend = e.backend || 'Original engine'
        row.allocated = e.expertAllocation?.bytes
        if (
          opt.p.compute === 2 &&
          (!row.allocated ||
            row.backend !== 'Metal · active graph' ||
            (budget(opt.p) &&
              Math.abs(row.allocated - budget(opt.p) * 1048576) >= e.expertAllocation.slotBytes))
        )
          throw Error('Cache or Metal graph not confirmed.')
        if (opt.p.compute === 1 && row.backend === 'Metal · active graph') throw Error('CPU not confirmed.')
        for (const [k, index, count] of [
          ['short', 0, report.tokens[0]],
          ['long', 2, n],
        ]) {
          await safe()
          report.phase = (index ? 'Code' : 'Short') + ' · ' + count + ' token'
          const before = await resources(e),
            seen = e.mtp?.last
          const metric = (row[k] = await ask(e, cancel, index, count))
          const after = await resources(e, before)
          if (after?.pressure > 1 || before?.pressure > 1) guard.abort()
          await safe()
          if (after) {
            metric.cpu = after.cpu
            metric.readMB = after.readMB
            metric.deviceMB = after.deviceMB
            row.pressure = Math.max(row.pressure || 0, after.pressure || 0)
            if (Number.isFinite(after.footprint))
              row.footprint = Math.max(row.footprint || 0, after.footprint)
          }
          if (e.mtp?.loaded && e.mtp.last === seen) await delay(120, undefined, { signal: cancel })
          if (e.mtp?.last && e.mtp.last !== seen && e.mtp.last.tokens > 10) row.mtp = { ...e.mtp.last }
        }
        if (opt.p.mtpMode === 1 && !row.mtp) throw Error('No MTP proposal confirmed.')
        if (opt.p.mtpMode === 2 && row.mtp) throw Error('MTP still active.')
      } catch (err) {
        cancel.throwIfAborted()
        row.error = String(err.message || 'Trial not available').slice(0, 170)
      }
      report.rows.push(row)
    }
    await safe()
    Object.assign(report, rank(report.rows))
    if (!report.choices) report.noResult = true
  } catch (err) {
    report.interrupted = true
    if (guard.signal.aborted) throw Error('Test suspended for high or unverifiable memory pressure.')
    if (!signal.aborted) throw err
  } finally {
    clearInterval(watch)
    report.step = 'Restoring'
    report.phase = ''
    try {
      if (changed) {
        await e.stop(true)
        if (!e.closed) {
          await check()
          if (guard.signal.aborted) {
            e.held = true
            e.state = 'On break'
            report.paused = true
          } else {
            await e.start(cfg, undefined, true, undefined, true)
            report.restored = true
          }
        }
      }
    } catch (err) {
      report.restoreFailed = true
      throw err
    } finally {
      report.active = false
      e.last = Date.now()
    }
  }
}
