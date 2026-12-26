import { test } from 'node:test'
import assert from 'node:assert/strict'
import { stat, readFile, rmdir } from 'node:fs/promises'
import { generate } from '../local-wire.js'
import { suffix } from '../continuation.js'
import { start } from '../drivers/llamacpp.js'
const first = 'Here is a deliberately interrupted sentence without a final word'
async function run(
  t,
  policy = {},
  extra = {},
  profile = {},
  parts = [first, first.slice(-48) + ' appended.'],
) {
  const requests = []
  t.mock.method(globalThis, 'fetch', async (_, init) => {
    requests.push(JSON.parse(init.body))
    const frame = {
      choices: [
        {
          delta: { content: parts[requests.length - 1] },
          finish_reason: requests.length === parts.length ? 'stop' : 'length',
        },
      ],
      usage: { prompt_tokens: 128, completion_tokens: 64 },
    }
    return new Response('data: ' + JSON.stringify(frame) + '\n\ndata: [DONE]\n\n')
  })
  const r = {
    profile: { ctx: 4096, continuation: true, thinking: false, ...profile },
    port: 1,
    driver: { chat: (_, body) => ({ path: '/mock', body }) },
  }
  let text = ''
  const m = await generate(
    r,
    { messages: [{ role: 'user', content: 'Write' }], max_tokens: 64, ...extra },
    undefined,
    async (d) => {
      text += d.content
    },
    false,
    policy,
  )
  return { requests, text, m }
}
test('64 automatic tokens can expand with measured space and a single anchor', async (t) => {
  const { requests, text, m } = await run(t, { auto: true })
  assert.equal(requests.length, 2)
  assert.equal(text, first + ' appended.')
  assert.ok(requests[1].max_tokens > 64 && requests[1].max_tokens <= 3776)
  assert.equal(m.reason, 'stop')
  assert.equal(m.usage.completion_tokens, 128)
})
for (const [name, policy, extra, profile] of [
  ['explicit', {}],
  ['profile', { auto: true }, {}, { max: 64 }],
  ['ceiling', { auto: true, cap: 64 }],
  ['json', { auto: true }, { response_format: { type: 'json_object' } }],
  ['tools', { auto: true }, { tools: [{}] }],
  ['thinking', { auto: true }, {}, { thinking: true }],
]) {
  test('no expansion for ' + name, async (t) =>
    assert.equal((await run(t, policy, extra, profile)).requests.length, 1),
  )
}
test('discard repeated reply and guard identifier boundary', async (t) => {
  const { m, text } = await run(t, { auto: true }, {}, {}, [first, first])
  assert.equal(text, first)
  assert.equal(m.reason, 'length')
  assert.equal(suffix('class Foo', 'Bar'), '')
  assert.equal(suffix('x'.repeat(90), 'x'.repeat(90) + '!'), '!')
})
test('limit to two continuations', async (t) => {
  const { m } = await run(t, { auto: true }, {}, {}, [first, ' then more', ' and more', ' never'])
  assert.equal(m.calls, 3)
  assert.equal(m.reason, 'length')
})
for (const status of [401, 200])
  test('llama key file and anonymous check ' + status, async (t) => {
    let file
    const r = {
      profile: { ctx: 4096 },
      models: [{ id: 'q', file: 'q.gguf' }],
      requested: 'q',
      port: 1,
      async spawn(args) {
        file = args[args.indexOf('--api-key-file') + 1]
        assert.equal((await stat(file)).mode & 0o777, 0o600)
        const key = (await readFile(file, 'utf8')).trim()
        assert.match(key, /^[a-f0-9]{64}$/)
        assert.equal(this.auth.Authorization, 'Bearer ' + key)
        assert.ok(!JSON.stringify([args, this]).includes(key))
      },
      async wait() {},
      async api() {
        return {data: [{id:'q'}]}
      },
    }
    t.mock.method(globalThis, 'fetch', async () => new Response('', { status }))
    if (status === 401) await start(r)
    else await assert.rejects(start(r), /API protection/)
    await assert.rejects(stat(file), { code: 'ENOENT' })
    await rmdir(r.temp)
  })
