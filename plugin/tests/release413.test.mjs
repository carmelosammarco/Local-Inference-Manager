import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { Engine } from '../engine.js'
import { Manager } from '../manager.js'
import { drivers } from '../runtime.js'
import { gateways } from '../drivers/providers.js'

const id = 'future-9'
const model = { id, path: '/models/future' }
function fixture(t, provider) {
  const dir = mkdtempSync(join(tmpdir(), 'lim413-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const e = new Engine({ file: join(dir, 'test.json') })
  const m = new Manager(e)
  const k = m.key(provider)
  const r = m.runs[k]
  m.bridge = () => ({
    llm: {
      listConfigurableProviders: () => [
        { provider, settingsPath: ['providers', provider], settingsNs: 'pi' },
      ],
    },
    settings: {
      describe: () => [
        {
          ns: 'pi',
          value: {
            providers: {
              [provider]: { baseURL: 'http://127.0.0.1:' + gateways[provider] + '/v1', models: [{ id }] },
            },
          },
        },
      ],
    },
  })
  const loads = []
  m.portInUse = async () => false
  m.installed = () => ({})
  m.open = async () => ({
    listening: true,
    close(done) {
      done()
    },
    closeAllConnections() {},
  })
  if (r) {
    r.models = [model]
    r.stop = async () => {
      r.pendingModel = null
      r.daemon = null
      r.id = ''
      r.ready = false
    }
    r.preflight = async () => id
    r.driver = {
      start: async () => {
        r.daemon = 123
        r.instance = id
        r.confirmed = null
      },
      stop: async () => {
        r.daemon = null
      },
      load: async () => {
        loads.push(id)
        r.confirmed = id
      },
      catalog: async () => [model],
    }
  } else {
    e.models = [model]
    e.cfg.auto = false
    e.scan = async () => e.models
    e.external = async () => {
      e.server = await m.open()
    }
    e.dispatch = async (op) => {
      if (op === 'stop') e.child = null
      if (op === 'load') {
        loads.push(id)
        e.child = {}
        e.id = id
        e.pendingModel = null
      }
    }
  }
  return { e, m, k, r, loads }
}
for (const provider of Object.keys(gateways))
  for (const automatic of [false, true])
    for (const deferred of [false, true]) {
      test(provider + ' automatic=' + automatic + ' deferred=' + deferred, async (t) => {
        const { e, m, k, r, loads } = fixture(t, provider)
        assert.equal((await m.view()).deferred, false)
        await m.command({ key: 'colibri', action: 'automatic', value: automatic })
        await m.command({ key: 'colibri', action: 'deferred', value: deferred })
        const saved = new Manager(new Engine({ file: e.file }))
        assert.equal(saved.cfg.deferred, deferred)
        assert.equal(saved.cfg.automatic, automatic)
        const row = async () => (await m.view(true, 'other')).rows.find((x) => x.key === k)
        const session = { id: 'chat' }
        if(k==='exo'){
          await assert.rejects(m.ensure(provider,id,session),/Start/)
          r.preflight=async requested=>requested
          r.activate=async selected=>{
            r.daemon=1;r.ready=true
            if(selected&&deferred&&!r.pendingModel){r.pendingModel=selected;return}
            if(selected){r.pendingModel=null;r.id=selected;loads.push(selected)}
          }
          await m.command({key:k,action:'join'})
        }
        if (!automatic||k==='exo') {
          await m.command({
            key: k,
            action: 'switchLocal',
            id,
            sessionId: 'chat',
            expectedOwner: null,
            expectedActive: k==='exo'?k:null,
          })
          assert.deepEqual(m.destination(session), { provider, model: id })
        }
        await m.ensure(provider, id, session)
        assert.equal((await row()).live, true)
        assert.equal((await row()).lazy, deferred)
        assert.deepEqual(m.firstModel('other'), { provider, model: id })
        assert.equal(loads.length, deferred ? 0 : 1)
        if (deferred) {
          if (k === 'llamacpp') assert.equal(r.alive, false)
          if (!r) await e.dispatch('load')
          else if (k === 'omlx') r.confirmed = id
          else await r.activate(id)
        }
        assert.equal((await row()).lazy, false)
        await m.release()
        assert.equal((await row()).live, false)
        assert.equal(m.firstModel('other'), undefined)
      })
    }
test('native oMLX load checks exact server ID without inference', async () => {
  const calls = []
  const instance = 'future + 8#'
  const r = {
    requested: id,
    instance,
    api: async (path, body) => {
      calls.push([path, body])
      return body ? { status: 'ok', model_id: instance } : { models: [{ id: instance, loaded: true }] }
    },
  }
  await drivers.omlx.load(r, id)
  assert.equal(r.confirmed, id)
  assert.deepEqual(calls, [
    ['/v1/models/future%20%2B%208%23/load', {}],
    ['/v1/models/status', null],
  ])
})
for (const failure of ['wrong', 'loading', 'unloaded', '507', '404']) {
  test('oMLX refuses false ready ' + failure, async () => {
    const r = {
      requested: id,
      instance: id,
      api: async (path, body) => {
        if (/^\d/.test(failure)) throw Error('HTTP ' + failure)
        return body
          ? { status: 'ok', model_id: failure === 'wrong' ? 'other' : id }
          : { models: [{ id, loaded: failure !== 'unloaded', is_loading: failure === 'loading' }] }
      },
    }
    await assert.rejects(drivers.omlx.load(r, id), failure === '507' ? /Insufficient memory/ : /deferred loading/)
    assert.equal(r.confirmed, undefined)
  })
}
test('Colibri ignores legacy preselection settings in managed mode', async (t) => {
  const { e, m } = fixture(t, 'colibri-local')
  e.held = false
  e.server = { listening: true }
  e.cfg.multi = true
  let starts = 0
  e.start = async () => starts++
  for (const deferred of [true, false]) {
    m.cfg.deferred = deferred
    e.cfg.preselect = deferred
    await e.preselect({ id, valid: () => true, cold: true })
    assert.equal(starts, deferred ? 0 : 1)
  }
})
