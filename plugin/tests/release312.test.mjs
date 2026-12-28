import { test } from 'node:test'
import assert from 'node:assert/strict'
import { expertMax, budget } from '../experts.js'
import { candidates, rank, suggestion, tune } from '../tune.js'
import { metrics } from '../mode.js'
import { warning, counters } from '../monitor.js'
import { kvEnvironment, observe, cacheResult } from '../kv.js'
const m = { id: 'local', path: '/demo', arch: 'qwen36', dense: true, mtp: { kind: 'embedded' } }
const body = { confirm: true, modelId: m.id }
function fixture() {
  const cfg = { profiles: { '/demo': { mtpMode: 1 } }, selected: '/demo' }
  const e = {
    cfg,
    running: cfg,
    id: m.id,
    models: [m],
    child: {},
    mtp: {},
    metrics: { context: 4096, maxOutput: 1024 },
    async start(c) {
      this.running = c
      this.child = {}
      this.mtp = {}
      this.backend = 'CPU'
    },
    async stop() {
      this.child = null
    },
  }
  const deps = {
    level: () => 1,
    kv: async (e) => (e.bench = { rows: [{ name: 'a', input: 12 }] }),
    resources: async () => ({ cpu: 10, footprint: 2, readMB: 22, pressure: 1 }),
    ask: async (e, s, i, n) => {
      if (e.running.profiles['/demo'].mtpMode === 1 && n > 10)
        e.mtp.last = { tokens: n - 1, accepted: 3, drafts: 5 }
      return { hash: String(n), input: 10, first: 12, ms: 100, rate: 30 }
    },
  }
  return { e, deps, c: new AbortController() }
}
test('312 temporary profile trials restore state and reject stale suggestions', async () => {
  const { e, deps, c } = fixture()
  await tune(e, body, c.signal, deps)
  assert.equal(e.tuning.rows.length, 2)
  assert.equal(e.tuning.excluded, 0)
  assert.equal(e.tuning.restored, true)
  assert.equal(e.running, e.cfg)
  assert.equal(e.cfg.profiles['/demo'].mtpMode, 1)
  for (const key of ['eco', 'balanced', 'fast'])
    assert.equal(suggestion(e, key, e.models, (_, p) => p).kind, 'model')
  e.cfg.profiles['/demo'].ctx = 8192
  assert.throws(() => suggestion(e, 'fast', e.models, (_, p) => p))
})
test('312 cancellation restores and pressure pauses temporary trials', async () => {
  for (const high of [true, false]) {
    const { e, deps, c } = fixture()
    deps.level = () => {
      if (e.running !== e.cfg) {
        if (high) return 2
        c.abort()
      }
      return 1
    }
    const result = tune(e, body, c.signal, deps)
    if (high) {
      await assert.rejects(result, /pressure/)
      assert.equal(e.held, true)
      assert.equal(e.child, null)
    } else {
      await result
      assert.equal(e.running, e.cfg)
    }
    assert.equal(e.tuning.interrupted, true)
    assert.equal(e.tuning.active, false)
  }
})
test('312 idle gate and confirmation precede synthetic inference', async () => {
  const { e, deps, c } = fixture()
  await assert.rejects(tune(e, {}, c.signal, deps))
  e.status = async () => ({ queued: 1 })
  await assert.rejects(tune(e, body, c.signal, deps))
  assert.equal(e.tuning, undefined)
})
test('312 unsupported architectures and external overrides keep their profile', () => {
  assert.equal(candidates({ ...m, arch: 'other' }, {}, true, false).length, 1)
  assert.equal(candidates(m, {}, true, true).length, 1)
  const rows = candidates(
    { ...m, dense: false, canSelectMetal: true },
    { compute: 2, metalCache: 1, metalMiB: 512 },
    true,
    false,
  )
  for (const row of rows) assert.ok(budget(row.p) <= expertMax)
  assert.deepEqual(
    rows
      .filter((x) => x.p.compute === 2)
      .map((x) => x.p.metalCache)
      .sort(),
    [0, 1, 2, 3, 4].filter(size => size <= 1 || size * 1024 <= expertMax),
  )
})
test('312 incomparable generations excluded and missing footprint cannot win eco', () => {
  const a = { short: { hash: 'a', input: 2, ms: 50 }, long: { hash: 'b', input: 3, ms: 200 } }
  const r = rank([a, { ...a, long: { ...a.long, hash: 'c', ms: 5 } }])
  assert.equal(r.excluded, 1)
  assert.equal(r.choices.fast.long.ms, 200)
  assert.equal(r.choices.eco, undefined)
})
test('312 tools are associated with one session and one response', () => {
  const t = metrics(),
    s = {},
    b = {}
  t.reports.set(s, { received: 10, filtered: 8, sent: 2 })
  for (const x of [s, b, s]) {
    t.accept(x, { type: 'request/context', data: { provider: 'colibri-local', model: 'abc' } })
    t.accept(x, { type: 'assistant/message', data: {}, time: 1 })
  }
  assert.equal(t.recent.length, 3)
  assert.equal(t.recent.filter((x) => x.filtered === 8).length, 1)
})
test('312 device and process totals are independent of swap', () => {
  const snap = (at, reads, swap) => ({
    at,
    rows: [{ pid: 1, birth: 2, cpu: 1, reads }],
    devices: { d: reads * 2 },
    swap,
  })
  const r = counters(snap(3, 3e6, 300 * 1048576), snap(1, 1e6, 0))
  assert.equal(r.deviceMB, 4)
  assert.equal(r.readMB, 2)
  assert.match(warning(r), /swap/)
  assert.match(warning({ pressure: 4 }), /Critical/)
  assert.equal(warning({ pressure: 1 }), undefined)
})
test('312 synthetic trace distinguishes zero hits from unknown across summary', () => {
  assert.equal(kvEnvironment('qwen36', { kvMode: 1 }).COLI_PREFIX_LOG, undefined)
  for (const [line, n, k] of [
    ['[PREFIX] reusing 202 of 225 prompt tokens (90%)', 225, 202],
    ['[PREFIX] no reuse: held=230 cap=249 prompt=89', 89, 0],
    ['[PREFIX] reusing 94 of 113 prompt tokens (83%)', 113, 94],
  ]) {
    const e = { kvReading: {} }
    observe(e, line)
    assert.equal(cacheResult(e.kvReading, n).cached, k)
    assert.deepEqual(cacheResult(e.kvReading, n + 1), {})
  }
})
