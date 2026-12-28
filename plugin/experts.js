// Qwen36 graph cache only. This is separate from the CPU cap and conversation KV.
import { totalmem } from 'node:os'
import { observe } from './transport.js'
import { pipeline } from 'node:stream/promises'
import { Writable } from 'node:stream'
import { createHash } from 'node:crypto'
import { measureResources } from './monitor.js'

const MiB = 2 ** 20
const key = 'QWEN_EXPERT_CACHE_BYTES'
export const expertMax = Math.min(16384, Math.floor(totalmem() / MiB / 4))
export const expertLimits = { metalCache: [0, 4], metalMiB: [512, expertMax] }
export const override = () => process.env[key] != null

export function budget(p = {}) {
  if (!p.metalCache) return 0
  if (!Number.isInteger(p.metalCache) || p.metalCache < 1 || p.metalCache > 4)
    throw Error('Invalid Metal cache profile.')
  const value = p.metalCache === 1 ? p.metalMiB : p.metalCache * 1024
  if (!Number.isInteger(value) || value < 512 || value > expertMax)
    throw Error('Choose a Metal cache between 512 and ' + expertMax + ' MiB.')
  return value
}
export function expertEnv(model, profile, compute, trial) {
  if (model.arch !== 'qwen36' || model.dense || compute.COLI_METAL !== '1' || override()) return {}
  const amount = trial ?? budget(profile)
  return amount ? { [key]: String(amount * MiB) } : {}
}
export function allocation(line) {
  const m = /^\[qwen-cache\] global_bytes=(\d+) slots=(\d+) slot_bytes=(\d+)(?: |$)/.exec(line)
  if (!m) return
  const [bytes, slots, slotBytes] = m.slice(1).map(Number)
  if ([bytes, slots, slotBytes].every((n) => Number.isSafeInteger(n) && n > 0) && bytes === slots * slotBytes)
    return { bytes, slots, slotBytes }
}
export function sizes(max, current) {
  return [...new Set([0, 2048, 3072, 4096, current].filter((x) => Number.isInteger(x) && x >= 0 && x <= max))]
}
export function recommend(rows) {
  const base = rows[0]
  if (!base || base.mib !== 0 || rows.length < 2) return
  if (
    rows.some(
      (r) =>
        r.short.hash !== base.short.hash ||
        r.long.hash !== base.long.hash ||
        r.short.input !== base.short.input ||
        r.long.input !== base.long.input ||
        r.pressure > 1,
    )
  )
    return { uncertain: true }
  const pick = (k) => {
    const fastest = Math.min(...rows.map((r) => r[k].ms))
    if (fastest >= base[k].ms * 0.97) return 0
    return rows.filter((r) => r[k].ms <= fastest * 1.03).sort((a, b) => a.bytes - b.bytes)[0].mib
  }
  return { short: pick('short'), long: pick('long') }
}

export const plans = { quick: [192, 1], complete: [512, 3], deep: [1024, 5] }
export function median(values) {
  if (!values.length || !values.every(Number.isFinite)) return
  const v = [...values].sort((a, b) => a - b),
    i = v.length >> 1
  return v.length % 2 ? v[i] : (v[i - 1] + v[i]) / 2
}
export function summarize(samples, options) {
  return options.flatMap((mib) => {
    const batch = samples.filter((x) => x.mib === mib)
    if (!batch.length) return []
    const first = batch[0]
    const row = {
      ...first,
      runs: batch.length,
      pressure: Math.max(...batch.map((x) => x.pressure || 0)),
      footprint: median(batch.map((x) => x.footprint)),
    }
    for (const k of ['short', 'long']) {
      row[k] = { ...first[k] }
      for (const field of ['ms', 'first', 'rate', 'cpu', 'readMB', 'deviceMB'])
        row[k][field] = median(batch.map((x) => x[k][field]))
    }
    return [row]
  })
}
// Each cost is proportional to the largest observed value. Missing samples disable advice.
export function strategies(rows) {
  if (rows.length < 2 || rows.some((r) => r.pressure !== 1)) return
  const costs = rows.map((r) => [
    r.short.first,
    r.short.ms,
    r.long.ms,
    1 / r.long.rate,
    r.footprint,
    (r.long.cpu + r.short.cpu) / 2,
    r.short.readMB + r.long.readMB,
  ])
  if (costs.flat().some((v) => !Number.isFinite(v) || v < 0)) return
  const max = costs[0].map((_, i) => Math.max(...costs.map((r) => r[i])))
  function choose(weights, tolerance) {
    const scores = costs.map((r) => r.reduce((s, v, i) => s + (weights[i] * v) / (max[i] || 1), 0))
    const best = Math.min(...scores)
    return rows.filter((_, i) => scores[i] <= best * (1 + tolerance)).sort((a, b) => a.bytes - b.bytes)[0].mib
  }
  return {
    eco: choose([5, 5, 5, 5, 40, 20, 20], 0.01),
    balanced: choose([15, 20, 25, 15, 10, 10, 5], 0.03),
    fast: choose([5, 5, 55, 35, 0, 0, 0], 0.005),
  }
}
const prompts = [
  'Write the numbers from 1 to 100.',
  'Write a detailed report in English of at least 200 words covering average, seasonality and risks. Monthly sales in euros. ' +
    Array.from({ length: 36 }, (_, i) => 'Month ' + (i + 1) + ' = ' + (500 + ((i * 71) % 217))).join(', '),
  'Write twenty pure JavaScript functions with distinct names, one per line. Return only code. Start with function add(a,b) { return a + b; } and continue with subtract, multiply and divide.',
]
export function trialTimeout(e, n) {
  return n > 192 || e.models?.some((m) => m.path === e.running?.selected && m.dense) ? 600000 : 120000
}
export async function request(e, signal, i, n, progress) {
  const start = performance.now(),
    timing = {}
  const cancel = AbortSignal.any([signal, AbortSignal.timeout(trialTimeout(e, n))])
  const response = await fetch(e.url + '/v1/chat/completions', {
    method: 'POST',
    headers: { ...e.auth, 'content-type': 'application/json' },
    redirect: 'error',
    signal: cancel,
    body: JSON.stringify({
      model: e.id,
      stream: true,
      stream_options: { include_usage: true },
      temperature: 0,
      top_p: 0.9,
      max_tokens: n,
      ...(e.models?.find((x) => x.path === e.running?.selected)?.efforts?.includes('none')
        ? { enable_thinking: false, reasoning_effort: 'none' }
        : {}),
      messages: [
        {
          role: 'user',
          content:
            i === 2 && n > 192
              ? 'Write 200 distinct pure JavaScript functions with tests and comments for each. Code only. Start with add(a,b).'
              : prompts[i],
        },
      ],
    }),
  })
  if (!response.ok) {
    await response.body?.cancel()
    throw Error('Local test interrupted · HTTP ' + response.status)
  }
  const hash = createHash('sha256')
  await pipeline(
    response.body,
    observe(timing, false, (text) => {
      hash.update(text)
      if (progress) progress.characters += text.length
    }),
    new Writable({
      write(chunk, enc, done) {
        done()
      },
    }),
    { signal: cancel },
  )
  if (
    !timing.text ||
    timing.incomplete ||
    timing.reasoning ||
    !timing.input ||
    timing.output !== n ||
    timing.lastText <= timing.text
  )
    throw Error('Not comparable answer. Check the generation limits and the reasoning.')
  return {
    ms: performance.now() - start,
    first: timing.text - start,
    rate: ((n - 1) * 1000) / (timing.lastText - timing.text),
    input: timing.input,
    hash: hash.digest('hex'),
  }
}

async function sample(e, signal, report, mib) {
  report.step = 'Warm-up'
  await request(e, signal, 0, 10)
  const a = e.expertAllocation
  if (
    e.backend !== 'Metal · active graph' ||
    !a ||
    (mib && (a.bytes > mib * MiB || mib * MiB - a.bytes >= a.slotBytes))
  )
    throw Error('Metal allocation not confirmed by the engine. Comparison suspended.')
  const row = { mib, ...a }
  for (const [k, i, n] of [
    ['short', 1, 64],
    ['long', 2, report.tokens],
  ]) {
    report.step = k === 'short' ? 'Analysis · 64 tokens' : 'Code · ' + n + ' token'
    signal.throwIfAborted()
    const before = await measureResources(e)
    if (before?.pressure >= 2) throw Error('High memory pressure. Comparison interrupted.')
    row[k] = await request(e, signal, i, n)
    const after = await measureResources(e, before)
    if (after) {
      row[k].deviceMB = after.deviceMB
      if (before?.pressure !== 1 || after.pressure !== 1) row.missing = true
      row.pressure = Math.max(row.pressure || 0, after.pressure || 0)
      row.footprint = Math.max(row.footprint || 0, after.footprint)
      if (after.pressure >= 2) throw Error('High memory pressure. Comparison interrupted.')
      row[k].cpu = after.cpu
      row[k].readMB = after.readMB
    } else row.missing = true
  }
  return row
}
export async function compareExperts(e, body, signal, measure = sample) {
  const cfg = e.running,
    path = cfg?.selected,
    model = e.models.find((m) => m.path === path)
  const p = cfg?.profiles[path]
  if (
    body.confirm !== true ||
    !e.child ||
    !path ||
    body.modelId !== e.id ||
    model?.arch !== 'qwen36' ||
    model.dense ||
    model.error ||
    p?.compute !== 2 ||
    e.backend !== 'Metal · active graph' ||
    !e.expertAllocation ||
    override() ||
    e.pending ||
    e.receiving ||
    e.forwarding ||
    JSON.stringify(p) !== JSON.stringify(e.cfg.profiles[path])
  )
    throw Error('You need an active and free Metal model with a saved profile and a verified cache.')
  const level = body.level ?? 'quick'
  if (typeof level !== 'string' || !Object.hasOwn(plans, level))
    throw Error('Invalid comparison level.')
  const [tokens, rounds] = plans[level]
  if (
    (e.metrics?.maxOutput && e.metrics.maxOutput < tokens) ||
    (e.metrics?.context && e.metrics.context < Math.max(640, tokens + 128))
  )
    throw Error('The engine limit is lower than the selected test.')
  const options = sizes(expertMax, budget(p))
  // Keep the native baseline comparable even below the first 2 GiB preset.
  if (options.length === 1 && expertMax >= 512) options.push(expertMax >= 1024 ? 1024 : 512)
  if (options.length < 2) throw Error('Insufficient memory for a comparison.')
  const report = (e.expertReport = {
    id: e.id,
    label: model.label,
    options,
    tokens,
    rounds,
    done: 0,
    total: options.length * rounds,
    rows: [],
    active: true,
    step: 'Unloading model',
  })
  let stopped = false
  try {
    signal.throwIfAborted()
    await e.stop()
    stopped = true
    const samples = []
    for (let i = 0; i < rounds; i++) {
      const order = i % 2 ? [...options].reverse() : [...options]
      if (i >= 2) order.push(...order.splice(0, Math.floor(i / 2) % order.length))
      report.round = i + 1
      for (const mib of order) {
        signal.throwIfAborted()
        report.mib = mib
        report.step = 'Loading'
        await e.start(cfg, signal, true, mib)
        signal.throwIfAborted()
        samples.push(await measure(e, signal, report, mib))
        report.done++
        report.rows = summarize(samples, options)
        await e.stop(true)
      }
    }
    signal.throwIfAborted()
    report.advice =
      recommend(samples)?.uncertain ||
      samples.some((x) => x.bytes !== report.rows.find((y) => y.mib === x.mib).bytes)
        ? { uncertain: true }
        : recommend(report.rows)
    if (!report.advice?.uncertain && !samples.some((x) => x.missing))
      report.strategies = strategies(report.rows)
  } catch (err) {
    report.interrupted = true
    if (!signal.aborted) throw err
  } finally {
    report.step = 'Profile restoration'
    try {
      if (stopped) {
        await e.stop(true)
        if (!e.closed) {
          await e.start(cfg, undefined, true, undefined, true)
          report.restored = true
        }
      }
    } catch (err) {
      report.restoreFailed = true
      throw Error('Failed to restart the profile. Press Start. ' + err.message)
    } finally {
      report.active = false
    }
  }
}
