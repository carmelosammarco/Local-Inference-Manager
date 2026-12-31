import test from 'node:test'
import assert from 'node:assert/strict'
import { fitOutput } from '../transport.js'
import { bind, metrics } from '../mode.js'
const cfg = { continuity: true, strategy: 'native' }
const caps = { context: 16384, maxOutput: 16384, compaction: true }
function job(limit = 1, key = 'max_tokens') {
  return {
    marked: true,
    autoOutput: true,
    path: '/v1/chat/completions',
    raw: Buffer.from('raw'),
    body: {
      model: 'unknown-model',
      messages: [
        { role: 'user', content: 'write code' },
        { role: 'assistant', content: '<html>' },
        { role: 'user', content: 'continue' },
      ],
      [key]: limit,
    },
  }
}
test('adaptive grant after model switch across 96 unknown model and engine combinations', () => {
  let n = 0
  for (const context of [512, 1024, 2048, 4096, 8192, 16384, 32768, 65536, 128000, 262144, 524288, 1000000])
    for (const maxOutput of [1, 128, 4096, 1000000])
      for (const key of ['max_tokens', 'max_completion_tokens']) {
        const j = job(1, key)
        j.body.model = 'future-' + ++n
        const snapshot = structuredClone(j.body.messages)
        fitOutput(j, cfg, { ...caps, context, maxOutput })
        assert.equal(j.body[key], Math.min(maxOutput, 8192, context / 2))
        assert.deepEqual(j.body.messages, snapshot)
        assert.equal(j.body.context_compaction, 'auto')
        assert.equal(j.raw, null)
      }
  assert.equal(n, 96)
})
test('actual Qwen budgets and preservation of larger requests', () => {
  for (const old of [2494, 1, 1, 1, 12000]) {
    const j = job(old)
    fitOutput(j, cfg, caps)
    assert.equal(j.initialOutput, old)
    assert.equal(j.sentOutput, Math.max(old, 8192))
  }
})
test('bypass all other presets, purposes, unknown health and inactive option', () => {
  for (const patch of [{ marked: false }, { path: '/v1/completions' }, { title: true }]) {
    const j = { ...job(), ...patch }
    fitOutput(j, cfg, caps)
    assert.deepEqual(j, { ...job(), ...patch })
  }
  for (const [settings, health] of [
    [{ strategy: 'native' }, caps],
    [cfg, null],
    [cfg, { context: 8192 }],
    [cfg, { ...caps, context: 0 }],
    [cfg, { ...caps, maxOutput: -1 }],
  ]) {
    const j = job()
    fitOutput(j, settings, health)
    assert.deepEqual(j.body, job().body)
    assert.ok(j.raw)
  }
})
test('no change to explicit caps, untrusted requests, structured continuations or unsupported compaction', () => {
  for (const cap of [1, 128, 2048, NaN]) {
    const j = { ...job(), outputCap: cap }
    fitOutput(j, cfg, caps)
    assert.equal(j.sentOutput, Number.isNaN(cap) ? 1 : cap)
  }
  const j = { ...job(), autoOutput: false }
  fitOutput(j, cfg, { ...caps, compaction: false })
  assert.ok(j.raw)
  for (const opts of [
    { add_generation_prompt: false },
    { continue_final_message: true },
    { max_completion_tokens: 13 },
    { n: 2 },
  ]) {
    const item = job()
    Object.assign(item.body, opts)
    fitOutput(item, cfg, caps)
    assert.ok(item.raw)
  }
})
test('server summary excludes tool chains and images, honors explicit opt-out', () => {
  for (const extra of [
    { role: 'tool', content: 'response' },
    { role: 'assistant', tool_calls: [{}], content: '' },
    { role: 'user', content: [{ type: 'image_url' }] },
  ]) {
    const j = job()
    j.body.messages.unshift(extra)
    fitOutput(j, cfg, caps)
    assert.equal(j.body.context_compaction, undefined)
  }
  const j = job()
  j.body.context_compaction = 'off'
  fitOutput(j, cfg, caps)
  assert.equal(j.body.context_compaction, 'off')
})
test('session scope, per-model cap, unknown profile, explicit session max and non-chat requests', () => {
  const hooks = {}
  let reserve = 4096,
    model = 'future',
    preset = 'colibri-mode'
  const config = { model, provider: 'colibri-local', maxTokens: 512 }
  const agent = {
    session: { id: 's', requestHeader: () => ({ config }) },
    model: { current: () => config },
    ctx: { tools: { getAll: () => [], restrict: () => () => {} } },
  }
  bind(
    { on: (k, f) => (hooks[k] = f), effect: (f) => f(), agentPresets: { presetForSession: () => preset } },
    { cfg, modeKey: 'key', server: { listening: true }, port: 8000 },
    () => [{ id: model, reserve }],
  )
  hooks['agent/status']({ agent, status: 'running' })
  const headers = (patch = {}) => {
    const h = new Headers()
    return hooks['llm-pi-ai/request-headers'](
      {
        provider: 'colibri-local',
        model: 'future',
        sessionId: 's',
        baseURL: 'http://127.0.0.1:8000/v1',
        ...patch,
      },
      h,
      () => h,
    )
  }
  assert.equal(headers().get('x-colibri-output-cap'), '512')
  delete config.maxTokens
  assert.equal(headers().get('x-colibri-output-cap'), '4096')
  reserve = 0
  assert.equal(headers().get('x-colibri-auto-output'), 'key')
  assert.equal(headers().has('x-colibri-output-cap'), false)
  for (const patch of [
    { purpose: 'summary' },
    { purpose: 'session-title' },
    { provider: 'other' },
    { model: 'other' },
  ])
    assert.equal(headers(patch).has('x-colibri-auto-output'), false)
  assert.throws(() => headers({ sessionId: 'other' }), /Local Inference Manager/)
  assert.throws(() => headers({ baseURL: 'http://127.0.0.1:9000/v1' }), /Colibrì router/)
  model = 'unknown'
  assert.equal(headers().has('x-colibri-auto-output'), false)
  model = 'future'
  for (preset of ['standard', 'custom', 'colibri-work', 'Colibrì-mode'])
    assert.throws(() => headers(), /Local Inference Manager/)
})
test('truncated messages are visible as such in session metrics', () => {
  const m = metrics(),
    s = {}
  m.accept(s, { type: 'request/context', data: { provider: 'colibri-local', model: 'future' } })
  m.accept(s, {
    type: 'assistant/message',
    time: 55,
    data: { stream: [{ type: 'chunk', chunk: { type: 'finish', reason: { kind: 'max-tokens' } } }] },
  })
  assert.equal(m.recent[0].status, 'Response limit')
})

test('local and adaptive never inject server-side auto summarization', () => {
  for (const strategy of ['local', 'auto', undefined]) {
    const j = job()
    fitOutput(j, { continuity: true, strategy }, caps)
    assert.equal(j.body.context_compaction, 'off')
    assert.equal(j.body.max_tokens, 8192)
  }
})
test('server compaction opt-out is scoped, also for auxiliary requests and disabled continuity', () => {
  for (const marked of [false, true])
    for (const checkpoint of [true, false]) {
      const j = { ...job(), marked, checkpoint }
      j.body.context_compaction = 'auto'
      fitOutput(j, { strategy: 'local', continuity: false }, caps)
      assert.equal(j.body.context_compaction, marked || checkpoint ? 'off' : 'auto')
    }
})
