import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { Engine } from '../engine.js'
import { Manager } from '../manager.js'
import { bind } from '../mode.js'
import { drivers, fields, Runtime } from '../runtime.js'
import { filter, budget } from '../local-wire.js'
function suite(t) {
  const dir = mkdtempSync(join(tmpdir(), 'lim4-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const e = new Engine({ file: join(dir, 'test.json') })
  const m = new Manager(e)
  return { dir, e, m }
}
test('LIM starts manually with empty model catalogs and separate ports', async (t) => {
  const { m } = suite(t)
  const v = await m.view()
  assert.equal(v.rows.length, 9)
  assert.equal(v.active, null)
  assert.equal(new Set(v.rows.map((x) => x.port)).size, 9)
  assert.equal(v.automatic, false)
  for (const x of v.rows) assert.deepEqual(x.models, [])
  assert.throws(() => m.configure('ollama', { port: 1234 }), /assigned port/)
  assert.throws(() => m.configure('lmstudio', { port: 8014 }), /assigned port/)
})
test('installation profiles preserve driver selection across restart', async (t) => {
  const { dir, e, m } = suite(t)
  m.configure('llamacpp', { exe: dir, label: 'test', root: dir, port: 8450 })
  const restored = new Manager(e)
  assert.equal(restored.runs.llamacpp.port, 8450)
  assert.equal(restored.cfg.installs.llamacpp[0].exe, dir)
  assert.ok(restored.installed('llamacpp').issue)
  m.configure('colibri', { exe: join(dir, 'c') })
  assert.equal(e.c, join(dir, 'c'))
  m.configure('colibri', { exe: '' })
  assert.equal(e.c, m.original.c)
})
test('catalog filtering keeps main GGUF and first shard only, and MLX models separately', async (t) => {
  const { m, dir } = suite(t)
  for (const name of [
    'mmproj.gguf',
    'model-mtp.gguf',
    'a.gguf',
    'b-00001-of-00002.gguf',
    'b-00002-of-00002.gguf',
  ])
    writeFileSync(join(dir, name), Buffer.from('474755460300000001000000000000000100000000000000', 'hex'))
  const r = m.runs.llamacpp
  r.cfg.root = dir
  await m.scan('llamacpp')
  assert.equal(r.models.length, 2)
  const p = join(dir, 'mlx')
  mkdirSync(p)
  for (const name of ['model.safetensors', 'config.json']) writeFileSync(join(p, name), '')
  m.runs.omlx.cfg.root = dir
  await m.scan('omlx')
  assert.equal(m.runs.omlx.models[0].id, 'mlx')
})
test('changing engines is refused before shutdown on failed installation checks', async (t) => {
  const { m } = suite(t)
  m.active = 'ollama'
  let stopped = false
  m.release = async () => (stopped = true)
  m.cfg.llamacpp.exe = '/missing/path'
  await assert.rejects(m.activate('llamacpp', 'abc'))
  assert.equal(stopped, false)
})
test('release failure preserves ownership and activation cannot overlap', async (t) => {
  const { m } = suite(t)
  m.active = 'ollama'
  m.runs.ollama.stop = async () => {
    throw Error('still alive')
  }
  await assert.rejects(m.release(), /still alive/)
  assert.equal(m.active, 'ollama')
  await m.exclusive(async () => {
    await assert.rejects(m.command({ action: 'stop', key: 'ollama' }), /Wait/)
  })
  assert.equal(m.busy, false)
})
test('manual activation protects inactive request and automatic activation pins only the engine', async (t) => {
  const { m, e } = suite(t)
  const s = { id: 'a' }
  await assert.rejects(m.ensure('ollama-local', 'a', s), /Start/)
  m.cfg.automatic = true
  const switched = []
  m.activate = async (k, id) => {
    m.active = k
    switched.push([k, id])
  }
  await m.ensure('ollama-local', 'same', s)
  await m.ensure('ollama-local', 'next', s)
  await assert.rejects(m.ensure('lmstudio-local', 'same', s), /new chat/)
  const reload = new Manager(e)
  const chat = { action: 'view', sessionId: s.id, light: true }
  assert.equal((await reload.command(chat)).pinned, 'ollama')
  assert.equal((await reload.command({ ...chat, sessionId: 'new' })).pinned, null)
  await assert.rejects(reload.command({ ...chat, action: 'start', key: 'lmstudio' }), /new chat/)
  await assert.rejects(reload.command({ ...chat, action: 'stop', key: 'ollama' }), /not available/)
  assert.equal(reload.active, null)
  await assert.rejects(reload.ensure('lmstudio-local', 'same', s), /new chat/)
  await m.ensure('lmstudio-local', 'same', { id: 'b' })
  assert.equal(switched.length, 3)
})
test('existing DSH history is checked before any automatic activation', async (t) => {
  const { m } = suite(t)
  m.history = async () => 'colibri'
  m.cfg.automatic = true
  await assert.rejects(
    m.ensure('ollama-local', 'test', {
      id: 'old',
      seq: 8,
      requestHeader: () => ({ config: { provider: 'colibri-local' } }),
    }),
    /new chat/,
  )
  assert.equal(m.active, null)
})
test('only the local preset gets headers, matching gateway and tools per provider', async (t) => {
  const { e, m } = suite(t)
  const handlers = {}
  let current = 'standard'
  const session = { id: 's', header: {}, requestHeader: () => ({ config: route }) }
  const route = { provider: 'ollama-local', model: 'one' }
  const agent = {
    session,
    model: { current: () => route },
    ctx: { tools: { getAll: () => [], restrict: () => () => {} } },
  }
  bind(
    {
      agentPresets: { presetForSession: () => current, composedPreset: () => current },
      on: (name, fn) => (handlers[name] = fn),
      effect: (fn) => t.after(fn()),
    },
    e,
  )
  const step = () => handlers['agent/pre-step']({ agent, modelSelection: route }, () => true)
  await assert.rejects(step(), /Local Inference/)
  current = 'colibri-mode'
  m.active = 'ollama'
  m.runs.ollama.daemon = 321
  m.runs.ollama.gateway = { listening: true }
  await step()
  const headers = new Headers()
  const call = (port) =>
    handlers['llm-pi-ai/request-headers'](
      { ...route, sessionId: 's', baseURL: 'http://127.0.0.1:' + port + '/v1' },
      headers,
      () => true,
    )
  assert.throws(() => call(8011))
  call(8012)
  assert.equal(headers.get('x-colibri-mode'), e.modeKey)
  assert.match(headers.get('x-colibri-session'), /^[a-f0-9]{32}$/)
  assert.equal(headers.has('x-colibri-auto-output'), false)
  const b = {
    model: 'one',
    messages: [{ role: 'user', content: 'hello' }],
    functions: [{ name: 'read' }, { name: 'bash' }],
  }
  const counts = filter(m.runs.ollama, b, Object.fromEntries(headers), e)
  assert.deepEqual(counts, { received: 2, sent: 0 })
  assert.equal(b.functions, undefined)
  assert.equal(b.tools, undefined)
})
test('settings validate context and isolate fields for each backend', () => {
  assert.throws(() => fields(drivers.ollama.definition, { ctx: 512, max: 513 }))
  assert.throws(() => fields(drivers.omlx.definition, { memory: -1 }))
  assert.equal(fields(drivers.omlx.definition, { gpu: 2 }).gpu, undefined)
  assert.equal(fields(drivers.llamacpp.definition, { gpu: 0 }).gpu, 0)
  const r = { profile: { ctx: 1024, max: 120 } }
  assert.equal(budget(r, { messages: [{ content: 'hiya' }] }), 120)
  assert.equal(budget(r, { messages: [{ content: 'hiya' }], max_tokens: 5 }), 5)
  assert.throws(() => budget(r, { messages: [{ content: 'test'.repeat(1000) }] }))
})
test('API catalog filters cloud and embedding-only entries', async () => {
  const ollama = await drivers.ollama.catalog({
    api: async () => ({ models: [{ name: 'a:cloud' }, { name: 'b', remote_host: 'cloud' }, { name: 'c' }] }),
  })
  assert.deepEqual(
    ollama.map((x) => x.id),
    ['c'],
  )
  const lm = await drivers.lmstudio.catalog({
    api: async () => ({
      models: [
        { key: 'a', type: 'embedding' },
        { key: 'b', type: 'llm' },
      ],
    }),
  })
  assert.deepEqual(
    lm.map((x) => x.id),
    ['b'],
  )
})
test('profile import enforces destination engine, model id and type', async (t) => {
  const { m } = suite(t)
  m.runs.ollama.models = [{ id: 'one' }]
  const x = {
    action: 'import',
    key: 'ollama',
    id: 'one',
    doc: { format: 'lim/4', key: 'lmstudio', kind: 'model', id: 'one', profile: { ctx: 2048 } },
  }
  await assert.rejects(m.command(x))
  x.doc.key = 'ollama'
  await m.command(x)
  assert.equal(m.cfg.ollama.profiles.one.ctx, 2048)
  assert.equal(m.cfg.lmstudio.profiles.one, undefined)
})
test('sync writes only new models to the exact local endpoint', async (t) => {
  const { m } = suite(t)
  const mutations = []
  const entry = {
    ns: 'host',
    revision: 4,
    value: {
      providers: { 'ollama-local': { baseURL: 'http://127.0.0.1:8012/v1', models: [{ id: 'one' }] } },
    },
  }
  m.bridge = () => ({
    llm: {
      listConfigurableProviders: () => [
        { provider: 'ollama-local', settingsNs: 'host', settingsPath: ['providers', 'ollama-local'] },
      ],
    },
    settings: { describe: () => [entry], mutate: (...args) => mutations.push(args) },
  })
  m.runs.ollama.models = [{ id: 'one' }, { id: 'two' }]
  await m.sync('ollama')
  assert.equal(mutations[0][1].length, 1)
  assert.equal(mutations[0][1][0].value.id, 'two')
  entry.value.providers['ollama-local'].baseURL = 'https://invalid.example'
  await assert.rejects(m.sync('ollama'))
})
const keys = ['colibri', ...Object.keys(drivers)]
for (let mask = 0; mask < (1 << keys.length); mask++) {
  test('LIM catalog matrix ' + mask.toString(2).padStart(keys.length, '0'), async (t) => {
    const { e, m } = suite(t)
    for (const [i, k] of keys.entries()) {
      const r = k === 'colibri' ? e : m.runs[k]
      r.models = mask & (1 << i) ? [{ id: 'same', label: 'same', path: '/demo' }] : []
      if (k === 'colibri') m.scanned = true
      else r.cfg.checked = true
    }
    const snapshot = await m.view()
    for (const [i, row] of snapshot.rows.entries()) {
      assert.equal(row.known, true)
      assert.equal(row.hasModels, !!(mask & (1 << i)))
      assert.equal(row.models.length, Number(row.hasModels))
      assert.equal(row.live, false)
    }
  })
}
for (const from of keys)
  for (const to of keys)
    for (const auto of [false, true]) {
      test('LIM exclusive ' + from + ' → ' + to + (auto ? ' auto' : ' manual'), async (t) => {
        const { e, m } = suite(t)
        const steps = []
        m.active = from
        m.cfg.automatic = auto
        m.installed = () => ({})
        m.open = async () => ({
          listening: true,
          close(f) {
            f()
          },
          closeAllConnections() {},
        })
        m.portInUse = async () => false
        e.port = 0
        e.models = [{ id: 'one', path: '/one' }]
        e.scan = async () => e.models
        e.external = async () => {
          e.server = await m.open()
          return false
        }
        if (from === 'colibri') {
          e.child = {}
          await e.external()
        }
        e.dispatch = async (op) => {
          if (op === 'load') {
            assert.ok(Object.values(m.runs).every((x) => !x.alive))
            e.child = {}
            steps.push('start colibri')
          } else if (op === 'stop') {
            steps.push('stop colibri')
            e.child = null
          }
        }
        for (const r of Object.values(m.runs)) {
          if (r.key === from) {
            r.child = {}
            r.gateway = await m.open()
          }
          r.models = [{ id: 'one' }]
          r.preflight = async (id) => {
            steps.push('check ' + r.key)
            return id
          }
          r.stop = async () => {
            steps.push('stop ' + r.key)
            r.child = null
          }
          r.activate = async () => {
            assert.ok(!e.child)
            assert.ok(Object.values(m.runs).every((x) => x.key === r.key || !x.alive))
            steps.push('start ' + r.key)
            r.child = {}
            r.id = 'one'
          }
        }
        const provider = to === 'colibri' ? 'colibri-local' : m.runs[to].d.provider
        const s = { id: 'fresh' }
        if(to==='exo'&&from!==to){
          await assert.rejects(m.command({action:'start',key:to,id:'one'}),/participation/)
          assert.ok(!steps.some(x=>x.startsWith('stop')))
          await m.command({action:'join',key:to})
        }else if (!auto) {
          if (from !== to) await assert.rejects(m.ensure(provider, 'one', s), /Start/)
          await m.command({ action: 'start', key: to, id: 'one' })
        }
        await m.ensure(provider, 'one', s)
        assert.deepEqual(
          keys.filter((k) => m.live(k)),
          [to],
        )
        if (from !== to) {
          const stop = steps.indexOf('stop ' + from)
          assert.ok(stop >= 0 && steps.indexOf('start ' + to) > stop)
          if (to !== 'colibri') assert.ok(steps.indexOf('check ' + to) < stop)
        }
      })
    }
test(
  'LIM rejects unavailable Metal before stopping the previous service',
  { skip: process.platform !== 'darwin' || process.arch !== 'arm64' || !!process.env.COLI_ENGINE },
  async (t) => {
    const { e, m } = suite(t)
    e.metalDir = e.file + '.empty-metal'
    e.models = [{ id: 'one', arch: 'qwen36', canSelectMetal: true, path: '/one' }]
    e.scan = async () => e.models
    m.active = 'ollama'
    m.installed = () => ({})
    m.portInUse = async () => false
    e.cfg.profiles['/one'] = { compute: 2 }
    let stopped = false
    m.release = async () => (stopped = true)
    await assert.rejects(m.activate('colibri', 'one'), /Metal/)
    assert.equal(stopped, false)
  },
)
test('LIM app and server credentials remain out of UI snapshots', async (t) => {
  const { m } = suite(t)
  m.cfg.ollama.apiKey = 'fake-private'
  assert.equal(JSON.stringify(await m.view()).includes('fake-private'), false)
})
test('LIM permits local requests without issuing additional prompts for empty catalogs', async (t) => {
  const r = new Runtime('ollama', { profiles: {} })
  let loads = 0
  r.driver = { start: async () => (r.child = { pid: 1 }), catalog: async () => [], load: async () => loads++ }
  await r.activate('', true)
  assert.equal(r.ready, true)
  assert.equal(r.id, '')
  assert.equal(loads, 0)
})
test('LIM llmster stop cannot shut down a foreign daemon', async () => {
  const r = new Runtime('lmstudio', {})
  r.daemon = 112
  r.gui = false
  const commands = []
  r.cli = async (cmd) => {
    commands.push(cmd)
    return JSON.stringify({ status: 'running', pid: 441, isDaemon: true })
  }
  await assert.rejects(r.stop(), /PID/)
  assert.equal(commands.length, 1)
})
test('LIM checks every configured port when another engine has been launched externally', async (t) => {
  const { m } = suite(t)
  m.portInUse = async (p) => p === 1234
  m.runs.lmstudio.api = async () => ({ models: [] })
  await assert.rejects(m.checkExternal('ollama'), /external/)
})
test('LIM new providers have distinct local addresses and no key', async (t) => {
  const { m } = suite(t)
  const section = { ns: 'host', revision: 4, value: { providers: {} } }
  m.bridge = () => ({
    llm: {
      listConfigurableProviders: () => [
        { provider: 'colibri-local', settingsNs: 'host', settingsPath: ['providers', 'colibri-local'] },
      ],
    },
    settings: {
      describe: () => [section],
      mutate: (ns, [op]) => (section.value.providers[op.path[1]] = op.value),
    },
  })
  for (const r of Object.values(m.runs)) {
    r.models = [{ id: 'one', ...(r.key==='splash'?{splash:{ready:true}}:{}) }]
    await m.sync(r.key)
    assert.equal(section.value.providers[r.d.provider].baseURL, 'http://127.0.0.1:' + r.d.gateway + '/v1')
  }
  assert.equal(Object.keys(section.value.providers).length, 8)
})

test('light selector supplies only known ids and no profiles', async (t) => {
  const { m, e } = suite(t)
  e.models = [
    { id: 'one', path: '/private' },
    { id: 'bad', error: 'invalid' },
  ]
  m.scanned = true
  const rows = (await m.view(true)).rows
  assert.deepEqual(rows[0].modelIds, ['one'])
  assert.equal(rows[1].modelIds, undefined)
  assert.equal(rows[0].config, undefined)
  assert.equal(rows[0].models, undefined)
})
for (const key of ['ollama', 'lmstudio', 'llamacpp', 'omlx']) {
  test(
    key + ' shortens known tool descriptions without touching history, custom policy or required fields',
    (t) => {
      const { m, e } = suite(t)
      const r = m.runs[key]
      r.cfg.tools = { search: true, terminal: true }
      const b = {
        model: 'other',
        messages: [
          { role: 'system', content: 'policy' },
          { role: 'user', content: 'keep all' },
        ],
        tools: [
          {
            type: 'function',
            function: {
              name: 'grep',
              description: 'custom',
              parameters: {
                required: ['pattern'],
                properties: {
                  pattern: {
                    type: 'string',
                    description: 'Regular expression to search for (ripgrep syntax).',
                  },
                  include: { type: 'string', description: 'custom rule' },
                },
              },
            },
          },
          {
            type: 'function',
            function: {
              name: 'bash',
              description: 'Ask permission and respect sandbox.',
              parameters: {
                required: ['command'],
                properties: {
                  command: { type: 'string', description: 'The bash command to execute.' },
                  justification: { description: 'Do not remove' },
                },
              },
            },
          },
        ],
      }
      const expected = structuredClone(b)
      expected.tools[0].function.parameters.properties.pattern.description = 'Ripgrep regex.'
      expected.tools[1].function.parameters.properties.command.description = 'Bash command.'
      const stats = filter(r, b, {}, e)
      assert.ok(stats.savedChars > 0)
      assert.equal(stats.sent, 2)
      assert.deepEqual(b, expected)
      filter(r, b, {}, e)
      assert.deepEqual(b, expected)
    },
  )
}

for (const key of ['colibri', 'ollama', 'lmstudio', 'llamacpp', 'omlx']) {
  test(key + ' quick profiles persist independently and reject stale edits', async (t) => {
    const { m, e } = suite(t)
    const get = async () => (await m.view(true)).rows.find((r) => r.key === key).toolFlags
    const base = await get()
    const cmd = { action: 'quick', light: true, key, sessionId: 'test', profile: 'files', expected: base }
    await m.command(cmd)
    const files = await get()
    assert.deepEqual(
      Object.keys(files).filter((k) => files[k]),
      ['read', 'write', 'edit'],
    )
    await assert.rejects(m.command(cmd), /changed/)
    m.agentBusy = () => true
    await assert.rejects(m.command({ ...cmd, expected: files }), /turn/)
    m.agentBusy = () => false
    await m.command({ ...cmd, expected: files, profile: 'dev' })
    const dev = await get()
    assert.ok(dev.terminal && dev.search && !dev.computer && !dev.composio && !dev.codex)
    await assert.rejects(
      m.command({ ...cmd, expected: dev, profile: 'custom', tools: { terminal: true } }),
      /groups/,
    )
    await m.command({ ...cmd, expected: dev, profile: 'custom', tools: { ...base, read: true } })
    const reload = new Manager(new Engine({ file: e.file }))
    for (const row of (await reload.view(true)).rows)
      assert.deepEqual(row.toolFlags, { ...base, read: row.key === key })
    await m.command({ ...cmd, expected: await get(), profile: 'chat' })
    assert.deepEqual(await get(), base)
    assert.equal(m.active, null)
  })
}
test('quick profiles honour engine lock and never start a service', async (t) => {
  const { m } = suite(t)
  m.cfg.automatic = true
  m.activate = async () => {}
  await m.ensure('ollama-local', 'a', { id: 'locked' })
  await assert.rejects(
    m.command({ sessionId: 'locked', action: 'quick', key: 'colibri', profile: 'files' }),
    /new chat/,
  )
})
test('LM Studio selects thinking by advertised capabilities across arbitrary model IDs', async () => {
  const driver = drivers.lmstudio
  const cases = [
    [['off', 'on'], 'none', undefined],
    [['off', 'medium', 'high'], 'none', 'medium'],
    [['on'], undefined, undefined],
    [['low', 'medium', 'high'], undefined, 'medium'],
    [undefined, undefined, undefined],
    ['off', undefined, undefined],
  ]
  for (const [allowed_options, off, on] of cases) {
    const [m] = await driver.catalog({
      api: async () => ({
        models: [{ key: 'future-model', type: 'llm', capabilities: { reasoning: { allowed_options } } }],
      }),
    })
    assert.equal(m.canDisableThinking, off === 'none')
    for (const thinking of [false, true])
      assert.equal(
        driver.chat({ reason: m.reason, profile: { thinking } }, { model: m.id }).body.reasoning_effort,
        thinking ? on : off,
      )
  }
})
import { thinkingControl } from '../drivers/ollama.js'
test('Ollama boolean, named, mandatory and missing controls remain distinct', () => {
  const control = (values, enabled = false) => thinkingControl({ thinking: { values } }, enabled)
  assert.equal(control([false, true]).value, false)
  assert.equal(control([false, true], true).value, true)
  assert.equal(control(['off', 'medium']).value, 'off')
  assert.equal(control(['none', 'medium'], true).value, 'medium')
  assert.equal(control(['low', 'medium', 'high']).kind, 'fixed')
  assert.equal(control(['low', 'medium', 'high']).value, undefined)
  assert.equal(control([false]).kind, 'absent')
  assert.equal(control(undefined).kind, 'unknown')
  assert.equal(thinkingControl({ capabilities: ['thinking'] }, false).value, false)
})

for(const key of keys)test('5.0.1 · read-only chat summary · '+key,t=>{
  const {m,e}=suite(t)
  const r=m.runs[key]
  if(r)Object.assign(r,{id:'sample',ready:true,confirmed:'sample',context:4096,profile:{thinking:false,speculative:'mtp'},strataState:{mtp:'Active'}})
  else {e.metrics={context:4096};e.cfg.noThinking=true;e.mtp={mode:2}}
  assert.equal(m.chatInfo(key,'sample',true),undefined)
  assert.equal(m.chatInfo(key,'',false),undefined)
  const info=m.chatInfo(key,'sample',false)
  assert.equal(info.ctx,4096)
  assert.equal(info.thinking,'Off')
  assert.equal(info.mtp,({colibri:'Off',strata:'Active',unsloth:'Requested'})[key])
  if(r){
    assert.equal(m.chatInfo(key,'different',false),undefined)
    r.ready=false
    assert.equal(m.chatInfo(key,'sample',false),undefined)
  }
})
test('5.0.1 · only the active engine exposes summary fields in the chat snapshot',async t=>{
  const {m}=suite(t)
  m.active='strata'
  const r=m.runs.strata
  Object.assign(r,{id:'sample',ready:true,child:{pid:2},context:16384,profile:{thinking:true},strataState:{mtp:'Requested'},auth:{Authorization:'private'}})
  const row=async(light,sid)=>(await m.view(light,sid)).rows.filter(x=>x.chatInfo)
  assert.equal((await row(false)).length,0)
  assert.equal((await row(true)).length,0)
  const rows=await row(true,'session')
  assert.equal(rows.length,1)
  assert.deepEqual(rows[0].chatInfo,{ctx:16384,thinking:'On',mtp:'Requested'})
  assert(!JSON.stringify(rows[0]).includes('private'))
})
