import test from 'node:test'
import assert from 'node:assert/strict'
import { Engine, args, profile } from '../engine.js'
import { expertEnv, expertMax, allocation, budget, sizes, recommend, compareExperts } from '../experts.js'
const metal = { COLI_METAL: '1' },
  q = { arch: 'qwen36', path: '/test', id: 'local' }
const p = { compute: 2, metalCache: 1, metalMiB: 768 }
const ctrl = () => new AbortController()
test('native is implicit, custom sizes use binary MiB and never become CLI arguments', () => {
  assert.equal(budget({}), 0)
  assert.deepEqual(expertEnv(q, { compute: 2 }, metal), {})
  const cfg = { profiles: { x: p }, selected: 'x', port: 123, id: 'local' }
  assert.deepEqual(args('/c', cfg), args('/c', { ...cfg, profiles: { x: {} } }))
  assert.deepEqual(profile({ metalCache: '1', metalMiB: '768' }), { metalCache: 1, metalMiB: 768 })
  for (const invalid of [
    { metalMiB: 511 },
    { metalMiB: expertMax + 1 },
    { metalCache: 1 },
    { metalCache: 5 },
    { metalCache: 2.5 },
  ])
    assert.throws(() => profile(invalid))
  for (const metalCache of [2, 3, 4]) {
    const mib = metalCache * 1024
    if (mib <= expertMax) assert.equal(budget({ metalCache }), mib)
    else assert.throws(() => budget({ metalCache }), /Choose a Metal cache/)
  }
})
test('overrides stay private to active qwen36 MoE Metal and trials can force native', () => {
  const key = 'QWEN_EXPERT_CACHE_BYTES'
  const prev = process.env[key]
  try {
    delete process.env[key]
    assert.equal(expertEnv(q, p, metal)[key], String(p.metalMiB * 2 ** 20))
    assert.deepEqual(expertEnv(q, p, metal, 0), {})
    assert.deepEqual(expertEnv(q, p, {}), {})
    assert.deepEqual(expertEnv(q, p, { COLI_METAL: '0' }), {})
    assert.deepEqual(expertEnv({ ...q, dense: true }, p, metal), {})
    assert.deepEqual(expertEnv({ arch: 'deepseek_v4' }, p, metal), {})
    process.env[key] = '2000000000'
    assert.deepEqual(expertEnv(q, p, metal), {})
  } finally {
    if (prev == null) delete process.env[key]
    else process.env[key] = prev
  }
})
test('allocation must match complete slot sizes and requires confirmed Metal status', () => {
  const a = allocation(
    '[qwen-cache] global_bytes=1609408512 slots=789 slot_bytes=2039808 decode_policy=expected-reuse',
  )
  assert.equal(a.slots, 789)
  for (const line of [
    '[qwen-cache] global_bytes=1609408512',
    '[qwen-cache] global_bytes=1 slots=2 slot_bytes=3',
    '[qwen-cache] global_bytes=0 slots=0 slot_bytes=0',
  ])
    assert.equal(allocation(line), undefined)
  const e = new Engine({ file: '/nonexistent/file' })
  e.expertAllocation = a
  e.child = {}
  e.backend = 'CPU'
  assert.equal(e.view().expertAllocation, null)
  e.backend = 'Metal · active graph'
  assert.deepEqual(e.view().expertAllocation, a)
  e.child = null
  assert.equal(e.view().expertAllocation, null)
  assert.deepEqual(sizes(3584, 1792), [0, 2048, 3072, 1792])
  assert.deepEqual(sizes(6144, 1792), [0, 2048, 3072, 4096, 1792])
  assert.deepEqual(sizes(3072, 2048), [0, 2048, 3072])
})
function sample(mib, short = 100, long = 200) {
  return {
    mib,
    bytes: (mib || 1536) * 2 ** 20,
    short: { ms: short, hash: 'abc', input: 50 },
    long: { ms: long, hash: 'def', input: 60 },
  }
}
test('suggestions prefer native for tiny gains, break ties by size and reject different outputs', () => {
  const rows = [sample(0), sample(2048, 99, 160), sample(3072, 98, 158)]
  assert.deepEqual(recommend(rows), { short: 0, long: 2048 })
  rows[1].long.hash = 'other'
  assert.deepEqual(recommend(rows), { uncertain: true })
})
function fake() {
  const cfg = { selected: q.path, profiles: { [q.path]: p } }
  return {
    cfg,
    running: cfg,
    id: q.id,
    models: [q],
    child: {},
    backend: 'Metal · active graph',
    expertAllocation: { slots: 10 },
    starts: [],
    async stop() {
      this.child = null
      this.running = null
    },
    async start(saved, signal, fast, mib) {
      this.starts.push(mib)
      this.running = saved
      this.child = {}
    },
  }
}
const body = { confirm: true, modelId: q.id }
test('trials never mutate the original profile and restore even after cancellation or failure', async () => {
  for (const mode of ['complete', 'cancel', 'error', 'closed']) {
    const e = fake(),
      c = ctrl(),
      old = structuredClone(e.cfg)
    const task = compareExperts(e, body, c.signal, async (e, signal, r, mib) => {
      if (mode === 'error') throw Error('sample failure')
      if (mode === 'closed') e.closed = true
      if (mode === 'cancel' || mode === 'closed') c.abort()
      return sample(mib)
    })
    if (mode === 'error') await assert.rejects(task, /sample failure/)
    else await task
    assert.deepEqual(e.cfg, old)
    assert.equal(e.expertReport.active, false)
    if (mode !== 'closed') {
      assert.equal(e.expertReport.restored, true)
      assert.equal(e.starts.at(-1), undefined)
      assert.equal(e.running, e.cfg)
    } else assert.equal(e.child, null)
    if (mode === 'complete') {
      const presets = [2048, 3072, 4096].filter(mib => mib <= expertMax)
      assert.deepEqual(e.starts, [0, ...presets, p.metalMiB, undefined])
    }
  }
})
test('compare refuses stale requests and busy engines without stopping the model', async () => {
  for (const patch of [
    { pending: 1 },
    { receiving: 1 },
    { forwarding: true },
    { id: 'other' },
    { backend: 'CPU' },
    { expertAllocation: null },
  ]) {
    const e = Object.assign(fake(), patch)
    await assert.rejects(compareExperts(e, body, ctrl().signal))
    assert.ok(e.child)
  }
  await assert.rejects(compareExperts(fake(), { ...body, confirm: false }, ctrl().signal))
})
test('a failed restore is exposed even when a test was cancelled', async () => {
  const e = fake(),
    start = e.start
  e.start = async function (...args) {
    if (args[3] === undefined) throw Error('restart')
    return start.apply(this, args)
  }
  await assert.rejects(
    compareExperts(e, body, ctrl().signal, async () => {
      throw Error('failed')
    }),
    /restart the profile/,
  )
  assert.equal(e.expertReport.restoreFailed, true)
  assert.equal(e.expertReport.active, false)
})
