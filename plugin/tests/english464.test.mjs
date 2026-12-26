import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Runtime } from '../runtime.js'
import { check } from '../drivers/ollama.js'
import { observe } from '../kv.js'
import { checkAnswer } from '../checks.js'

test('Ollama detects the literal CLI signature', async () => {
  await check({cli: async args => {
    assert.deepEqual(args, ['serve','--help'])
    return 'Usage:\n  ollama serve [flags]'
  }})
  await assert.rejects(check({cli: async () => 'unknown command'}), /Ollama CLI/)
})
test('Metal distinguishes initialization from an active graph', () => {
  const state = {}
  observe(state, 'Metal affine pipelines ready')
  assert.equal(state.backend, 'Metal initialized')
  observe(state, '[qwen36-metal] graph ready on GPU')
  assert.equal(state.backend, 'Metal · active graph')
})
test('An authentication failure must not look like a server still starting', async t => {
  const runtime = Object.create(Runtime.prototype)
  runtime.port = 1234
  runtime.key = 'unsloth'
  for (const status of [401,403]) {
    const stub = t.mock.method(globalThis, 'fetch', async () => new Response('', {status}))
    runtime.verified = true
    await assert.rejects(runtime.ok('/status'), /^Error: Authentication required/)
    assert.equal(runtime.verified, false)
    stub.mock.restore()
  }
})
test('Unsloth retirement recognizes the HTTP 404 response marker', async () => {
  const driver = await readFile(new URL('../drivers/unsloth-auth.js', import.meta.url), 'utf8')
  assert.ok(driver.includes("e.message.includes('HTTP 404')"))
})
test('The long response benchmark requires the final marker on its own line', () => {
  const list = Array.from({length:10}, (_,i) => (i+1)+'. Item').join('\n')
  assert.equal(checkAnswer('Long response', list+'\nEND409', 'stop').passed,true)
  assert.equal(checkAnswer('Long response', list+'\nEND409 extra', 'stop').passed,false)
})
