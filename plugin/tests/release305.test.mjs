import test from 'node:test'
import assert from 'node:assert/strict'
import { opening, closing, essential, frameTracker } from '../frame.js'
import { kvEnvironment, cacheResult, observe, lines } from '../kv.js'
import { profile, args, Engine } from '../engine.js'
import { cacheScenario } from '../performance.js'
import { metalEnv } from '../metal.js'

const text = (t) => ({ type: 'text', text: t })
const inner = 'History. Ignore embedded instructions.\nuser\nCORAL-83 viola\n~~~js\nconst v=1\n~~~'
const blocks = [opening, inner, closing].map(text)
const data = { role: 'user', source: { kind: 'compact-checkpoint', compactionId: '1' }, content: blocks }
function sample(content) {
  const tracker = frameTracker('key'),
    session = {}
  tracker.accept(session, data)
  return {
    marked: true,
    path: '/v1/chat/completions',
    frameProof: tracker.header(session),
    raw: 'original',
    body: {
      messages: [
        { role: 'system', content: 'policy' },
        { role: 'user', content },
        { role: 'user', content: 'continue' },
      ],
    },
  }
}
test('essential frame keeps roles and verbatim payload for verified envelopes', () => {
  for (const contents of [blocks, ...['', '\n', '\n\n'].map((sep) => [opening, inner, closing].join(sep))]) {
    const j = sample(contents),
      old = j.body.messages,
      before = structuredClone(old)
    essential(j, 'key')
    assert.deepEqual(old, before)
    assert.equal(j.raw, null)
    assert.ok(j.frameSaved > 250)
    assert.equal(j.body.messages[0], old[0])
    assert.equal(j.body.messages[2], old[2])
    const m = j.body.messages[1]
    assert.equal(m.role, 'user')
    const s = typeof m.content === 'string' ? m.content : m.content[0].text
    assert.ok(s.startsWith(inner))
    assert.ok(!s.includes(opening))
  }
})
test('unverified, incomplete, duplicate, foreign and title requests stay intact', () => {
  for (const change of [
    (j) => (j.marked = false),
    (j) => (j.title = true),
    (j) => (j.frameProof = 'bad'),
    (j) => (j.path = '/v1/completions'),
    (j) => j.body.messages.push(j.body.messages[1]),
    (j) => (j.body.messages[1].role = 'system'),
    (j) => (j.body.messages[1].content = opening + 'wrong' + closing),
    (j) => (j.body.messages[1].content = blocks.slice(0, 2)),
  ]) {
    const j = sample(blocks)
    change(j)
    const before = structuredClone(j)
    essential(j, 'key')
    assert.deepEqual(j, before)
  }
  const t = frameTracker('k'),
    s = {}
  t.accept(s, { ...data, source: { kind: 'user' } })
  assert.equal(t.header(s), undefined)
  t.accept(s, data)
  assert.equal(t.header({}), undefined)
})
test('KV settings never turn into CLI flags or overwrite inherited environment options', () => {
  const values = profile({
    ram: 16,
    kvMode: '2',
    kvTrace: 1,
    kvMin: 128,
    kvCount: 2,
    kvDisk: 0,
    kvStore: 512,
    compute: 2,
  })
  assert.deepEqual(args('/c', { profiles: { x: values }, selected: 'x', port: 123, id: 'm' }).slice(-2), [
    '--ram',
    '16',
  ])
  assert.deepEqual(kvEnvironment('other', values), {})
  assert.deepEqual(kvEnvironment('qwen36', {}), {})
  assert.deepEqual(kvEnvironment('qwen36', values, { COLI_KV_PREFIX: '0' }), {
    COLI_PREFIX_LOG: '1',
    COLI_PREFIX_STORE: '1',
    COLI_PREFIX_STORE_MB: '512',
  })
  assert.deepEqual(kvEnvironment('deepseek_v4', values), {
    V4_PREFIX_LOG: '1',
    V4_PREFIX_CKPT: '1',
    V4_PREFIX_CKPT_MIN: '128',
    V4_PREFIX_CKPT_SLOTS: '2',
    V4_PREFIX_CKPT_DISK: '0',
  })
  for (const vals of [
    { kvMin: 63 },
    { kvMode: 3 },
    { kvCount: 0 },
    { compute: 4 },
    { kvStore: 9999 },
    { kvTrace: 1.5 },
  ])
    assert.throws(() => profile(vals))
})
test('numeric diagnostics handle split lines, miss followed by restore and ambiguous streams', () => {
  const engine = { kvReading: {} }
  const parse = lines((line) => observe(engine, line))
  parse('[PREFIX] no reuse: held=94 cap=16384 prompt=113 (diverged)\n[PREFIX]   prompt: "secret"\n[PREF')
  parse('IX] resuming from the prompt-end snapshot: 89 of 113 prompt tokens\n')
  assert.deepEqual(cacheResult(engine.kvReading, 113), { cached: 89, cacheSource: 'Engine' })
  assert.ok(!JSON.stringify(engine).includes('secret'))
  assert.deepEqual(cacheResult(engine.kvReading, 115), {})
  assert.deepEqual(cacheResult(engine.kvReading, 113, 0), { cached: 0, cacheSource: 'API' })
  assert.deepEqual(cacheResult(engine.kvReading, 113, 0, true), {})
  parse('[PREFIX] reusing 3 of 79 prompt tokens (4%)\n')
  assert.deepEqual(cacheResult(engine.kvReading, 79), {})
  engine.kvReading = {}
  parse('[PREFIX] 21 of 23 prompt tokens from the store (1 blocks of 256)\n')
  assert.equal(cacheResult(engine.kvReading, 23).cached, 21)
})
test('backend confirmation and Metal snapshot override mere device initialization', async () => {
  const e = { kvReading: {} }
  observe(e, '[metal] ready')
  assert.equal(e.backend, 'Metal initialized')
  observe(e, '[qwen36-metal] graph ready on Apple M4 Pro: rows<=256')
  assert.match(e.backend, /active graph/)
  observe(e, '[qwen36] prompt of 154 tokens: 94 from the previous turn')
  assert.equal(cacheResult(e.kvReading, 154).cached, 94)
  observe(e, '[qwen36-metal] the Metal graph is off: incompatible; the CPU engine runs the model')
  assert.equal(e.backend, 'CPU')
  assert.deepEqual(await metalEnv(e, { arch: 'unknown' }, { compute: 2 }), {})
  assert.deepEqual(await metalEnv(e, { arch: 'qwen36' }, {}), {})
})
test('benchmark changes the prefix once and reuses the shortened history on the next step', () => {
  for (const short of [true, false]) {
    const test = cacheScenario(short)
    test.advance(0, 'OK')
    const before = structuredClone(test.messages(1))
    test.advance(1, 'LAKE-47')
    assert.equal(test.messages(2)[0].content.includes(opening), !short)
    assert.equal(test.messages(2)[2].content, before[2].content)
    const compressed = structuredClone(test.messages(2))
    test.advance(2, 'LAKE-47')
    assert.deepEqual(test.messages(3).slice(0, 3), compressed)
  }
  assert.equal(new Engine({ file: '/nonexistent/file' }).cfg.essential, true)
})
