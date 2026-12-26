import test from 'node:test'
import assert from 'node:assert/strict'
import {
  mkdtempSync,
  rmSync,
  mkdirSync,
  writeFileSync,
  statSync,
  readFileSync,
  symlinkSync,
  chmodSync,
} from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { Manager } from '../manager.js'
import { Engine } from '../engine.js'
import { Runtime, fields } from '../runtime.js'
import * as studio from '../drivers/unsloth.js'
import { summary } from '../drivers/unsloth-auth.js'
const key = 'unsloth'
const mockKey = 'sk-unsloth-' + 'x'.repeat(35)
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'lim4100-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const m = new Manager(new Engine({ file: join(dir, 'engine.json') }))
  const r = m.runs.unsloth
  r.cfg.root = dir
  return { dir, r, m, cmd: (action, extra = {}) => m.command({ action, key, ...extra }) }
}
test('Unsloth access restricted to explicit panel actions, never returned by view or preferences', async (t) => {
  const { cmd, m, dir, r } = fixture(t)
  await assert.rejects(cmd('keyShow'))
  await assert.rejects(cmd('keyManual', { value: 'bad' }))
  await cmd('keyManual', { value: mockKey })
  await assert.rejects(cmd('keyShow', { sessionId: 'chat' }))
  await assert.rejects(cmd('keyRotate', { confirm: false }))
  assert.equal((await cmd('keyShow')).key, mockKey)
  assert.equal(summary(r).manual, true)
  m.save()
  for (const snapshot of [await m.view(), await m.view(true, 'chat'), readFileSync(m.file, 'utf8')])
    assert.ok(!JSON.stringify(snapshot).includes(mockKey))
  const f = join(dir, 'lim-unsloth', 'credentials.json')
  assert.equal(statSync(f).mode & 511, 384)
  assert.equal(statSync(r.privateDir).mode & 511, 448)
  chmodSync(f, 420)
  await assert.rejects(cmd('keyShow'), /600/)
  chmodSync(f, 384)
  await cmd('keyAuto')
  assert.equal(summary(r).stored, false)
})
test('Studio catalog accepts completed HF snapshots and excludes unrelated files', async (t) => {
  const { dir, r } = fixture(t)
  const repo = join(dir, 'models--future--chat')
  const folder = join(repo, 'snapshots', '1234abcd')
  mkdirSync(folder, { recursive: true })
  mkdirSync(join(repo, 'refs'))
  writeFileSync(join(repo, 'refs/main'), '1234abcd')
  const data = Buffer.alloc(24)
  data.write('GGUF')
  data.writeUInt32LE(3, 4)
  data.writeBigUInt64LE(1n, 8)
  writeFileSync(join(repo, 'weights'), data)
  symlinkSync('../../weights', join(folder, 'chat-Q4.gguf'))
  for (const name of ['mmproj-F16.gguf', 'chat-mtp.gguf', 'test-00001-of-00002.gguf', 'test.incomplete'])
    writeFileSync(join(folder, name), data)
  writeFileSync(join(folder, 'empty.gguf'), '')
  assert.deepEqual(
    (await studio.catalog(r)).map((x) => x.id),
    ['future/chat/chat-Q4'],
  )
})
test('Studio headless fails closed on unsupported CLI', async () => {
  await assert.rejects(studio.check({ cli: async () => '--api-only --host --port' }), /Update/)
})
test('Studio requests distinguish forced reasoning and native toggle', () => {
  const r = {
    instance: 'test',
    auth: { Authorization: 'Bearer test' },
    profile: { thinking: false },
    thinkingControl: { kind: 'fixed' },
  }
  const tool = { type: 'function', function: { name: 'read' } }
  const request = studio.chat(r, { enable_tools: true, tools: [tool] }).body
  assert.equal(request.enable_tools, false)
  assert.deepEqual(request.tools, [tool])
  assert.equal(request.enable_thinking, undefined)
  r.thinkingControl.kind = 'switch'
  for (const thinking of [false, true]) {
    r.profile.thinking = thinking
    assert.equal(studio.chat(r, {}).body.enable_thinking, thinking)
  }
  assert.throws(() => fields(studio.definition, { speculative: 'unsupported' }))
})
test('Studio changes model on same server and retries a failed dynamic load', async () => {
  const calls = []
  const r = new Runtime(
    key,
    { profiles: {} },
    {
      definition: studio.definition,
      unload: async (r) => {
        r.id = ''
        calls.push('unload')
      },
      load: async () => {
        calls.push('load')
        if (calls.length === 2) throw Error('failed')
      },
    },
  )
  Object.assign(r, { child: { pid: 2 }, ready: true, id: 'a', requested: 'a' })
  await assert.rejects(r.activate('b', true), /failed/)
  await r.activate('b', true)
  assert.equal(r.id, 'b')
  await r.activate('c', true, () => {}, true)
  assert.equal(r.pendingModel, 'c')
  assert.equal(r.child.pid, 2)
  assert.deepEqual(calls, ['unload', 'load', 'unload', 'load', 'unload'])
})
test('Studio rejected load cannot report ready', async () => {
  const r = {
    profile: { ctx: 2048 },
    models: [{ id: 'a', file: '/a.gguf' }],
    api: async () => ({ status: 'error' }),
  }
  await assert.rejects(studio.load(r, 'a'), /confirm/)
  assert.equal(r.instance, undefined)
})
