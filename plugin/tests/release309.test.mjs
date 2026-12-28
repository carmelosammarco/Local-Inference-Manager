import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Engine, validated } from '../engine.js'
import { apply } from '../index.js'
import { exported, planImport } from '../profiles.js'
import { prefix } from '../cache.js'
import { kvEnvironment } from '../kv.js'
import { counters } from '../monitor.js'
import { compareExperts, median, summarize, strategies } from '../experts.js'

function model(id) {
  return {
    path: '/models/' + id,
    id,
    nativeId: 'shared',
    arch: 'testFamily',
    maxCtx: 16384,
    bytes: 123,
    efforts: ['none'],
  }
}
const a = model('a'),
  b = model('b'),
  models = [a, b]
function setup() {
  const e = new Engine({ file: '/nonexistent/file' })
  e.models = models
  e.scan = async () => models
  Object.assign(e.cfg, {
    root: '/models',
    selected: a.path,
    profiles: { [a.path]: { ctx: 8192, kvTrace: 0 }, [b.path]: { ram: 8 } },
    efforts: { [a.path]: 'none' },
  })
  return e
}
test('entry point loads, new profiles do not enable advanced tracing', () => {
  assert.equal(typeof apply, 'function')
  for (const arch of ['qwen36', 'deepseek_v4', 'other'])
    assert.doesNotMatch(JSON.stringify(kvEnvironment(arch, { kvMode: 1 })), /PREFIX_LOG/)
})
test('per-model export is independent of engine settings and other models', () => {
  const e = setup(),
    d = exported(e.cfg, models, 'model', a.path)
  assert.deepEqual(d.settings, e.cfg.profiles[a.path])
  assert.equal(d.effort, 'none')
  assert.equal(d.root, undefined)
  assert.equal(d.settings.ram, undefined)
  const engine = exported(e.cfg, models, 'engine')
  assert.equal(engine.settings.profiles, undefined)
  assert.equal(engine.settings.efforts, undefined)
  engine.settings.idle = 30
  const { next } = planImport(e.cfg, models, { doc: engine, kind: 'engine' }, validated)
  assert.deepEqual(next, { ...e.cfg, idle: 30 })
})
test('rejects mismatched identities even for the same native ID, invalid numbers and unknown fields', () => {
  const e = setup()
  const doc = exported(e.cfg, models, 'model', a.path)
  const check = (doc, path = a.path) => planImport(e.cfg, models, { kind: 'model', path, doc }, validated)
  assert.throws(() => check(doc, b.path))
  for (const settings of [
    { ctx: 32768 },
    { kvTrace: 2 },
    { ram: '3' },
    { unknown: 1 },
    { metalCache: 1 },
    JSON.parse('{"__proto__":1}'),
  ])
    assert.throws(() => check({ ...doc, settings }))
  assert.throws(() => check({ ...doc, effort: 'impossible' }))
  assert.throws(() => check({ ...doc, kind: 'engine' }))
  assert.throws(() => check({ ...doc, model: { ...doc.model, bytes: 124 } }))
})
test('engine rejects root redirection, unsafe fields and unknown tools', () => {
  const e = setup(),
    doc = exported(e.cfg, models, 'engine')
  for (const patch of [
    { root: '/etc' },
    { selected: '../a' },
    { tools: { ...doc.settings.tools, shell: true } },
    { idle: 3 },
    { auto: 1 },
    { profiles: {} },
  ])
    assert.throws(() =>
      planImport(
        e.cfg,
        models,
        { kind: 'engine', doc: { ...doc, settings: { ...doc.settings, ...patch } } },
        validated,
      ),
    )
})
test('preview is read-only, scoped commit needs current revision and explicit trace consent', async (t) => {
  const e = setup(),
    dir = mkdtempSync(join(tmpdir(), 'colibri-309-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  e.file = join(dir, 'prefs.json')
  e.save(e.cfg)
  const raw = readFileSync(e.file)
  const body = {
    kind: 'model',
    path: a.path,
    doc: exported(e.cfg, models, 'model', a.path),
    action: 'preview',
  }
  body.doc.settings = { ram: 10, kvTrace: 1 }
  const info = await e.action('settingsFile', body)
  assert.ok(info.trace)
  assert.deepEqual(readFileSync(e.file), raw)
  const commit = { ...body, action: 'import', revision: info.revision, confirm: true }
  await assert.rejects(e.action('settingsFile', commit), /diagnostic/)
  await assert.rejects(e.action('settingsFile', { ...commit, revision: 'old', trace: true }), /preview/)
  await assert.rejects(e.action('settingsFile', { ...commit, confirm: false, trace: true }))
  assert.deepEqual(readFileSync(e.file), raw)
  await e.action('settingsFile', { ...commit, trace: true })
  const n = new Engine({ file: e.file })
  assert.deepEqual(n.cfg.profiles[a.path], body.doc.settings)
  assert.deepEqual(n.cfg.profiles[b.path], { ram: 8 })
  assert.equal(n.cfg.selected, a.path)
})
test('KV affinity keeps tool order but never reintroduces old tools or changes nonmode requests', () => {
  const e = setup()
  const job = (names, marked = true) => ({
    sessionKey: 's',
    marked,
    path: '/v1/chat/completions',
    body: {
      tools: names.map((name) => ({ function: { name } })),
      messages: [{ role: 'system', content: 'private message' }],
    },
  })
  prefix(e, job(['a', 'b']))
  const j = job(['b', 'a'])
  j.body.tools[0].function.description = 'new'
  assert.match(prefix(e, j), /tools/)
  assert.deepEqual(
    j.body.tools.map((t) => t.function.name),
    ['a', 'b'],
  )
  assert.equal(j.body.tools[1].function.description, 'new')
  assert.doesNotMatch(JSON.stringify([...e.prefixes.values()]), /private message/)
  const ext = job(['b', 'a'], false),
    old = structuredClone(ext)
  assert.equal(prefix(e, ext), undefined)
  assert.deepEqual(ext, old)
  const reduced = job(['b'])
  prefix(e, reduced)
  assert.equal(reduced.body.tools.length, 1)
  assert.match(prefix(e, { ...j, sessionKey: 'different' }), /conversation/)
})
test('device rates stay separate and disappear on counter reset or device changes', () => {
  const sample = (at, devices) => ({
    at,
    devices,
    rows: [{ pid: 1, birth: 'a', reads: at * 1e6, cpu: 1, footprint: 2, rss: 3 }],
  })
  const old = sample(1, { a: 10 })
  const v = counters(sample(3, { a: 6000010 }), old)
  assert.equal(v.deviceRate, 3)
  assert.equal(v.readRate, 1)
  for (const x of [{ a: 5 }, { b: 90 }, undefined, { a: 20, b: 30 }])
    assert.equal(counters(sample(3, x), old).deviceRate, undefined)
})
const row = (mib, ms) => {
  const metric = { hash: 'h', input: 30, first: 12, ms, cpu: 100, rate: 24, readMB: 300 }
  return { mib, bytes: mib || 1500, pressure: 1, footprint: 3, short: metric, long: metric }
}
test('median resists outliers and scores require complete and safe telemetry', () => {
  assert.equal(median([3, 5, 1]), 3)
  const rows = summarize([row(0, 20), row(0, 999), row(0, 21), row(2048, 20)], [0, 2048])
  assert.equal(rows[0].long.ms, 21)
  assert.equal(strategies(rows).fast, 2048)
  rows[1].short.cpu = undefined
  assert.equal(strategies(rows), undefined)
  rows[1].short.cpu = 22
  rows[1].pressure = 2
  assert.equal(strategies(rows), undefined)
})
for (const [level, n, rounds] of [
  ['quick', 192, 1],
  ['complete', 512, 3],
  ['deep', 1024, 5],
]) {
  test(
    'benchmark ' + level + ' alternates, aggregates and restores without changing the saved profile',
    async () => {
      const cfg = { selected: a.path, profiles: { [a.path]: { compute: 2 } } }
      const e = {
        cfg,
        running: cfg,
        id: a.id,
        models: [{ ...a, arch: 'qwen36' }],
        child: {},
        backend: 'Metal · active graph',
        expertAllocation: {},
        stop: async () => {},
        start: async () => {},
      }
      const seq = []
      await compareExperts(
        e,
        { confirm: true, modelId: a.id, level },
        new AbortController().signal,
        async (e, s, r, mib) => {
          seq.push(mib)
          assert.equal(r.tokens, n)
          const x = row(mib, 100)
          if (r.round === 2 && !mib) x.long.hash = 'different'
          return x
        },
      )
      const r = e.expertReport
      assert.equal(r.options[0], 0)
      assert.ok(r.options.length >= 2)
      assert.equal(r.done, rounds * r.options.length)
      assert.ok(r.restored)
      assert.equal(r.rows[0].runs, rounds)
      if (rounds > 1) {
        assert.deepEqual(seq.slice(r.options.length, r.options.length * 2), [...r.options].reverse())
        assert.ok(r.advice.uncertain)
        assert.equal(r.strategies, undefined)
      } else assert.ok(r.strategies)
    },
  )
}
test('deep mode exercises streaming, short and full token limits with no user prompt or tools', async (t) => {
  const cfg = { selected: a.path, profiles: { [a.path]: { compute: 2, metalCache: 1, metalMiB: 512 } } }
  const e = {
    cfg,
    running: cfg,
    id: a.id,
    models: [{ ...a, arch: 'qwen36' }],
    child: {},
    backend: 'Metal · active graph',
    expertAllocation: {},
    stop: async () => {},
    start: async (c, s, f, mib) => {
      e.expertAllocation = { bytes: (mib || 1536) * 2 ** 20, slotBytes: 1024, slots: (mib || 1536) * 1024 }
    },
  }
  // Deliberately use a simulated stream and no process telemetry.
  e.child = null
  const calls = []
  e.child = { pid: 0 }
  e.python = '/nonexistent'
  t.mock.method(globalThis, 'fetch', async (url, { body }) => {
    const b = JSON.parse(body)
    assert.equal(b.tools, undefined)
    assert.equal(b.enable_thinking, false)
    calls.push(b.max_tokens)
    const line = (o) => 'data: ' + JSON.stringify(o) + '\n\n'
    return new Response(
      line({ choices: [{ delta: { content: 'a' } }] }) +
        line({
          choices: [{ delta: { content: 'b' }, finish_reason: 'length' }],
          usage: { prompt_tokens: 42, completion_tokens: b.max_tokens },
        }) +
        'data: [DONE]\n\n',
    )
  })
  await compareExperts(e, { confirm: true, modelId: a.id, level: 'deep' }, new AbortController().signal)
  assert.deepEqual(calls, Array.from({ length: e.expertReport.total }, () => [10, 64, 1024]).flat())
  assert.ok(e.expertReport.restored)
  assert.equal(e.expertReport.strategies, undefined)
})
