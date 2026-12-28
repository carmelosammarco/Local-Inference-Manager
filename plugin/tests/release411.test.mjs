import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { Engine } from '../engine.js'
import { Manager } from '../manager.js'
import { supported, metalEnv } from '../metal.js'
import { expertEnv, override, expertMax } from '../experts.js'

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'lim411-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'cfg.json'),
    python = join(dir, 'scanner'),
    metalDir = join(dir, 'build')
  const rows = [
    { id: 'moe', arch: 'qwen36', mtp: { kind: 'container' }, metalBuild: false },
    { id: 'native', arch: 'qwen36', metalBuild: true },
    { id: 'dense', arch: 'qwen36', dense: true, mtp: { kind: 'embedded' } },
    { id: 'other', arch: 'deepseek_v4' },
    { id: 'broken', arch: 'qwen36', error: 'invalid' },
  ].map((row) => ({ ...row, path: join(dir, row.id) }))
  writeFileSync(python, "#!/bin/sh\ncat <<'EOF'\n" + JSON.stringify(rows) + '\nEOF\n', { mode: 0o700 })
  for (const f of ['coli', 'family_registry.py', 'qwen36']) writeFileSync(join(dir, f), 'original')
  mkdirSync(metalDir)
  const hash = (v) => createHash('sha256').update(v).digest('hex')
  const sha = hash('private')
  writeFileSync(join(metalDir, 'qwen36-' + sha), 'private')
  writeFileSync(join(metalDir, 'active.json'), JSON.stringify({ sha, original: hash('original') }))
  const e = new Engine({ file, c: dir, python }),
    m = new Manager(e)
  const cfg = { exe: dir, python, metalDir, root: dir, label: 'local' }
  m.paths(cfg)
  e.cfg.root = dir
  return { dir, file, e, m, cfg }
}
test('411 lightweight and full scans agree, manager refreshes private Metal without writing aliases', async (t) => {
  const { e, m, file } = fixture(t)
  const can = supported({ arch: 'qwen36' })
  const assertCatalog = (rows) => {
    assert.deepEqual(
      rows.map((x) => x.canSelectMetal),
      [can, can, false, false, false],
    )
    assert.equal(rows[0].mtp.kind, 'container')
    assert.equal(rows[1].metalBuild, true)
    assert.equal(rows[2].mtp.kind, 'embedded')
  }
  assertCatalog(await e.scan(e.cfg.root, false))
  await m.scan('colibri')
  assertCatalog(e.models)
  assert.equal(e.metalReady, true)
  assert.equal(existsSync(file), false)
  assertCatalog(await e.scan())
  await m.scan('colibri')
  assertCatalog(e.models)
  assert.equal(e.metalReady, true)
})
test('411 switching verified installation updates Metal status and failed changes restore it', async (t) => {
  const { e, m, cfg, dir } = fixture(t)
  const checked = await m.checkVersion('colibri', cfg)
  await m.installColibri(cfg, checked)
  assert.equal(e.metalReady, true)
  assert.equal(e.models[0].canSelectMetal, supported(e.models[0]))
  const alternate = join(dir, 'alternate')
  mkdirSync(alternate)
  const scan = e.scan
  e.scan = async () => {
    throw Error('test failure')
  }
  await assert.rejects(m.installColibri({ ...cfg, metalDir: alternate }), /test failure/)
  assert.equal(e.metalReady, true)
  assert.equal(e.metalDir, cfg.metalDir)
  e.scan = scan
  await m.installColibri({ ...cfg, metalDir: alternate }, checked)
  assert.equal(e.metalReady, false)
  assert.equal(e.metal.copies, 0)
  assert.equal(e.models[1].metalBuild, true)
})
test('411 CPU round trip retains Metal cache and independent model settings', async (t) => {
  const { e, m } = fixture(t)
  await m.scan('colibri')
  const model = e.models[0]
  if (!model.canSelectMetal || process.env.COLI_METAL === '0') return t.skip('Requires Apple Silicon Metal')
  e.cfg.selected = model.path
  const cache = Math.min(4, Math.floor(expertMax / 1024))
  const settings = cache >= 2 ? { metalCache: cache } : { metalCache: 1, metalMiB: 512 }
  const bytes = (settings.metalMiB ?? cache * 1024) * 2 ** 20
  const other = e.models[2].path
  e.cfg.profiles[other] = { ctx: 8192, compute: 1, mtpMode: 1, mtpDepth: 3 }
  for (const compute of [2, 1, 0, 2]) {
    const values = {
      ram: 16,
      ctx: 32768,
      compute,
      ...settings,
      mtpMode: 1,
      kvMode: 1,
      kvTrace: 0,
      'kv-slots': 1,
    }
    await e.dispatch('save', { ...e.cfg, profilePath: model.path, values })
    const saved = new Engine({ file: e.file }).cfg.profiles
    assert.deepEqual(saved[model.path], values)
    assert.equal(saved[other].mtpDepth, 3)
    const env = await metalEnv(e, model, values)
    const experts = expertEnv(model, values, env)
    assert.equal(
      experts.QWEN_EXPERT_CACHE_BYTES,
      compute === 2 && !override() ? String(bytes) : undefined,
    )
  }
})
