import { test } from 'node:test'
import assert from 'node:assert/strict'
import { localPolicies } from '../context.js'
import { alignContext } from '../performance.js'
import { launchEnv, counters } from '../monitor.js'
import { Engine } from '../engine.js'
function fixture() {
  const models = [
    { id: 'a', contextWindow: 16384 },
    { id: 'flash', contextWindow: 4096 },
  ]
  const calls = []
  const ctx = {
    llm: {
      listConfigurableProviders: () => [
        { provider: 'colibri-local', settingsNs: 'providers', settingsPath: ['adapters', 'colibri-local'] },
      ],
    },
    settings: {
      describe: () => [
        {
          ns: 'providers',
          revision: 4,
          value: { adapters: { 'colibri-local': { models, baseURL: 'http://127.0.0.1:8000/v1' } } },
        },
      ],
      mutate: async (...a) => calls.push(a),
    },
  }
  const engine = {
    child: {},
    server: { listening: true },
    id: 'flash',
    status: async () => ({ context: 8192, active: 0, queued: 0 }),
  }
  const body = { modelId: 'flash', context: 8192, previous: 4096, revision: 4, confirm: true }
  return { ctx, models, calls, engine, body }
}
test('alignment writes exactly one property using the current revision', async () => {
  const { ctx, calls, engine, body } = fixture()
  await alignContext(ctx, engine, body)
  assert.deepEqual(calls, [
    [
      'providers',
      [{ op: 'set', path: ['adapters', 'colibri-local', 'models', '1', 'contextWindow'], value: 8192 }],
      4,
    ],
  ])
})
test('unconfirmed and stale context, route or revision changes never mutate settings', async () => {
  const { ctx, calls, engine, body } = fixture()
  for (const diff of [
    { confirm: false },
    { modelId: 'a' },
    { revision: 5 },
    { previous: 8192 },
    { context: 16384 },
    { modelId: 'missing' },
  ])
    await assert.rejects(alignContext(ctx, engine, { ...body, ...diff }))
  assert.equal(calls.length, 0)
})
test('active or replaced process, duplicate id, external server and invalid reserve prevent alignment', async () => {
  for (const change of [
    (f) => (f.engine.pending = 1),
    (f) => (f.engine.externalServer = true),
    (f) => (f.engine.status = async () => ({ context: 8192, active: 1 })),
    (f) => f.models.push(f.models[1]),
    (f) => (f.models[1].maxTokens = 8192),
    (f) =>
      (f.engine.status = async () => {
        f.engine.child = {}
        return { context: 8192 }
      }),
  ]) {
    const f = fixture()
    change(f)
    await assert.rejects(alignContext(f.ctx, f.engine, f.body))
    assert.equal(f.calls.length, 0)
  }
})
test('fresh Cordis wrappers update the isolated service once and teardown restores it', async () => {
  const target = { provider: 'colibri-local', model: 'flash' },
    agent = { session: { id: 's', requestHeader: () => ({ config: target }) } }
  const native = async function () {
    return this.ctx.llm.stream({ ...target, purpose: 'compaction', sessionId: 's' })
  }
  const initial = { thresholdRatio: 0.875, headroomTokens: 0, maxTokens: 1024, modelPolicies: [] }
  const svc = {
    summarize: native,
    config: initial,
    answeredRoute: Promise.resolve({ stateOf: () => target }),
  }
  const reg = {
    presetForSession: () => 'colibri-mode',
    serviceFor: () =>
      new Proxy(svc, {
        get(o, k) {
          if (k === Symbol.for('cordis.original')) return o
          if (k === 'ctx') throw Error('without inject')
          return o[k]
        },
      }),
  }
  let api
  const rules = localPolicies(undefined, () => api)
  const rows = [{ id: 'flash', capacity: 8192, declared: 16384, reserve: 0 }]
  assert.ok(rules.update(reg, agent, rows))
  assert.ok(!rules.ready(agent))
  assert.equal(svc.config.modelPolicies[0].headroomTokens, 8192)
  api = {
    llm: { stream: (opts) => opts },
    tokenMeter: { estimateMessage: (m) => JSON.stringify(m).length / 4 },
  }
  rules.update(reg, agent, rows)
  const fn = svc.summarize
  assert.ok(rules.ready(agent))
  rules.update(reg, agent, rows)
  assert.equal(fn, svc.summarize)
  assert.equal(svc.config.modelPolicies.length, 1)
  const result = await svc.summarize({ messages: [{ role: 'user', content: 'abc'.repeat(1200) }] }, agent)
  assert.match(result.summary[0].text, /abc.*1200/)
  rules.release()
  assert.equal(svc.config, initial)
  assert.equal(svc.summarize, native)
})
test('bounded OpenMP wait applies to the managed child only and honors explicit overrides', () => {
  const env = Object.freeze({ PATH: '/bin' })
  assert.equal(launchEnv(env, 'darwin').KMP_BLOCKTIME, '20')
  assert.deepEqual(launchEnv(env, 'linux'), env)
  for (const x of [{ KMP_BLOCKTIME: '0' }, { OMP_WAIT_POLICY: 'passive' }, { COLI_NO_OMP_TUNE: '1' }])
    assert.deepEqual(launchEnv(x, 'darwin'), x)
  assert.equal(env.KMP_BLOCKTIME, undefined)
})
const sample = (at, reads, cpu) => ({
  at,
  pressure: 2,
  compressed: 2 ** 30,
  rows: [
    { pid: 1, birth: '123', cpu, rss: 2 ** 30, footprint: 2 ** 31, reads },
    { pid: 2, birth: '456', cpu: 0, rss: 2 ** 30, footprint: 2 ** 31, reads: 1e9 },
  ],
})
test('macOS counters use the sample interval and distinguish footprint, RSS and compressed bytes', () => {
  const out = counters(sample(4, 4e9, 10), sample(2, 1e9, 3))
  assert.deepEqual(out, {
    cpu: 350,
    readRate: 1500,
    interval: 2,
    readMB: 3000,
    reads: 5,
    footprint: 4,
    rss: 2,
    compressed: 1,
    pressure: 2,
  })
})
test('missing counters and restarted workers cannot produce fabricated speed', () => {
  const now = sample(4, 4e9, 10),
    restart = sample(2, 1e9, 3)
  restart.rows[1].birth = 'different'
  for (const prev of [null, restart, sample(-12, 1, 1), sample(4, 0, 1), sample(3, 8e9, 3)])
    assert.equal(counters(now, prev).readRate, undefined)
  assert.equal(counters({}, now), null)
})
test('stale process counters are not shown after an engine stop', () => {
  const e = new Engine({ file: '/nonexistent/file' })
  e.resources = { time: Date.now(), readRate: 1800 }
  assert.equal(e.view().resources, null)
})
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
test('upgrade defaults to local and persists explicit choices across reload without changing tools', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'colibri303-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'prefs.json')
  const cfg = new Engine({ file }).cfg
  delete cfg.strategy
  cfg.tools.read = true
  cfg.noThinking = false
  writeFileSync(file, JSON.stringify({ cfg }))
  const engine = new Engine({ file })
  assert.equal(engine.cfg.strategy, 'local')
  engine.scan = async () => []
  for (const strategy of ['auto', 'native', 'local']) {
    await engine.action('save', { ...engine.cfg, strategy })
    const restored = new Engine({ file })
    assert.equal(restored.cfg.strategy, strategy)
    assert.equal(restored.cfg.tools.read, true)
    assert.equal(restored.cfg.noThinking, false)
  }
})
