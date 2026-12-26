import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openFence, continuationHint, suffix } from '../continuation.js'
import { checkAnswer } from '../checks.js'
import { generate } from '../local-wire.js'
const tick = '`'.repeat(3)
for (const fence of [tick, '~~~~', '````']) {
  const prior = 'Example\n' + fence + 'python\n    if is_valid(input_data):\n        return process_value'
  const rest = '(input_data)\n' + fence
  test('exact wrapper, indentation and closure ' + fence, () => {
    assert.equal(openFence(prior), fence)
    assert.equal(openFence(prior + rest), '')
    for (const cap of [96, 2048]) {
      const anchor = cap === 96 ? prior.split('\n').at(-1) : prior.slice(-48)
      assert.ok(continuationHint(prior, cap).endsWith(anchor))
      assert.equal(suffix(prior, fence + 'python\n' + anchor + rest, cap), rest)
      assert.equal(suffix(prior, anchor + rest, cap), rest)
      assert.equal(suffix(prior, fence + 'python\n' + 'x'.repeat(48), cap), '')
    }
  })
}
test('preserve whitespace, legitimate closing fences and ordinary repeated punctuation', () => {
  const p = tick + 'py\nif condition:\n    '
  assert.equal(suffix(p, '    pass\n' + tick), '    pass\n' + tick)
  assert.equal(suffix(p, '\n' + tick + '\n'), '\n' + tick + '\n')
  assert.equal(openFence('````md\n```\n'), '````')
  assert.equal(openFence('plain ``` inline'), '')
})
test('numeric and numbered tasks require the exact result, not a substring', () => {
  for (const label of ['Reading', 'Rereading']) {
    assert.ok(checkAnswer(label, ' 104\n', 'stop').passed)
    for (const x of ['1040', '0104', 'my answer 104', '103']) assert.ok(!checkAnswer(label, x, 'stop').passed)
  }
  const numbered = Array.from({ length: 10 }, (_, i) => i + 1 + '. consiglio').join('\n') + '\nEND409'
  assert.ok(checkAnswer('Long response', numbered, 'stop').passed)
  assert.ok(!checkAnswer('Long response', numbered.replace('5.', '6.'), 'stop').passed)
  assert.ok(!checkAnswer('Long response', numbered, 'length').passed)
})
test('static HTML check rejects duplicate IDs, missing fence and unrequested markup', () => {
  const body =
    tick +
    'html\n<html><body>' +
    [1, 2, 3, 4].map((n) => '<button id="b' + n + '">Test</button>').join('\n') +
    '</body></html>\n' +
    tick
  const ok = (s) => checkAnswer('HTML structure', s, 'stop').passed
  assert.ok(ok(body))
  for (const s of [
    body.slice(0, -3),
    body.replace('b2', 'b1'),
    body.replace('</button>', ''),
    body.replace('<html>', '<html><script>1</script>'),
  ])
    assert.ok(!ok(s))
})
test('streamed response split inside an identifier counts hidden anchor only as generated tokens', async (t) => {
  const prior = tick + 'python\n    def my_long_function_name(arg):\n        return some_var'
  const end = 'iable\n' + tick
  const parts = [prior, tick + 'python\n' + prior.slice(-48) + end]
  let idx = 0,
    out = ''
  t.mock.method(globalThis, 'fetch', async () => {
    const data = parts[idx++]
    const frames = [...data].map((content) => ({ choices: [{ delta: { content } }] }))
    frames.push({
      choices: [{ delta: {}, finish_reason: idx === 1 ? 'length' : 'stop' }],
      usage: {
        prompt_tokens: 100 * idx,
        completion_tokens: 64,
        prompt_tokens_details: { cached_tokens: idx * 8 },
      },
    })
    return new Response(
      frames.map((x) => 'data: ' + JSON.stringify(x) + '\n\n').join('') + 'data: [DONE]\n\n',
    )
  })
  const r = {
    profile: { ctx: 4096, continuation: true },
    port: 1,
    driver: { chat: (_, body) => ({ path: '/mock', body }) },
  }
  const m = await generate(
    r,
    { messages: [{ role: 'user', content: 'Code' }], max_tokens: 64 },
    undefined,
    async (d) => {
      out += d.content || ''
    },
    false,
    { auto: true },
  )
  assert.equal(out, prior + end)
  assert.equal(m.usage.total_tokens, 428)
  assert.equal(m.cached, 24)
  assert.equal(m.initialInput, 100)
  assert.equal(m.resumeInput, 200)
  assert.equal(m.resumeOutput, 64)
  assert.equal(m.toolTokens, 0)
})
test('short code anchors stay on one line and require a verbatim match', () => {
  const s = tick + 'python\nif user:\n    return source'
  const line = '    return source'
  assert.ok(continuationHint(s, 96).endsWith(line))
  assert.equal(suffix(s, tick + 'python\n' + line + '_id\n' + tick, 96), '_id\n' + tick)
  assert.equal(suffix(s, tick + 'python\n    other = True', 96), '')
  assert.equal(suffix(s, 'new_function', 96), '')
})
test('a numbered string split across chunks requires a matching quote and an established sequence in code', () => {
  const prior = tick + 'js\nconst labels = ["row1", "row2", "row'
  assert.equal(suffix(prior, '3", "row4"]'), '3", "row4"]')
  for (const v of ['2",', '5",', '3\n', '3</div>', "3',", '3";']) assert.equal(suffix(prior, v), '')
  assert.equal(suffix(prior.slice(3), '3", "row4"]'), '')
})
