import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Manager } from '../manager.js'
import { Engine } from '../engine.js'
import { fields, drivers } from '../runtime.js'
import { benchmarkPayload } from '../drivers/colibri-benchmark.js'
import { record, authorize, describe, localListener } from '../drivers/external.js'
const item = {
  k: 'ollama',
  port: 11434,
  p: { pid: 281, parent: 24, born: 'now', exe: '/path/ollama' },
  method: 'term',
  models: [],
  state: 'idle',
}
test('only one loopback listener may be selected', () => {
  assert.equal(localListener('p123\nf1\nn127.0.0.1:1234', 1234), 123)
  for (const x of [
    'p123\nn*:1234',
    'p123\nn127.0.0.1:1111',
    'p123\nn127.0.0.1:1234\np456\nn127.0.0.1:1234',
    '',
  ])
    assert.throws(() => localListener(x, 1234))
})
for (const [k, response, state] of [
  ['lmstudio', { models: [{ key: 'one', loaded_instances: [{ id: 1 }] }] }, 'loaded'],
  ['lmstudio', { models: [{ key: 'one', loaded_instances: [] }] }, 'idle'],
  ['ollama', { models: [] }, 'idle'],
  ['ollama', { models: [{ name: 'm' }] }, 'loaded'],
  ['omlx', { data: [{ id: 'm' }] }, 'unknown'],
  ['llamacpp', { default_generation_settings: {} }, 'loaded'],
  ['colibri', { arch: 'test', scheduler: {}, status: 'ok' }, 'loaded'],
]) {
  test(k + ' external ' + state, () => {
    const detail = describe(k, response)
    assert.equal(detail.state, state)
    assert.throws(() => describe(k, {}))
    const a = record(null, { ...item, k, ...detail })
    const b = record(a, a.item)
    assert.equal(b.public.token, a.public.token)
    if (state !== 'idle') assert.throws(() => authorize(a, b, { token: a.public.token }), /Confirm/)
    assert.equal(authorize(a, b, { token: a.public.token, confirm: state !== 'idle' }), a.item)
  })
}
test('GUI requires confirmation even at rest and does not trust UI-supplied PID', () => {
  const a = record(null, { ...item, method: 'app' })
  assert.throws(() => authorize(a, a, { token: a.public.token, pid: 1 }))
  assert.equal(authorize(a, a, { token: a.public.token, pid: 1, confirm: true }).p.pid, 281)
})
for (const [key, value] of Object.entries({
  port: 9999,
  state: 'loaded',
  models: ['changed'],
  p: { ...item.p, born: 'later' },
  k: 'omlx',
})) {
  test('stale consent rejected after change to ' + key, () => {
    const old = record(null, item),
      fresh = record(old, { ...item, [key]: value })
    assert.throws(() => authorize(old, fresh, { token: old.public.token, confirm: true }))
    assert.throws(() => authorize(old, null, { token: old.public.token, confirm: true }))
  })
}
for (const key of ['colibri', 'llamacpp', 'omlx']) {
  test(key + ' saved installations and removing a shortcut leave files intact', async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'lim405-'))
    t.after(() => rmSync(dir, { recursive: true, force: true }))
    const e = new Engine({ file: join(dir, 'engine.json') }),
      m = new Manager(e)
    const cfg = { exe: dir, label: 'Stable', root: dir, port: 8125 }
    m.configure(key, cfg)
    m.configure(key, { ...cfg, label: 'Beta', exe: dir + '/beta' })
    await assert.rejects(m.command({ key, action: 'externalStop', sessionId: 'a' }))
    await assert.rejects(m.command({ key, action: 'forgetInstall', label: 'Beta', exe: 'stale' }))
    await m.command({ key, action: 'forgetInstall', label: 'Beta', exe: dir + '/beta' })
    const saved = new Manager(e).cfg
    assert.equal(saved.installs[key].length, 1)
    assert.equal(saved[key].exe, dir + '/beta')
    assert.ok(existsSync(dir))
  })
}
test('driver settings remain separate with automatic hardware defaults', async () => {
  for (const key of ['lmstudio', 'ollama']) {
    const p = fields(drivers[key].definition)
    assert.deepEqual(p, { ctx: 8192, thinking: false, continuation: true, ...(key==='ollama'?{kv:'f16'}:{}) })
  }
  assert.throws(() => fields(drivers.ollama.definition, { flash: false, kv: 'q8_0' }))
  for (const flash of [true, false, undefined]) {
    let env
    await drivers.ollama.start({
      port: 4321,
      cfg: {},
      profile: { flash },
      spawn: async (_, x) => (env = x),
      wait: async () => {},
    })
    assert.equal(env.OLLAMA_FLASH_ATTENTION, flash === undefined ? undefined : flash ? '1' : '0')
  }
})
test('LM Studio keeps GGUF tuning out of MLX and clamps short contexts', async () => {
  for (const format of ['gguf', 'mlx']) {
    let payload
    await drivers.lmstudio.load(
      {
        profile: { ctx: 8192, flash: true, kvGPU: false },
        api: async (_, x) => {
          if (!x) return { models: [{ key: 'sample', type: 'llm', format, max_context_length: 4096, loaded_instances: payload ? [{ id: 'loaded' }] : [] }] }
          payload = x
          return {}
        },
      },
      'sample',
    )
    assert.equal(payload.context_length, 4096)
    assert.equal(payload.flash_attention, format === 'mlx' ? undefined : true)
    assert.equal(payload.offload_kv_cache_to_gpu, format === 'mlx' ? undefined : false)
  }
})
test('Colibrì benchmark uses its own supported controls, not another engine profile', () => {
  const e = { models: [{ id: 'a', path: 'x', efforts: ['high', 'none'] }], cfg: { efforts: { x: 'high' } } }
  assert.equal(benchmarkPayload(e, 'a', {}).reasoning_effort, 'high')
  e.cfg.noThinking = true
  assert.deepEqual(benchmarkPayload(e, 'a', {}), { enable_thinking: false, reasoning_effort: 'none' })
  assert.deepEqual(benchmarkPayload(e, 'other', {}), {})
})
import { profileFlags } from '../manager.js'
import { prepare } from '../transport.js'
import { filter } from '../local-wire.js'
import { mask } from '../mode.js'
const groups = {
  read: ['read'],
  write: ['write'],
  edit: ['edit'],
  search: ['glob', 'grep'],
  terminal: ['bash', 'pwsh'],
  computer: ['cua_run_code', 'load_workspace_dependencies'],
  codex: ['subagent_codex'],
  composio: ['composio_one', 'composio_two'],
}
const names = [...Object.values(groups).flat(), 'not_authorized']
const history = [
  { role: 'user', content: 'remember 405' },
  { role: 'assistant', content: 'OK' },
  { role: 'user', content: 'read this?' },
]
for (const key of ['colibri', 'ollama', 'lmstudio', 'llamacpp', 'omlx']) {
  test(key + ' checks 256 manual tool masks and presets for both API formats', () => {
    const profiles = ['chat', 'files', 'dev'].map((name) => profileFlags(name))
    for (let i = 0; i < 256; i++) {
      const flags = Object.fromEntries(Object.keys(groups).map((group, j) => [group, !!(i & (1 << j))]))
      profiles.push(profileFlags('custom', flags))
    }
    for (const [index, flags] of profiles.entries()) {
      const expected = Object.entries(groups)
        .filter(([k]) => flags[k])
        .flatMap(([, v]) => v)
      if (index < 3)
        assert.deepEqual(
          expected,
          [[], ['read', 'write', 'edit'], ['read', 'write', 'edit', 'glob', 'grep', 'bash', 'pwsh']][index],
        )
      mask(
        {
          getAll: () => names.map((name) => ({ name })),
          restrict: ({ allow }) => assert.deepEqual(allow, expected),
        },
        null,
        flags,
      )
      for (const legacy of [false, true]) {
        const definitions = names.map((name) => ({ name, parameters: { type: 'object', properties: {} } }))
        const body = {
          model: 'arbitrary',
          messages: structuredClone(history),
          parallel_tool_calls: true,
          tool_choice: 'auto',
          ...(legacy
            ? { functions: definitions }
            : { tools: definitions.map((fn) => ({ type: 'function', function: fn })) }),
        }
        const cfg = { tools: flags }
        let out
        if (key === 'colibri') {
          prepare({ body, path: '/v1/chat/completions', marked: true }, cfg, { path: 'test' })
          out = body
        } else {
          const r = { cfg, profile: { ctx: 8192, thinking: false } }
          const counts = filter(r, body, {}, { modeKey: 'x' })
          assert.equal(counts.sent, expected.length)
          out = drivers[key].chat(r, body).body
        }
        const sent = JSON.parse(JSON.stringify(out))
        assert.deepEqual(sent.messages, history)
        assert.deepEqual(
          (sent.tools || []).map((t) => t.function.name),
          expected,
        )
        assert.equal(sent.functions, undefined)
        if (!expected.length)
          for (const field of ['tools', 'parallel_tool_calls', 'function_call', 'tool_choice'])
            assert.ok(!(field in sent))
      }
    }
  })
}
import { bind } from '../mode.js'
test('non-local providers and unrelated modes keep original headers, tools and pre-step', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'mode405-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const e = new Engine({ file: join(dir, 'engine.json') })
  new Manager(e)
  const handlers = {}
  let mode = 'standard'
  bind(
    {
      agentPresets: { presetForSession: () => mode, composedPreset: () => mode },
      on: (name, fn) => (handlers[name] = fn),
      effect: (fn) => t.after(fn()),
    },
    e,
  )
  for (mode of ['standard', 'work', 'my-preset']) {
    const route = { provider: 'other-provider', model: 'identical-id' }
    const session = { id: 'remote', requestHeader: () => ({ config: route }) }
    const agent = {
      session,
      model: { current: () => route },
      ctx: { tools: { getAll: () => assert.fail('mask applied outside LIM') } },
    }
    handlers['agent/status']({ agent, status: 'running' })
    const headers = new Headers({ existing: 'value' })
    const next = () => true
    assert.equal(await handlers['agent/pre-step']({ agent, modelSelection: route }, next), true)
    assert.equal(
      handlers['llm-pi-ai/request-headers']({ ...route, sessionId: 'remote' }, headers, next),
      true,
    )
    assert.deepEqual([...headers], [['existing', 'value']])
    for (const provider of ['colibri-local', ...Object.values(drivers).map((d) => d.definition.provider)]) {
      await assert.rejects(
        handlers['agent/pre-step']({ agent, modelSelection: { ...route, provider } }, next),
        /Local Inference/,
      )
    }
  }
})

test('explicit switch binds the same session by provider, rejects stale and failed switches', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'switch405-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const m = new Manager(new Engine({ file: join(dir, 'engine.json') }))
  for (const k of ['ollama', 'lmstudio']) m.runs[k].models = [{ id: 'same' }]
  m.activate = async (k, id) => {
    m.active = k
    m.runs[k].id = id
  }
  const go = (key, from) => m.command({
    action: 'switchLocal', key, id: 'same', sessionId: 's', expectedOwner: from, expectedActive: from,
  })
  assert.equal((await go('ollama', null)).pinned, 'ollama')
  assert.equal((await go('lmstudio', 'ollama')).pinned, 'lmstudio')
  assert.equal(m.destination({ id: 's' }).provider, m.runs.lmstudio.d.provider)
  assert.equal(m.destination({ id: 'other' }), undefined)
  await assert.rejects(go('ollama', 'ollama'), /Session changed/)
  m.activate = async () => { throw Error('failed load') }
  await assert.rejects(go('ollama', 'lmstudio'), /failed load/)
  assert.deepEqual(Object.values(m.cfg.sessions), ['lmstudio'])
})

test('chat refresh observes resident model only while idle', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'resident405-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const m = new Manager(new Engine({ file: join(dir, 'engine.json') }))
  m.active = 'ollama'
  const r = m.runs.ollama
  r.ready = true
  r.driver = { ...r.driver, resident: async () => 'confirmed' }
  const action = { action: 'view', sessionId: 'live', resident: true }
  await m.command(action)
  assert.equal(r.id, 'confirmed')
  m.inflight = 1
  r.id = 'busy'
  await m.command(action)
  assert.equal(r.id, 'busy')
})
