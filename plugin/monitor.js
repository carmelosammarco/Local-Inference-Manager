import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
const run = promisify(execFile)
const helper = fileURLToPath(new URL('./monitor.py', import.meta.url))
const gib = 2 ** 30
// LLVM libomp honours an explicit block time even with OMP_WAIT_POLICY=active.
// Preserve user tuning, including a deliberate opt-out from automatic settings.
export function launchEnv(env, platform = process.platform) {
  const child = { ...env }
  if (
    platform === 'darwin' &&
    child.KMP_BLOCKTIME == null &&
    !child.COLI_NO_OMP_TUNE &&
    (!child.OMP_WAIT_POLICY || child.OMP_WAIT_POLICY.toLowerCase() === 'active')
  )
    child.KMP_BLOCKTIME = '20'
  return child
}
export function counters(sample, prev, maxInterval = 10) {
  const rows = sample.rows
  if (!rows?.length || !Number.isFinite(sample.at)) return null
  const total = (k) => rows.reduce((v, r) => v + r[k], 0)
  const result = {
    footprint: total('footprint') / gib,
    rss: total('rss') / gib,
    pressure: sample.pressure,
    reads: total('reads') / 1e9,
    compressed: sample.compressed == null ? undefined : sample.compressed / gib,
  }
  if (Number.isSafeInteger(sample.swap) && sample.swap >= 0) result.swap = sample.swap / gib
  const elapsed = sample.at - prev?.at
  if (!(elapsed > 0 && elapsed < maxInterval) || prev.rows.length !== rows.length) return result
  let bytes = 0,
    cpu = 0
  for (const row of rows) {
    const old = prev.rows.find((x) => x.pid === row.pid && x.birth === row.birth)
    if (!old || row.reads < old.reads || row.cpu < old.cpu) return result
    bytes += row.reads - old.reads
    cpu += row.cpu - old.cpu
  }
  if (Number.isFinite(result.swap) && Number.isSafeInteger(prev.swap))
    result.swapDelta = (sample.swap - prev.swap) / 1048576
  result.interval = elapsed
  result.readMB = bytes / 1e6
  result.readRate = bytes / elapsed / 1e6
  const d = sample.devices,
    old = prev.devices
  if (
    d &&
    old &&
    Object.keys(d).length > 0 &&
    Object.keys(d).length === Object.keys(old).length &&
    Object.keys(d).every((k) => Number.isSafeInteger(d[k]) && Number.isSafeInteger(old[k]) && d[k] >= old[k])
  )
    result.deviceRate = Object.keys(d).reduce((sum, k) => sum + (d[k] - old[k]), 0) / elapsed / 1e6
  if (Number.isFinite(result.deviceRate)) result.deviceMB = result.deviceRate * elapsed
  result.cpu = (100 * cpu) / elapsed
  return result
}
export function warning(data) {
  if (data?.pressure >= 4)
    return 'Critical pressure. Stop unnecessary tasks and free up memory before the next turn.'
  if (data?.pressure >= 2)
    return 'Memory under pressure. Close heavy apps or reduce context and cache on the next restart.'
  if (data?.swapDelta >= 256)
    return 'The Mac swap grew by at least 256 MiB between samples. Check the other apps before you increase your memory.'
}
export async function collect(engine, child) {
  const panel = Date.now() < engine.monitorUntil
  if (
    process.platform !== 'darwin' ||
    !child?.pid ||
    (!panel && (!engine.liveJob || Date.now() - engine.liveJob.started < 3500)) ||
    engine.monitorBusy
  )
    return
  const now = Date.now(),
    detail = panel && (!engine.detailAt || now - engine.detailAt >= 20000)
  if (engine.sampleAt && now - engine.sampleAt < (panel ? 2500 : 6000)) return
  engine.sampleAt = now
  engine.monitorBusy = true
  try {
    const { stdout } = await run(
      engine.python,
      ['-IB', helper, String(child.pid), panel ? (detail ? '1' : '0') : 'light'],
      {
        timeout: 1900,
        maxBuffer: 65536,
      },
    )
    if (child !== engine.child) return
    const raw = JSON.parse(stdout)
    const data = counters(raw, engine.lastCounters)
    if (detail) engine.detailAt = now
    if (data) {
      if (!detail && now - engine.detailAt < 25000) data.compressed = engine.resources?.compressed
      data.peak = Math.max(data.readRate ?? 0, engine.resources?.peak ?? 0) || undefined
      data.time = Date.now()
      const message = warning(data)
      if (message) {
        if (
          !engine.memoryWarning ||
          engine.memoryWarning.message !== message ||
          data.time - engine.memoryWarning.at > 60000
        )
          engine.log?.(message)
        engine.memoryWarning = { message, at: data.time }
      } else if (data.pressure === 1) engine.memoryWarning = null
    }
    engine.resources = data
    engine.lastCounters = data ? raw : null
  } catch {
    if (child === engine.child) engine.resources = engine.lastCounters = null
  } finally {
    engine.monitorBusy = false
  }
}

// Isolated samples around each synthetic request. No extra polling during normal chat.
export async function measureResources(engine, previous) {
  const child = engine.child
  if (!child?.pid || process.platform !== 'darwin') return
  try {
    const { stdout } = await run(engine.python, ['-IB', helper, String(child.pid), '0'], {
      timeout: 1900,
      maxBuffer: 65536,
    })
    const raw = JSON.parse(stdout)
    if (child !== engine.child) return
    const values = counters(raw, previous?.raw, 610)
    if (!values) return
    const elapsed = raw.at - previous?.raw?.at
    return {
      ...values,
      raw,
      deviceMB: Number.isFinite(values.deviceRate) ? values.deviceRate * elapsed : undefined,
      readMB: Number.isFinite(values.readRate) ? values.readRate * elapsed : undefined,
    }
  } catch {}
}
