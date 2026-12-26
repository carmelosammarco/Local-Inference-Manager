import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { Engine } from '../engine.js'
import { Manager } from '../manager.js'
import { bind } from '../mode.js'
import { gateways } from '../drivers/providers.js'

const preset = 'colibri-mode'
function fixture(t, canonical = 'ollama-local', provider = canonical) {
  const dir = mkdtempSync(join(tmpdir(), 'lim412-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const e = new Engine({ file: join(dir, 'engine.json') })
  const model = 'future/unknown-' + gateways[canonical] + ':v9'
  const providers = {
    [provider]: { baseURL: 'http://127.0.0.1:' + gateways[canonical] + '/v1', models: [{ id: model }] },
  }
  const bridge = {
    llm: {
      listConfigurableProviders: () =>
        Object.keys(providers).map((provider) => ({
          provider,
          settingsNs: 'pi',
          settingsPath: ['providers', provider],
        })),
    },
    settings: { describe: () => [{ ns: 'pi', value: { providers } }] },
  }
  const m = new Manager(e, () => bridge)
  const k = (m.active = m.key(canonical))
  const r = m.runs[k]
  const models = [{ id: 'other' }, { id: model, path: '/test' }]
  if (r) Object.assign(r, { daemon: 123, ready: true, gateway: { listening: true }, id: model, models })
  else Object.assign(e, { server: { listening: true }, held: false, child: {}, id: model, models })
  const handlers = {},
    writes = []
  const s = {
    stored: preset,
    composed: preset,
    route: { provider: 'cloud', model: 'auto', reasoning: 'high' },
  }
  const session = { id: 'new', header: {}, requestHeader: () => s.header }
  const agent = {
    session,
    model: {
      current: () => s.route,
      select: (data) => {
        writes.push(data)
        s.route = data
        handlers['session/event'](session, { type: 'model/selection', data })
      },
    },
    ctx: { tools: { getAll: () => [], restrict: () => () => {} } },
  }
  bind(
    {
      agentPresets: { presetForSession: () => s.stored, composedPreset: () => s.composed },
      on: (name, fn) => (handlers[name] = fn),
      effect: (fn) => t.after(fn()),
    },
    e,
  )
  const run = () => handlers['agent/status']({ agent, status: (agent.status = 'running') })
  const step = () => handlers['agent/pre-step']({ agent, modelSelection: s.route }, () => true)
  return { m, e, r, s, session, agent, providers, run, step, writes, target: { provider, model } }
}

for (const canonical of Object.keys(gateways)) {
  for (const automatic of [false, true]) {
    test(canonical + ' synchronizes before snapshot, automatic=' + automatic, async (t) => {
      const { m, run, step, target, writes, s } = fixture(t, canonical, automatic ? 'custom' : canonical)
      m.cfg.automatic = automatic
      assert.deepEqual((await m.view(true, 'new')).firstModel, target)
      assert.equal(writes.length, 0)
      run()
      assert.deepEqual(s.route, target)
      assert.equal(await step(), true)
      assert.equal(m.firstModel('new'), undefined)
      run()
      assert.deepEqual(writes, [target])
    })
  }
}
test('idle Colibri router only uses an exact saved path', (t) => {
  const { e, m, target } = fixture(t, 'colibri-local')
  e.child = null
  e.cfg.selected = '/missing'
  assert.equal(m.firstModel('new'), undefined)
  e.cfg.selected = '/test'
  assert.deepEqual(m.firstModel('new'), target)
})
test('no prior selection required', (t) => {
  const { run, s, target } = fixture(t)
  s.route = undefined
  run()
  assert.deepEqual(s.route, target)
})
for (const [label, change] of Object.entries({
  standard: ({ s }) => (s.stored = s.composed = 'standard'),
  mismatch: ({ s }) => (s.composed = 'other'),
  history: ({ s }) => (s.header = { config: s.route }),
  seeded: ({ session }) => (session.header.isSeeded = true),
  child: ({ session }) => (session.header.origin = 'subagent'),
  explicit: ({ s }) => (s.route = { provider: 'ollama-local', model: 'other' }),
  different: ({ s }) => (s.route = { provider: 'omlx-local', model: 'other' }),
  unavailable: ({ agent }) => delete agent.model.select,
  busy: ({ m }) => (m.busy = true),
  stopped: ({ m }) => (m.active = null),
  loading: ({ r }) => (r.ready = false),
  stale: ({ r }) => (r.id = 'gone'),
  ambiguous: ({ providers }) => (providers.second = providers['ollama-local']),
})) {
  test('no automatic write for ' + label, (t) => {
    const f = fixture(t)
    change(f)
    f.run()
    assert.deepEqual(f.writes, [])
  })
}
test('revalidate preview at send and block cloud fallback', async (t) => {
  const { m, providers, run, step, target, writes } = fixture(t)
  assert.deepEqual(m.firstModel('new'), target)
  providers[target.provider].models = []
  run()
  assert.deepEqual(writes, [])
  await assert.rejects(step(), /Sync/)
})

for (const provider of Object.keys(gateways)) {
  test('4.1.1 explicit transfer on established chat only · '+provider, async t => {
    const {m,session,s,run,step,writes,target}=fixture(t,provider)
    s.header={config:{provider:'other',model:'old'}}
    m.activate=async()=>{}
    m.route=()=>undefined
    const pick=await m.command({key:m.active,id:target.model,action:'switchLocal',sessionId:session.id,expectedActive:m.active,expectedOwner:null})
    assert.deepEqual(pick.choice,target)
    assert.equal(m.choice('other'),undefined)
    run()
    assert.deepEqual(writes,[target])
    assert.equal(await step(),true)
    run()
    assert.deepEqual(writes,[target])
    assert.throws(()=>m.guardChoice(session.id,{provider,model:'other'}))
  })
}
test('4.1.1 no model never reactivates previous engine even after restart',async t=>{
  const {m,e,s,session,run,step,writes}=fixture(t,'lmstudio-local')
  s.route={provider:'ollama-local',model:'previous'}
  s.header={config:s.route}
  m.cfg.automatic=true
  m.activate=async()=>{m.runs.lmstudio.models=[];m.runs.lmstudio.id=''}
  await m.command({key:'lmstudio',id:'',action:'switchLocal',sessionId:session.id,expectedActive:m.active,expectedOwner:null})
  m.activate=()=>assert.fail('wrong engine')
  run()
  await assert.rejects(step(),/No chat model/)
  assert.deepEqual(writes,[])
  const restored=new Manager(new Engine({file:e.file}))
  assert.throws(()=>restored.guardChoice(session.id,s.route),/Choose a model/)
})
test('4.1.1 stored choice ignored in Standard and any other preset',async t=>{
 const {m,s,session,target,run,writes}=fixture(t)
 m.activate=async()=>{}
 await m.command({key:m.active,id:target.model,action:'switchLocal',sessionId:session.id,expectedActive:m.active,expectedOwner:null})
 for(const name of ['standard','ptc','custom','unrelated']){
   s.stored=s.composed=name
   run()
 }
 assert.deepEqual(writes,[])
})
