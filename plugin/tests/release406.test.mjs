import test from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs'
import { Manager, medianReport } from '../manager.js'
import { Engine } from '../engine.js'
import { gateways, localRoutes, provision } from '../drivers/providers.js'
import { waitForExit } from '../drivers/lmstudio.js'
import { selectionTracker, compactSelections } from '../compact.js'
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'lim406-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const e = new Engine({ file: join(dir, 'engine.json') })
  const providers = {},
    records = new Map()
  const bridge = {
    llm: {
      listConfigurableProviders: () =>
        Object.keys(providers).map((provider) => ({
          provider,
          settingsNs: 'pi',
          settingsPath: ['providers', provider],
        })),
    },
    settings: {
      describe: () => [{ ns: 'pi', value: { providers }, revision: 1 }],
      mutate: (_, ops) => {
        for (const op of ops) {
          const [, id, , idx] = op.path
          if (idx == null) providers[id] = op.value
          else providers[id].models[idx] = op.value
        }
      },
    },
    get: (n) =>
      n === 'credentials'
        ? {
            readRecord: async (id) => records.get(id),
            modifyRecord: async (id, cb) => records.set(id, await cb(records.get(id))),
          }
        : null,
  }
  const m = new Manager(e, () => bridge)
  return { dir, e, m, records, providers, bridge }
}
for (const [id, port] of Object.entries(gateways))
  test(id + ' resolves loopback alias, syncs once and never replaces an existing record', async (t) => {
    const { e, m, records, providers, bridge } = fixture(t)
    providers.custom = { baseURL: 'http://localhost:' + port + '/v1/', models: [] }
    const k = m.key(id)
    const src = m.runs[k] || e
    src.models = [{ id: 'm', path: 'x', ...(k==='splash'?{splash:{ready:true}}:{}) }]
    await m.sync(k)
    await m.sync(k)
    assert.equal(m.key('custom'), k)
    assert.equal((await m.view(true)).rows.find((x) => x.key === k).provider, 'custom')
    assert.equal(providers.custom.models.length, 1)
    assert.equal(Object.keys(providers).length, 1)
    assert.equal(records.get('llm-pi-ai/custom').key, 'local-only')
    records.set('llm-pi-ai/custom', { kind: 'grant' })
    await provision(bridge, id)
    assert.deepEqual(records.get('llm-pi-ai/custom'), { kind: 'grant' })
    providers.other = { ...providers.custom }
    await assert.rejects(m.sync(k), /Multiple providers/)
    providers[id] = { ...providers.other }
    assert.equal(localRoutes(bridge).routes.get(id).provider, id)
  })
test('unrelated addresses and mismatched protocols cannot receive a placeholder', async (t) => {
  const { providers, bridge, records } = fixture(t)
  for (const url of [
    'http://127.0.0.1:1234/v1',
    'http://127.0.0.1:8011/v1/?x',
    'http://localhost.example:8011/v1',
    'https://outside.test/v1',
  ]) {
    providers.fake = { baseURL: url }
    await assert.rejects(provision(bridge, 'lmstudio-local'))
  }
  providers.fake = { baseURL: 'http://localhost:8011/v1', api: 'anthropic-messages' }
  await assert.rejects(provision(bridge, 'lmstudio-local'))
  assert.equal(records.size, 0)
})
test('new provider uses separate credential service without embedding any secret', async (t) => {
  const { m, providers, records } = fixture(t)
  providers['colibri-local'] = { baseURL: 'http://127.0.0.1:8000/v1' }
  m.runs.ollama.models = [{ id: 'm' }]
  await m.sync('ollama')
  assert.equal(records.get('llm-pi-ai/ollama-local').key, 'local-only')
  assert.ok(!JSON.stringify(providers).includes('local-only'))
})
test('saved Colibri libraries survive restart, empty folders allowed, failures preserve prior settings', async (t) => {
  const { dir, e, m } = fixture(t)
  const root = join(dir, 'LLMs')
  mkdirSync(root)
  m.original = { c: dir, python: process.execPath }
  for (const file of ['coli', 'family_registry.py']) writeFileSync(join(dir, file), '')
  e.scan = async (path) => {
    assert.equal(path, root)
    return []
  }
  const profiles = structuredClone(e.cfg.profiles)
  const config = { root, exe: '', python: '', label: 'stable' }
  const v = await m.command({ key: 'colibri', action: 'install', config })
  assert.equal(v.rows.find((x) => x.key === 'colibri').config.root, root)
  assert.equal(m.cfg.installs.colibri.find((v) => v.label === 'stable').root, root)
  assert.equal(new Engine({ file: e.file }).cfg.root, root)
  await assert.rejects(m.installColibri({ ...config, root: join(root, 'bad') }))
  e.scan = async () => {
    throw Error('scanner')
  }
  await assert.rejects(m.installColibri({ ...config, root: dir }), /scanner/)
  assert.equal(e.cfg.root, root)
  assert.deepEqual(e.cfg.profiles, profiles)
})
test('LM shutdown waits for process exit and stops on timeout', async () => {
  let alive = 4
  await waitForExit(
    11,
    () => --alive > 0,
    async () => {},
  )
  assert.equal(alive, 0)
  await assert.rejects(
    waitForExit(
      11,
      () => true,
      async () => {},
    ),
    /closing/,
  )
})
test('three-sample median excludes incomplete measures and tracks individual runs', () => {
  const x = medianReport(
    [60, 20, 30].map((ms) => ({
      ms,
      rate: ms,
      first: ms === 60 ? undefined : ms,
      usage: { completion_tokens: 12 },
    })),
  )
  assert.equal(x.ms, 30)
  assert.equal(x.first, undefined)
  assert.equal(x.trials.length, 3)
  assert.throws(() => medianReport([]))
})
test('failed comparison cannot retain earlier results', async (t) => {
  const { m } = fixture(t)
  m.benchmarks = { old: [{}] }
  await assert.rejects(m.command({ action: 'compare', key: 'colibri', picks: [] }))
  assert.deepEqual(m.benchmarks, {})
})
test('repeated switches require one authenticated notice per occurrence', () => {
  const secret = 'test',
    session = {},
    tracker = selectionTracker(secret)
  const q = { role: 'user', content: 'Question' },
    n = {
      role: 'user',
      content:
        '[model changed: assistant turns above this point were generated by A; the session continues with B]',
    }
  for (let i = 1; i <= 2; i++) {
    tracker.accept(session, { ...q, source: { kind: 'user' } })
    tracker.accept(session, { ...n, source: { kind: 'model-selection', form: 'notice', summary: 'A → B' } })
    const job = {
      marked: true,
      path: '/v1/chat/completions',
      selectionProof: tracker.header(session),
      body: { messages: [q, n, q, n] },
    }
    compactSelections(job, secret)
    assert.deepEqual(job.body.messages, i === 1 ? [q, n, q, n] : [q, q])
  }
})
import { hasWeights } from '../drivers/llamacpp.js'
import { layout, engineLayout } from '../drivers/layout.js'
test('GGUF header rejects renamed vocabularies and truncated files', async (t) => {
  const { dir } = fixture(t),
    path = join(dir, 'renamed.gguf')
  const b = Buffer.alloc(24)
  b.write('GGUF')
  b.writeUInt32LE(3, 4)
  writeFileSync(path, b)
  assert.equal(await hasWeights(path), false)
  b.writeBigUInt64LE(38n, 8)
  writeFileSync(path, b)
  assert.equal(await hasWeights(path), true)
  writeFileSync(path, b.subarray(0, 8))
  assert.equal(await hasWeights(path), false)
})
test('new library name maps moved Colibri profiles while preserving unrelated paths', (t) => {
  const { dir } = fixture(t)
  const old = join(dir, 'colibri-models')
  const root = join(dir, 'Local-Inference', 'colibri', 'LLMs')
  mkdirSync(join(root, 'model'), { recursive: true })
  const e = {
    cfg: {
      root: old,
      selected: join(old, 'model'),
      profiles: { [join(old, 'model')]: { ctx: 32768 }, other: {} },
    },
  }
  engineLayout(e, layout(dir))
  assert.equal(e.cfg.selected, join(root, 'model'))
  assert.equal(e.cfg.profiles[e.cfg.selected].ctx, 32768)
  assert.ok(e.cfg.profiles.other)
})
for (const k of ['colibri', 'omlx', 'llamacpp'])
  test(k + ' version switch, rollback, profile retention and explicit folder creation', async (t) => {
    const { m, dir, e } = fixture(t)
    const root = join(dir, 'LLMs')
    const request = { action: 'modelsFolder', key: k, exe: dir }
    assert.equal((await m.command(request)).missing, root)
    assert.equal((await m.command({ ...request, create: root })).path, root)
    const x = { exe: dir, label: 'Stable', root, port: 8281 }
    m.checkVersion = async () => [{ id: 'test', path: join(root, 'model') }]
    await m.saveVersion(k, x)
    await m.useVersion(k, x)
    const cfg = k === 'colibri' ? e.cfg : m.cfg[k]
    cfg.profiles.test = { ctx: 4321 }
    const beta = { ...x, label: 'Beta', exe: join(dir, 'other') }
    await m.saveVersion(k, beta)
    assert.equal(m.cfg[k].exe, dir)
    await m.useVersion(k, beta)
    assert.equal(m.cfg[k].exe, beta.exe)
    await m.useVersion(k, x)
    assert.equal(m.cfg[k].exe, dir)
    assert.equal((k === 'colibri' ? e.cfg : m.cfg[k]).profiles.test.ctx, 4321)
    m.checkVersion = async () => {
      throw Error('invalid')
    }
    await assert.rejects(m.useVersion(k, beta), /invalid/)
    assert.equal(m.cfg[k].exe, dir)
  })
test('desktop engines never expose build/install versions or local model folder creation', async (t) => {
  const { m, dir } = fixture(t)
  for (const key of ['ollama', 'lmstudio']) {
    for (const action of ['modelsFolder', 'saveVersion', 'buildVersion'])
      await assert.rejects(
        m.command({ key, action, config: { exe: dir, label: 'X', root: dir }, confirm: true }),
      )
  }
})
test('source discovery can move independently of pinned model libraries', async (t) => {
  const { dir, m, e } = fixture(t)
  const old = e.cfg.root
  mkdirSync(join(dir, 'llama.cpp', 'LLMs'), { recursive: true })
  m.cfg.llamacpp.root = dir
  await m.command({ action: 'library', key: 'colibri', root: dir })
  const reload = new Manager(e)
  assert.equal(reload.cfg.library, dir)
  assert.equal(reload.cfg.llamacpp.root, dir)
  assert.equal(e.cfg.root, old)
  assert.deepEqual(await reload.command({ action: 'modelsFolder', key: 'llamacpp' }), {
    path: join(dir, 'llama.cpp', 'LLMs'),
  })
  await assert.rejects(reload.command({ action: 'library', key: 'colibri', root: 'bad' }))
  await reload.command({ action: 'library', key: 'colibri', root: '' })
  assert.equal(new Manager(e).cfg.library, '')
})
