import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, realpathSync, mkdirSync, rmSync, writeFileSync, chmodSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildDestination } from '../drivers/source.js'
import { metalFolder } from '../metal.js'
import { findExe } from '../runtime.js'
function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), '407-')))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  for (const dir of ['src/LLMs', 'src/c', 'outside', 'src/Builds/v/env/bin'])
    mkdirSync(join(root, dir), { recursive: true })
  return root
}
test('Builds is isolated from model library and source files', async (t) => {
  const root = fixture(t),
    src = join(root, 'src'),
    models = join(src, 'LLMs')
  assert.equal(await buildDestination(src, '', models), join(src, 'Builds'))
  assert.equal(await buildDestination(src, join(root, 'outside'), models), join(root, 'outside'))
  for (const d of [src, models, join(src, 'c')]) await assert.rejects(buildDestination(src, d, models))
})
test('Colibri chooses project Metal, manual override and ignores obsolete folders', (t) => {
  const root = fixture(t),
    e = { file: join(root, 'settings'), c: join(root, 'src/c') }
  const target = join(root, 'src/Builds/Metal')
  assert.equal(metalFolder(e), target)
  const old = join(root, 'colibri-engine-builds')
  mkdirSync(old)
  writeFileSync(join(old, 'active.json'), '{}')
  assert.equal(metalFolder(e), target)
  mkdirSync(target)
  assert.equal(metalFolder(e), target)
  e.metalDir = join(root, 'outside')
  assert.equal(metalFolder(e), e.metalDir)
})
test('oMLX can be selected by its private build folder', (t) => {
  const dir = join(fixture(t), 'src/Builds/v'),
    exe = join(dir, 'env/bin/omlx')
  writeFileSync(exe, '')
  chmodSync(exe, 0o700)
  assert.equal(findExe({ exe: 'omlx' }, dir), exe)
})
import { symlinkSync } from 'node:fs'
import { catalog } from '../drivers/omlx.js'
test('oMLX resolves local model folder links and ignores broken links', async (t) => {
  const d = fixture(t),
    root = join(d, 'src/LLMs'),
    file = join(d, 'outside')
  for (const n of ['config.json', 'model.safetensors']) writeFileSync(join(file, n), '')
  symlinkSync(file, join(root, 'shared'))
  symlinkSync(join(d, 'missing'), join(root, 'broken'))
  assert.deepEqual(await catalog({ cfg: { root } }), [{ id: 'shared', label: 'shared', file }])
})
