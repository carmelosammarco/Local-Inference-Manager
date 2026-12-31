import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bind, modeId } from '../mode.js'
import { prepare } from '../transport.js'
const local = 'colibri-local'
function fixture(preset = 'standard') {
  const events = {}
  const state = { preset, live: preset, attempts: 0, releases: 0 }
  const session = { id: 'a', header: {}, requestHeader: () => state.header }
  const agent = {
    id: 'a',
    session,
    status: 'idle',
    model: { current: () => state.route },
    ctx: {
      tools: {
        getAll: () => [{ name: 'read' }, { name: 'bash' }],
        restrict: ({ allow }) => {
          state.allow = allow
          return () => state.releases++
        },
      },
    },
  }
  const registry = {
    presetForSession: () => state.preset,
    composedPreset: () => state.live,
    async select(a, id) {
      state.attempts++
      assert.equal(a, agent)
      if (state.locked) throw Error('locked')
      state.live = state.preset = id
    },
  }
  const engine = {
    cfg: { tools: { read: true, terminal: false }, noThinking: true },
    modeKey: 'fixture',
    server: { listening: true },
    port: 8000,
  }
  bind(
    {
      agentPresets: registry,
      get: (k) => (k === 'agents' ? { get: () => agent } : undefined),
      on: (k, f) => (events[k] = f),
      effect: (f) => (state.close = f()),
    },
    engine,
  )
  const choose = (provider = local, model = 'future/400B') => {
    state.route = { provider, model }
    events['session/event'](session, { type: 'model/selection', data: state.route })
  }
  const start = () => events['agent/status']({ agent, status: (agent.status = 'running') })
  const step = () => events['agent/pre-step']({ agent, modelSelection: state.route }, () => true)
  const stream = (patch = {}) =>
    events['llm/stream']({ ...state.route, sessionId: 'a', ...patch }, () => true)
  return { state, choose, start, step, stream, events, agent, engine, registry }
}
test('new chat follows local selection, filters apply to unknown model ids and supported reasoning modes', async () => {
  const f = fixture()
  f.choose()
  await Promise.resolve()
  assert.equal(f.state.live, modeId)
  f.start()
  assert.equal(await f.step(), true)
  assert.deepEqual(f.state.allow, ['read'])
  assert.equal(f.stream(), true)
  const h = new Headers()
  f.events['llm-pi-ai/request-headers'](
    { ...f.state.route, sessionId: 'a', baseURL: 'http://127.0.0.1:8000/v1' },
    h,
    () => {},
  )
  const job = {
    marked: h.get('x-colibri-mode') === f.engine.modeKey,
    path: '/v1/chat/completions',
    body: { functions: [{ name: 'read' }, { name: 'bash' }] },
  }
  prepare(job, f.engine.cfg, { id: f.state.route.model, path: '/future', efforts: ['none'] })
  assert.deepEqual(
    job.body.tools.map((t) => t.function.name),
    ['read'],
  )
  assert.equal(job.body.enable_thinking, false)
  assert.throws(() => f.stream({ sessionId: 'b' }), /Local Inference Manager/)
  f.state.live = 'work'
  assert.throws(() => f.stream(), /Local Inference Manager/)
  f.state.close()
  assert.equal(f.state.releases, 1)
})
test('locked chats and wrong compositions stop before inference', async () => {
  for (const id of ['standard', 'work', 'colibri-mode-2', 'Colibrì-mode', null, modeId]) {
    const f = fixture(id)
    f.state.locked = true
    f.state.live = 'custom'
    f.choose()
    await new Promise((resolve) => setImmediate(resolve))
    f.start()
    await assert.rejects(f.step(), /New task/)
    assert.throws(() => f.stream(), /Local Inference Manager/)
    assert.equal(f.state.preset, id)
    assert.equal(f.state.allow, undefined)
    f.state.close()
  }
})
test('other providers, title and maintenance requests stay independent', async () => {
  const f = fixture()
  f.choose('colibri-local-copy')
  await Promise.resolve()
  f.start()
  assert.equal(await f.step(), true)
  assert.equal(f.stream(), true)
  assert.equal(f.state.attempts, 0)
  assert.equal(f.state.allow, undefined)
  for (const purpose of ['session-title', 'compaction'])
    assert.equal(f.stream({ provider: local, purpose }), true)
  f.state.close()
})
test('ignore stale selections, old sessions, running agents and disposed instances', async () => {
  for (const action of ['changed', 'running', 'disposed', 'closed', 'history', 'subagent']) {
    const f = fixture()
    if (action === 'history') f.state.header = {}
    if (action === 'subagent') f.agent.session.header.origin = 'subagent'
    f.choose()
    if (action === 'changed') f.choose('external')
    if (action === 'running') f.start()
    if (action === 'disposed') f.events['agent/disposed']({ agent: f.agent })
    if (action === 'closed') f.state.close()
    await Promise.resolve()
    assert.equal(f.state.attempts, 0, action)
    if (action !== 'closed') f.state.close()
  }
})
test('no local chat is sent through a different process or unavailable router', async () => {
  const f = fixture(modeId)
  f.choose()
  f.start()
  await f.step()
  for (const flags of [
    { externalServer: true },
    { externalServer: false, server: null },
    { server: { listening: false } },
  ]) {
    Object.assign(f.engine, flags)
    assert.throws(
      () =>
        f.events['llm-pi-ai/request-headers'](
          { ...f.state.route, sessionId: 'a', baseURL: 'http://127.0.0.1:8000/v1' },
          new Headers(),
          () => assert.fail(),
        ),
      /Colibrì router/,
    )
  }
  f.state.close()
})
test('stop an unplanned summary only for Colibri in its preset', () => {
  for (const preset of ['standard', 'work', 'colibri-mode']) {
    const f = fixture(preset)
    for (const strategy of ['local', 'auto', 'native']) {
      f.engine.cfg.strategy = strategy
      const attempt = () => f.stream({ provider: local, purpose: 'compaction' })
      if (strategy !== 'native' && preset === modeId) assert.throws(attempt, /authorized/)
      else assert.equal(attempt(), true)
      assert.equal(f.stream({ provider: 'other', purpose: 'compaction' }), true)
    }
    f.state.close()
  }
})
