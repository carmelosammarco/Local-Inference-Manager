// Startup options belong to the plugin's private child only. Never pass these
// profile keys to coli's CLI, and never override explicit environment settings.
export const kvLimits = {
  compute: [0, 2],
  kvMode: [0, 2],
  kvTrace: [0, 1],
  kvMin: [64, 1048576],
  kvCount: [1, 4],
  kvDisk: [0, 2],
  kvStore: [64, 4096],
}
export function kvEnvironment(arch, profile = {}, env = {}) {
  const result = {}
  const set = (name, value) => {
    if (value != null && env[name] == null) result[name] = String(value)
  }
  const custom = profile.kvMode === 2
  if (arch === 'deepseek_v4') {
    if (profile.kvTrace) set('V4_PREFIX_LOG', 1)
    if (profile.kvMode === 1 || custom) {
      set('V4_PREFIX_CKPT', 1)
      set('V4_PREFIX_CKPT_MIN', custom ? profile.kvMin : 128)
      set('V4_PREFIX_CKPT_SLOTS', custom ? profile.kvCount : 4)
      set('V4_PREFIX_CKPT_DISK', custom ? profile.kvDisk : 1)
    }
  } else if (arch === 'qwen36') {
    if (profile.kvTrace) set('COLI_PREFIX_LOG', 1)
    if (profile.kvMode === 1 || custom) {
      set('COLI_KV_PREFIX', 1)
      set('COLI_PREFIX_STORE', 1)
      if (custom) set('COLI_PREFIX_STORE_MB', profile.kvStore)
    }
  }
  return result
}

// No prompt text is retained. The gateway may emit an initial miss before a
// deeper restore from the CPU store, the prompt-end snapshot or the Metal graph.
export function observe(engine, line) {
  if (/^\[qwen36-metal\] graph ready on /.test(line)) engine.backend = 'Metal · active graph'
  else if (
    /the CPU engine runs the model|runs on the CPU in this build|init failed, running on CPU|^\[gguf\] prism.hadamard: .*the CPU$/.test(
      line,
    )
  )
    engine.backend = 'CPU'
  else if (!engine.backend && /\[metal\] ready|Metal affine pipelines ready/i.test(line))
    engine.backend = 'Metal initialized'
  if (!engine.kvReading) return
  const m =
    /^\[PREFIX\] (?:reusing |resuming from the prompt-end snapshot: )?(\d+) of (\d+) prompt tokens(?: |$)/.exec(
      line,
    )
  const metal = /^\[qwen36\] prompt of (\d+) tokens: (\d+) from the previous turn$/.exec(line)
  const miss = /^\[PREFIX\] no reuse: held=\d+ cap=\d+ prompt=(\d+)\b/.exec(line)
  if (!m && !metal && !miss) return
  const count = Number(m?.[1] ?? metal?.[2] ?? 0),
    input = Number(m?.[2] ?? metal?.[1] ?? miss?.[1])
  if (!Number.isSafeInteger(input) || input <= 0 || !Number.isSafeInteger(count) || count > input) return
  if (metal) engine.backend = 'Metal · active graph'
  const r = engine.kvReading
  if (r.input != null && r.input !== input) r.ambiguous = true
  r.input = input
  r.cached = count
}
export function cacheResult(reading, input, cached, multiple = false) {
  if (!Number.isSafeInteger(input) || input <= 0 || multiple) return {}
  if (Number.isSafeInteger(cached) && cached >= 0 && cached <= input) return { cached, cacheSource: 'API' }
  if (
    reading?.input === input &&
    !reading.ambiguous &&
    Number.isSafeInteger(reading.cached) &&
    reading.cached >= 0 &&
    reading.cached <= input
  )
    return { cached: reading.cached, cacheSource: 'Engine' }
  return {}
}

// Split arbitrary chunks on complete lines. Drop oversized lines in full, even
// if their suffix looks like a metric or an error.
export function lines(accept) {
  let tail = '',
    discard = false
  return (chunk) => {
    const parts = String(chunk).split(/[\r\n]/)
    for (let i = 0; i < parts.length; i++) {
      if (!discard) tail += parts[i]
      if (tail.length > 4096) {
        discard = true
        tail = ''
      }
      if (i === parts.length - 1) break
      if (!discard && tail) accept(tail)
      tail = ''
      discard = false
    }
  }
}
