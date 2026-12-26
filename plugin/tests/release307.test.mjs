import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, mkdir, readFile, rm, symlink, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { Engine } from '../engine.js'
import { metalVerdict, metalStatus, metalPath } from '../metal.js'
const sha = (text) => createHash('sha256').update(text).digest('hex')

test('307 only a successful GGUF check plus an explicit Metal verdict confirms compatibility', () => {
  const ok = 'GGUF CHECK OK: model.gguf | tokenizer ok'
  const yes = '[qwen36-metal] GGUF_CHECK: the Metal graph would run this model'
  assert.equal(metalVerdict(ok, yes), 'compatible')
  assert.equal(metalVerdict('', yes), 'unknown')
  assert.equal(metalVerdict(ok, 'Metal initialized'), 'unknown')
  assert.equal(metalVerdict(ok, 'the Metal graph is off: no Metal device'), 'device')
  assert.equal(metalVerdict(ok, 'the Metal graph is off: a dense model'), 'cpu')
})
test('307 removal is confirmed, restricted to verified private binaries and reversible to original preferences', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'colibri307-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const opts = { file: join(root, 'preferences.json'), c: root },
    e = new Engine(opts)
  const dir = join(root, 'Builds', 'Metal')
  await mkdir(dir, { recursive: true })
  await writeFile(join(root, 'qwen36'), 'original')
  await writeFile(join(root, 'test.gguf'), 'model')
  const active = join(dir, 'qwen36-' + sha('private'))
  await writeFile(active, 'private')
  await writeFile(join(dir, 'qwen36-' + sha('old')), 'old')
  await writeFile(join(dir, 'qwen36-' + sha('invalid')), 'tampered')
  await symlink(join(root, 'qwen36'), join(dir, 'qwen36-' + sha('original')))
  await writeFile(
    join(dir, 'active.json'),
    JSON.stringify({ sha: sha('private'), original: sha('original') }),
  )
  e.cfg.profiles = { a: { compute: 2, ram: 12, kvMode: 1 }, b: { compute: 1 }, c: { ctx: 2048 } }
  e.save(e.cfg, { selected: 'a', values: { compute: 2, ram: 12 } })
  assert.deepEqual(await metalStatus(e), { ready: true, bytes: 10, copies: 2 })
  assert.equal(await metalPath(e), active)
  await assert.rejects(e.dispatch('removeMetal', {}), /confirm/)
  e.child = {}
  await assert.rejects(e.dispatch('removeMetal', { confirm: true }), /Stop/)
  e.child = null
  assert.equal(e.cfg.profiles.a.compute, 2)
  await writeFile(join(root, 'qwen36'), 'upgrade')
  assert.equal((await metalStatus(e)).ready, false)
  await e.dispatch('removeMetal', { confirm: true })
  assert.equal(e.view().metalReady, false)
  assert.equal((await readdir(dir)).length, 2)
  assert.equal(await readFile(join(root, 'qwen36'), 'utf8'), 'upgrade')
  assert.equal(await readFile(join(root, 'test.gguf'), 'utf8'), 'model')
  const fresh = new Engine(opts)
  assert.deepEqual(fresh.cfg.profiles, { a: { ram: 12, kvMode: 1 }, b: { compute: 1 }, c: { ctx: 2048 } })
  assert.deepEqual(fresh.good.values, { ram: 12 })
  await assert.rejects(e.dispatch('buildMetal', {}), /Confirm/)
})
