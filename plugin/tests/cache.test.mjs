import test from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { assignSlot, sessionKey, localTitle } from '../cache.js'
import { prepare, fitOutput, observe } from '../transport.js'
import { bind } from '../mode.js'
import { Engine } from '../engine.js'
const path = '/v1/chat/completions'
const messages = [{ role: 'user', content: 'question' }]
const job = (id = 'a') => ({
  body: { messages, model: 'brand-new' },
  path,
  sessionKey: sessionKey('random', id),
  marked: true,
  raw: Buffer.from('raw'),
})
test('slot affinity is per process and per chat, LRU within exact health capacity', () => {
  const e = { metrics: { slots: 2 }, cfg: { cacheAffinity: true } }
  const seq = ['a', 'b', 'b', 'a', 'c', 'a', 'b'].map((id) => {
    const j = job(id)
    assignSlot(e, j)
    assert.equal(j.raw, null)
    return j.body.cache_slot
  })
  assert.deepEqual(seq, [0, 1, 1, 0, 1, 0, 1])
  assert.equal(e.chatSlots.size, 2)
  assert.notEqual(sessionKey('new', 'a'), sessionKey('random', 'a'))
  assert.match(sessionKey('random', 'a'), /^[a-f0-9]{32}$/)
})
test('unknown capabilities, explicit slots, unmarked clients and unrelated purposes keep original payload', () => {
  for (const patch of [
    { marked: false },
    { sessionKey: null },
    { title: true },
    { path: '/v1/completions' },
    { body: { messages, cache_slot: 1 } },
  ]) {
    const j = { ...job(), ...patch }
    const before = JSON.stringify(j)
    assignSlot({ cfg: { cacheAffinity: true }, metrics: { slots: 4 } }, j)
    assert.equal(JSON.stringify(j), before)
  }
  for (const slots of [undefined, 0, 1, 129, 1.5]) {
    const j = job()
    assignSlot({ cfg: { cacheAffinity: true }, metrics: { slots } }, j)
    assert.ok(!('cache_slot' in j.body))
    assert.ok(j.raw)
  }
  const j = job()
  assignSlot({ cfg: { cacheAffinity: false }, metrics: { slots: 2 } }, j)
  assert.equal(j.slot, undefined)
})
test('local title supports streaming and JSON without displaying private input', () => {
  const text =
    'Generate the session title from this JSON array of human messages:\n[{"seq":1,"text":"page HTML confidential"}]'
  for (const stream of [false, true]) {
    let out = ''
    const res = {
      writeHead: (status) => assert.equal(status, 200),
      write: (s) => (out += s),
      end: (s) => (out += s),
    }
    assert.equal(
      localTitle({ stream, messages: [{ role: 'user', content: [{ type: 'text', text }] }] }, res),
      true,
    )
    assert.match(out, /Untitled/)
    assert.doesNotMatch(out, /confidential/)
    assert.equal(out.includes('[DONE]'), stream)
    assert.equal(localTitle({ messages }, res), true)
    assert.equal(localTitle({ messages: [{ role: 'user', content: text + 'broken' }] }, res), true)
  }
})
test('compact file fields preserve parameter types, authorization instructions and unknown descriptions', () => {
  const original = {
    type: 'function',
    function: {
      name: 'edit',
      parameters: {
        required: ['file_path', 'new_string'],
        properties: {
          file_path: {
            type: 'string',
            description:
              'Path to edit, resolved by the filesystem backend. Provide `file_path` before `old_string` and `new_string` in the arguments.',
          },
          new_string: { type: 'string', description: 'Custom text' },
          justification: { description: 'Approval required' },
        },
      },
    },
  }
  const j = job()
  j.body.tools = [original]
  prepare(j, { leanTools: true }, {})
  assert.ok(j.savedChars > 0)
  const copy = structuredClone(j.body.tools[0])
  copy.function.parameters.properties.file_path.description =
    original.function.parameters.properties.file_path.description
  assert.deepEqual(copy, original)
  assert.notEqual(
    original.function.parameters.properties.file_path.description,
    j.body.tools[0].function.parameters.properties.file_path.description,
  )
})
test('inherited maximum capped by physical limits only on eligible chat', () => {
  for (const autoOutput of [true, false]) {
    const j = { ...job(), autoOutput }
    j.body.max_completion_tokens = 128000
    fitOutput(j, { continuity: true }, { context: 32768, maxOutput: 16384 })
    assert.equal(j.sentOutput, autoOutput ? 16384 : 128000)
  }
})
test('cache telemetry distinguishes zero from absent or invalid data', async () => {
  for (const n of [undefined, 0, 100, -5, 201]) {
    const t = {},
      stream = observe(t, true)
    stream.end(
      Buffer.from(
        JSON.stringify({ usage: { prompt_tokens: 200, prompt_tokens_details: { cached_tokens: n } } }),
      ),
    )
    for await (const buf of stream) assert.ok(buf.length)
    assert.equal(t.cached, n === 100 || n === 0 ? n : undefined)
  }
})
test('preload from rest only if live agent is in mode and model remains selected', async () => {
  for (const state of ['ok', 'held', 'superseded', 'disposed', 'unregistered', 'wrong-preset']) {
    const events = {},
      calls = [],
      session = { id: 's' },
      route = { provider: 'colibri-local', model: 'new' }
    const agent = { session, model: { current: () => route }, ctx: {} }
    const e = {
      cfg: { multi: true, preselect: true },
      server: { listening: true },
      held: state === 'held',
      dispatch: async (op, p) => calls.push([op, p.id, p.cold]),
    }
    const ctx = {
      agentPresets: {
        presetForSession: () => 'colibri-mode',
        composedPreset: () => (state === 'wrong-preset' ? 'other' : 'colibri-mode'),
      },
      get: () => ({ get: () => agent }),
      on: (k, f) => (events[k] = f),
      effect: (f) => (events.close = f()),
    }
    bind(
      ctx,
      e,
      () => [],
      () => state !== 'unregistered',
    )
    events['session/event'](session, { type: 'model/selection', data: { ...route } })
    if (state === 'superseded') route.provider = 'other'
    if (state === 'disposed') events.close()
    await wait(155)
    assert.deepEqual(calls, state === 'ok' ? [['preselect', 'new', true]] : [], state)
    events.close()
  }
})
test('stale sessions and active transfers cannot wake or replace an engine', async () => {
  for (const patch of [
    { held: true },
    { pending: 1 },
    { receiving: 1 },
    { externalServer: true },
    { child: {} },
    { control: {} },
    { closed: true },
    {},
  ]) {
    const e = new Engine({ file: '/nonexistent/dsh-test-prefs' })
    Object.assign(e, { server: { listening: true }, models: [{ path: '/virtual', id: 'future' }] }, patch)
    let launches = 0
    e.start = async () => launches++
    await e.preselect({ cold: true, id: 'future', valid: () => true })
    assert.equal(launches, Object.keys(patch).length ? 0 : 1)
  }
})
test('model and session caps are respected even when the adapter overshoots', () => {
  const j = { ...job(), autoOutput: true, outputCap: 200 }
  j.body.max_tokens = 500
  fitOutput(j, { continuity: true }, { context: 16000, maxOutput: 16000 })
  assert.equal(j.sentOutput, 200)
})
test('sampling activity only tracks the current local job and leaves completed requests alone', async () => {
  const e = new Engine({ file: '/nonexistent/dsh-test-prefs' })
  e.child = {}
  e.liveJob = { progress: 1, phase: 'writing', generated: 20 }
  e.status = async () => ({ active: 1, phase: 'writing', generated: 20, readSeconds: 12 })
  await e.sample()
  assert.equal(e.liveJob.progress, 1)
  e.status = async () => ({ active: 1, phase: 'writing', generated: 24, readSeconds: 12 })
  await e.sample()
  assert.equal(e.liveJob.generated, 24)
  assert.equal(e.liveJob.readSeconds, 12)
  assert.ok(e.liveJob.progress > 1)
  e.status = async () => {
    e.liveJob = { progress: 2 }
    return { active: 1, phase: 'writing', generated: 99 }
  }
  await e.sample()
  assert.deepEqual(e.liveJob, { progress: 2 })
})
test('2.0.5 preferences retain custom model limits and new switches persist independently', async () => {
  const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const tmp = mkdtempSync(join(tmpdir(), 'colibri-prefs-'))
  try {
    const file = join(tmp, 'prefs.json')
    const selected = join(tmp, 'model')
    const old = {
      root: tmp,
      selected,
      auto: false,
      recovery: true,
      multi: true,
      sync: false,
      idle: 15,
      noThinking: true,
      continuity: false,
      preselect: false,
      profiles: { [selected]: { ctx: 4096 } },
    }
    writeFileSync(file, JSON.stringify({ cfg: old }))
    const e = new Engine({ file })
    for (const k of ['cacheAffinity', 'leanTools', 'retryFence', 'compactRuntime'])
      assert.equal(e.cfg[k], true)
    e.scan = async () => [{ id: 'test', path: selected }]
    await e.dispatch('save', {
      ...e.cfg,
      profilePath: '',
      leanTools: false,
      retryFence: false,
      compactRuntime: false,
    })
    const restored = new Engine({ file }).cfg
    assert.equal(restored.cacheAffinity, true)
    assert.equal(restored.leanTools, false)
    assert.equal(restored.retryFence, false)
    assert.equal(restored.compactRuntime, false)
    for (const k of Object.keys(old)) assert.deepEqual(restored[k], old[k])
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})
test('compaction follows changing physical windows rather than a fixed 32k assumption', async () => {
  const { budgets, localPolicies, threshold } = await import('../context.js')
  const e = {
    server: {},
    child: {},
    id: 'adaptive',
    models: [{ path: '/virtual', id: 'adaptive' }],
    cfg: { profiles: {} },
  }
  const service = { config: { thresholdRatio: 0.875, headroomTokens: 0, maxTokens: 1024, modelPolicies: [] } }
  const registry = { presetForSession: () => 'colibri-mode', serviceFor: () => service }
  const rules = localPolicies()
  for (const context of [8192, 32768, 65536, 16384]) {
    e.metrics = { context }
    const list = budgets(e, { list: [{ id: e.id, contextWindow: 128000 }] })
    assert.equal(list[0].capacity, context)
    assert.equal(rules.update(registry, {}, list), true)
    assert.equal(service.config.modelPolicies.length, 1)
    const policy = service.config.modelPolicies[0]
    assert.equal(policy.headroomTokens, 128000 - context)
    assert.equal(Math.floor(policy.thresholdRatio * 128000), threshold(context))
  }
  rules.release()
  assert.deepEqual(service.config.modelPolicies, [])
})
test('late title of chat A stays isolated after chat B, disposal revokes the marker', () => {
  const hooks = {}
  const e = { cfg: { cacheAffinity: true }, port: 8000, modeKey: 'test', server: { listening: true } }
  const registry = { presetForSession: (s) => s.preset }
  bind({ on: (k, f) => (hooks[k] = f), effect: (f) => (hooks.close = f()), agentPresets: registry }, e)
  const headers = (sessionId, purpose) => {
    const h = new Headers()
    hooks['llm-pi-ai/request-headers'](
      { provider: 'colibri-local', baseURL: 'http://127.0.0.1:8000/v1', sessionId, purpose },
      h,
      () => {},
    )
    return h
  }
  const agents = ['first', 'second'].map((id) => ({
    session: { id, preset: 'colibri-mode' },
    model: { current: () => ({ provider: 'colibri-local' }) },
    ctx: { tools: { getAll: () => [], restrict: () => () => {} } },
  }))
  for (const agent of agents) {
    hooks['agent/status']({ agent, status: 'running' })
    const h = headers(agent.session.id)
    assert.equal(h.get('x-colibri-session'), sessionKey('test', agent.session.id))
    hooks['agent/status']({ agent, status: 'idle' })
  }
  assert.equal(headers('first', 'session-title').get('x-colibri-title'), 'test')
  assert.equal(headers('first', 'summary').has('x-colibri-title'), false)
  hooks['agent/disposed']({ agent: agents[0] })
  assert.equal(headers('first', 'session-title').has('x-colibri-title'), false)
  agents[1].session.preset = 'standard'
  assert.equal(headers('second', 'session-title').has('x-colibri-title'), false)
  hooks.close()
})
test('stream passes oversized data and recovers at next complete event', async () => {
  const t = {},
    s = observe(t)
  const parts = [
    Buffer.from('data: ' + 'X'.repeat(262145)),
    Buffer.from('Y\r\n\r\nda'),
    Buffer.from('ta: {"choices":[{"finish_reason":"stop"}]}\r\n\r\ndata: [DONE]'),
  ]
  const received = []
  const run = (async () => {
    for await (const b of s) received.push(b)
  })()
  for (const b of parts) s.write(b)
  s.end()
  await run
  assert.deepEqual(Buffer.concat(received), Buffer.concat(parts))
  assert.equal(t.finish, 'stop')
  assert.equal(t.incomplete, true)
})
test('lookup respects manual mode, active selection and incomplete models', async () => {
  const { lookup } = await import('../router.js')
  const e = {
    models: [
      { path: 'a', id: 'a' },
      { path: 'b', id: 'b' },
      { path: 'c', id: 'c', error: 'incomplete' },
    ],
    cfg: { multi: false, selected: 'a' },
  }
  assert.equal(lookup(e, 'b'), undefined)
  assert.equal(lookup(e, 'a').path, 'a')
  e.running = { selected: 'b' }
  assert.equal(lookup(e, 'a'), undefined)
  assert.equal(lookup(e, 'b').path, 'b')
  e.cfg.multi = true
  assert.equal(lookup(e, 'a').path, 'a')
  assert.equal(lookup(e, 'c'), undefined)
})
test('tool schema tokens require a reported value within the prompt size', async () => {
  for (const n of [undefined, 0, 45, -1, 201, '45', 1.25]) {
    const t = {},
      stream = observe(t, true)
    stream.end(
      Buffer.from(
        JSON.stringify({ usage: { prompt_tokens: 200, prompt_tokens_details: { tool_tokens: n } } }),
      ),
    )
    for await (const buf of stream) assert.ok(buf.length)
    assert.equal(t.toolTokens, n === 45 || n === 0 ? n : undefined)
  }
})
