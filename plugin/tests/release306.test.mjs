import test from 'node:test'
import assert from 'node:assert/strict'
import { Engine } from '../engine.js'
import { syncImported } from '../performance.js'
import { catalog } from '../router.js'
test('GGUF import validates the link, cleans staging and preserves existing files', async () => {
  const fs = await import('node:fs/promises')
  const { tmpdir } = await import('node:os')
  const root = await fs.mkdtemp(tmpdir() + '/gguf-')
  try {
    const e = new Engine({ c: root, file: root + '/cfg', python: process.execPath })
    e.cfg.root = root
    const folder = root + '/raw',
      ggufFile = folder + '/single.gguf'
    await fs.mkdir(folder)
    await fs.writeFile(ggufFile, 'GGUF')
    const raw = { path: folder, ggufFile, error: 'pending' }
    const canonical = await fs.realpath(ggufFile)
    let invalid = false
    e.scan = async () =>
      await fs.stat(folder + '/config.json').then(
        () => [
          invalid
            ? { path: folder, error: 'Invalid model' }
            : { path: folder, id: 'test', ggufSource: canonical },
        ],
        () => [raw],
      )
    e.python = '/usr/bin/python3'
    const stub =
      "import json,sys,os\np=sys.argv[-1]\nos.mkdir(p)\nopen(p+'/config.json','w').write('{}')\njson.dump(dict(mode='link',parts=1,gguf=os.path.realpath(sys.argv[2]),size=4),open(p+'/gguf.json','w'))"
    await fs.writeFile(root + '/coli', stub.replace('size=4', 'size=3'))
    await assert.rejects(e.action('importGGUF', { folder, ggufFile }), /not verified/)
    assert.deepEqual((await fs.readdir(root)).sort(), ['coli', 'raw'])
    for (const key of ['mtp', 'mmproj', 'dspark']) {
      const outside = await fs.realpath(root + '/coli')
      await fs.writeFile(
        root + '/coli',
        stub.replace('size=4', 'size=4,' + key + '=' + JSON.stringify(outside)),
      )
      await assert.rejects(e.action('importGGUF', { folder, ggufFile }), /external/)
      assert.deepEqual(await fs.readdir(folder), ['single.gguf'])
    }
    await fs.writeFile(root + '/coli', stub)
    await fs.writeFile(folder + '/gguf.json', 'original')
    await assert.rejects(e.action('importGGUF', { folder, ggufFile }), /already exists/)
    assert.equal(await fs.readFile(folder + '/gguf.json', 'utf8'), 'original')
    await fs.unlink(folder + '/gguf.json')
    invalid = true
    await assert.rejects(e.action('importGGUF', { folder, ggufFile }), /Invalid model/)
    assert.deepEqual(await fs.readdir(folder), ['single.gguf'])
    invalid = false
    await e.action('importGGUF', { folder, ggufFile })
    assert.deepEqual((await fs.readdir(folder)).sort(), ['config.json', 'gguf.json', 'single.gguf'])
    assert.deepEqual((await fs.readdir(root)).sort(), ['coli', 'raw'])
    await assert.rejects(e.action('importGGUF', { folder, ggufFile }), /changed/)
    assert.equal(await fs.readFile(ggufFile, 'utf8'), 'GGUF')
  } finally {
    await fs.rm(root, { recursive: true, force: true })
  }
})
test('a 3.0.5 alias survives migration and stays distinct from a sibling Qwen', () => {
  const base = { path: '/models/base', id: 'qwen3.6-colibri' }
  const old = { path: '/models/coder.colibri', id: base.id, ggufSource: '/models/coder/a.gguf' }
  const first = catalog([base, old])
  const fresh = { ...old, path: '/models/coder' }
  const migrated = catalog([fresh, base], first.aliases)
  assert.equal(migrated.models[0].id, first.models[1].id)
  assert.notEqual(migrated.models[0].id, base.id)
  assert.equal(migrated.models[1].id, base.id)
  assert.equal(catalog([fresh, base], migrated.aliases).models[0].id, migrated.models[0].id)
})
test('explicit import adds only that ID once and handles sync failures separately', async () => {
  const model = { label: 'Coder', id: 'code', path: '/code' }
  const engine = {
    models: [model, { id: 'other', path: '/other' }],
    server: true,
    cfg: { multi: true, profiles: {}, sync: false },
  }
  const models = []
  const bridge = {
    settings: {
      describe: () => [{ ns: 'test', revision: 1, value: { baseURL: 'http://127.0.0.1:8000/v1', models } }],
      mutate: async (ns, ops) => models.push(...ops.map((o) => o.value)),
    },
    llm: {
      listConfigurableProviders: () => [{ provider: 'colibri-local', settingsPath: [], settingsNs: 'test' }],
    },
  }
  assert.match(await syncImported(null, engine, model), /pending/)
  engine.cfg.multi = false
  assert.match(await syncImported(bridge, engine, model), /manual mode/)
  engine.cfg.multi = true
  for (let i = 0; i < 2; i++) assert.match(await syncImported(bridge, engine, model), /Available/)
  assert.deepEqual(
    models.map((m) => m.id),
    ['code'],
  )
  models.pop()
  bridge.settings.mutate = async () => {
    throw Error('revision')
  }
  assert.match(await syncImported(bridge, engine, model), /pending/)
})
