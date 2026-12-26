import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, mkdirSync, rmSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { Cluster, validate, defaults, privateIP, protocol } from '../drivers/rpc.js'
import { Manager } from '../manager.js'
import { Engine } from '../engine.js'
import { check } from '../drivers/llamacpp.js'
const tmp = (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'lim490-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}
const id = 'A'.repeat(95)
test('RPC off by default, no identity, sockets or automatic discovery', (t) => {
  const path = join(tmp(t), 'new'),
    rpc = new Cluster(path)
  assert.equal(defaults().enabled, false)
  assert.equal(rpc.view().sharing, false)
  assert.equal(existsSync(path), false)
  assert.throws(() => rpc.open())
})
test('RPC only accepts private IPv4 destinations', () => {
  for (const a of ['127.0.0.1', '192.168.4.20', '172.31.0.40', '10.2.0.1', '169.254.1.1'])
    assert.ok(privateIP(a))
  for (const a of ['localhost', 'example.com', '172.32.0.1', '0.0.0.0', '192.169.2.1', '10.0.0.1:22', '::1'])
    assert.ok(!privateIP(a))
})
test('selection validates device IDs and split', () => {
  const c = {
    ...defaults(),
    enabled: true,
    mode: 'advanced',
    split: '2,1',
    selected: [id],
    picks: { [id]: ['CPU'] },
  }
  assert.deepEqual(validate(c).picks, c.picks)
  for (const x of [
    { device: 'CPU,CPU' },
    { split: '2' },
    { split: '-1,2' },
    { split: '1,Infinity' },
    { picks: { [id]: [] } },
    { selected: [id, id] },
    { role: 'external' },
  ])
    assert.throws(() => validate({ ...c, ...x }))
})
test('inactive RPC never changes legacy startup', async () => {
  const r = { cli: async () => '--port --host --api-key-file', rpcConfig: defaults() }
  await check(r, {})
  r.rpcConfig.enabled = true
  await assert.rejects(check(r, {}), /Rebuild/)
  r.rpcConfig.role = 'worker'
  await assert.rejects(check(r, {}), /Worker only/)
})
test('RPC build records source protocol and compiles both targets', (t) => {
  const dir = tmp(t)
  writeFileSync(join(dir, 'lim-rpc-version'), '12.0.0')
  assert.equal(protocol(join(dir, 'llama-server')), '12.0.0')
  const source = readFileSync(new URL('../drivers/source.js', import.meta.url), 'utf8')
  for (const option of [
    '-DGGML_RPC=ON',
    '-DGGML_RPC_RDMA=OFF',
    '-DGGML_METAL=ON',
    'ggml-rpc-server',
    'lim-rpc-version',
  ])
    assert.ok(source.includes(option))
})
test('chat actions cannot enable sharing and RPC is scoped to llama.cpp', async (t) => {
  const m = new Manager(new Engine({ file: join(tmp(t), 'test.json') }))
  const view = await m.view()
  for (const row of view.rows) assert.equal(!!row.rpc, row.key === 'llamacpp')
  await assert.rejects(
    m.command({ key: 'llamacpp', action: 'rpcSave', settings: defaults(), sessionId: 'chat' }),
  )
  await assert.rejects(m.command({ key: 'ollama', action: 'rpcOpen' }))
  assert.equal(m.rpc.server, undefined)
  await m.close()
})
test('stale approvals and unknown devices are rejected', async (t) => {
  const c = new Cluster(tmp(t))
  assert.throws(() => c.confirmPair('stale'))
  await assert.rejects(
    c.connect({ ...defaults(), enabled: true, mode: 'selected', selected: [id] }, '12.0.0', () => {}),
  )
  assert.equal(c.links, undefined)
})
test('TLS identity persists locally and private material stays out of panel snapshots', async (t) => {
  const path = tmp(t),
    a = new Cluster(path),
    b = new Cluster(path)
  await a.identity()
  await b.identity()
  assert.equal(a.id, b.id)
  assert.ok(!JSON.stringify(a.view()).includes('PRIVATE KEY'))
})
