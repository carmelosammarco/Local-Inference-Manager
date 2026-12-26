import test from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { text } from 'node:stream/consumers'
import { eligible, plan, suffix, continueResponse } from '../continuation.js'
import { fitOutput } from '../transport.js'
import { suggest } from '../performance.js'
const cfg = { continuity: true, dynamicBudget: true, autoContinue: true }
const metrics = { context: 8192, maxOutput: 8192 }
function job(stream = true) {
  const j = {
    marked: true,
    autoOutput: true,
    path: '/v1/chat/completions',
    signal: new AbortController().signal,
    body: {
      model: 'future',
      messages: [{ role: 'user', content: 'Write' }],
      cache_slot: 3,
      max_completion_tokens: 2562,
      stream,
      ...(stream ? { stream_options: { include_usage: true } } : {}),
    },
  }
  fitOutput(j, cfg, metrics)
  return j
}
function response(stream, content, finish_reason = 'length', patch = {}, extra = {}, split = 7) {
  const usage = { prompt_tokens: 120, completion_tokens: 41, total_tokens: 161, ...patch }
  const base = { id: 'a', model: 'future' }
  const delta = { content, ...extra }
  const raw = stream
    ? [
        { choices: [{ delta: { role: 'assistant' } }] },
        { choices: [{ delta }] },
        { choices: [{ delta: {}, finish_reason }] },
        { choices: [], usage },
      ]
        .map((x) => 'data: ' + JSON.stringify({ ...base, ...x }) + '\r\n\r\n')
        .join('') + 'data: [DONE]\r\n\r\n'
    : JSON.stringify({
        ...base,
        usage,
        choices: [{ message: { role: 'assistant', ...delta }, finish_reason }],
      })
  const bytes = Buffer.from(raw),
    parts = []
  for (let i = 0; i < bytes.length; i += split) parts.push(bytes.subarray(i, i + split))
  return Object.assign(Readable.from(parts), {
    raw,
    headers: { 'content-type': stream ? 'text/event-stream' : 'application/json' },
    statusCode: 200,
  })
}
function parse(raw, stream = true) {
  const events = stream
    ? raw
        .split('\n')
        .filter((l) => l.startsWith('data: {'))
        .map((l) => JSON.parse(l.slice(6)))
    : [JSON.parse(raw)]
  const choices = events.flatMap((e) => e.choices)
  if (stream) assert.equal(raw.split('[DONE]').length, 2)
  assert.equal(choices.filter((c) => c.finish_reason).length, 1)
  return {
    out: choices.map((c) => (c.delta ?? c.message).content ?? '').join(''),
    end: choices.at(-1).finish_reason,
    usage: events.at(-1).usage,
  }
}
test('automation adapts across live windows and ceilings, explicit caps and profile limits win', () => {
  for (const context of [512, 2048, 8192, 16384, 65536, 131072])
    for (const maxOutput of [128, 4096, 12000, 65536]) {
      const j = job()
      j.body.max_completion_tokens = 1
      fitOutput(j, cfg, { context, maxOutput })
      assert.equal(j.sentOutput, Math.min(context * 0.75, maxOutput, 8192))
    }
  const j = job()
  assert.equal(j.sentOutput, 6144)
  assert.ok(eligible(j, cfg, metrics))
  assert.ok(!eligible(j, cfg, metrics, { ngen: 512 }))
  for (const opt of [{ autoContinue: false }, { continuity: false }])
    assert.ok(!eligible(j, { ...cfg, ...opt }, metrics))
  for (const opt of [
    { marked: false },
    { autoOutput: false },
    { outputCap: 200 },
    { title: true },
    { path: '/v1/completions' },
  ])
    assert.ok(!eligible({ ...j, ...opt }, cfg, metrics))
  for (const opt of [
    { seed: 42 },
    { tools: [{}] },
    { functions: [{}] },
    { response_format: {} },
    { stream_options: {} },
    { enable_thinking: true },
    { reasoning_effort: 'high' },
    { stop: 'x' },
    { n: 2 },
    { audio: {} },
    { context_compaction: 'auto' },
  ])
    assert.ok(!eligible({ ...j, body: { ...j.body, ...opt } }, cfg, metrics))
  assert.equal(plan(j, metrics, { prompt_tokens: 141, completion_tokens: 6144 }, 'prefix').sentOutput, 1779)
  assert.equal(plan(j, metrics, { prompt_tokens: 2048, completion_tokens: 6144 }, 'prefix'), 'space')
})
test('optimizer offers only a read-only comparison, never a profile patch', () => {
  const manual = { ctx: 49152, ram: 18, cap: 0, temp: 0, ngen: 512 }
  const copy = suggest({}, metrics, 12, manual)
  assert.deepEqual(copy, { active: 8192, context: 8192 })
  assert.equal(manual.ctx, 49152)
  assert.equal(suggest({}, null, 20), null)
  assert.equal(suggest({}, { context: 65536 }, 20).context, 16384)
  assert.equal(suggest({}, metrics, 100).context, 8192)
  assert.equal(suggest({ maxCtx: 4096 }, metrics, 1).context, 4096)
})
for (const stream of [true, false]) {
  const label = stream ? 'SSE' : 'JSON'
  test(
    label +
      ' multiple segments use the previous messages, preserve slot and original chat, one logical finish',
    async () => {
      const j = job(stream),
        original = structuredClone(j.body),
        t = {}
      const first = response(stream, 'The first part is intact. '),
        parts = ['Second part. ', 'Last part.']
      let calls = 0
      const raw = await text(
        continueResponse(first, !stream, j, metrics, t, async (n) => {
          assert.deepEqual(n.body.messages.slice(0, 1), original.messages)
          assert.equal(n.body.messages.length, 3)
          assert.equal(
            n.body.messages.at(-2).content,
            calls ? 'The first part is intact. Second part. ' : 'The first part is intact. ',
          )
          assert.equal(n.body.cache_slot, 3)
          assert.equal(n.body.context_compaction, undefined)
          const result = response(stream, parts[calls], calls ? 'stop' : 'length')
          calls++
          return result
        }),
      )
      const p = parse(raw, stream)
      assert.equal(p.out, 'The first part is intact. Second part. Last part.')
      assert.equal(p.end, 'stop')
      assert.equal(p.usage.completion_tokens, 123)
      assert.equal(p.usage.prompt_tokens, 360)
      assert.equal(p.usage.total_tokens, 483)
      assert.equal(t.resumeStatus, 'done')
      assert.equal(t.resumed, 2)
      assert.equal(t.resumeInput, 240)
      assert.deepEqual(j.body, original)
    },
  )
  test(
    label + ' short, normal, tools, reasoning, missing counters or no space are passed unchanged',
    async () => {
      for (const [end, patch, extra] of [
        ['stop'],
        ['tool_calls'],
        ['length', {}, { tool_calls: [{}] }],
        ['length', {}, { reasoning_content: 'thought' }],
        ['length', { prompt_tokens: null }],
        ['length', { prompt_tokens: 8100 }],
        ['length', { completion_tokens_details: { reasoning_tokens: 5 } }],
      ]) {
        const r = response(stream, 'OK', end, patch, extra)
        let calls = 0
        assert.equal(await text(continueResponse(r, !stream, job(stream), metrics, {}, () => calls++)), r.raw)
        assert.equal(calls, 0)
      }
    },
  )
  test(
    label + ' duplicate, empty, rejection, protocol error or HTTP error keep the first output',
    async () => {
      const a = 'This is the original output that was interrupted.'
      for (const send of [
        () => response(stream, a),
        () => response(stream, ''),
        () => response(stream, 'next', 'tool_calls'),
        () => {
          throw Error('network')
        },
        () => Object.assign(response(stream, 'x'), { statusCode: 400 }),
      ]) {
        const first = response(stream, a),
          t = {}
        assert.equal(await text(continueResponse(first, !stream, job(stream), metrics, t, send)), first.raw)
        assert.equal(t.resumeAttempts, 1)
      }
    },
  )
  test(label + ' max two continuations, repeated prefix trimmed, no invented stop', async () => {
    const a = 'original answer with enough characters to compare'
    let calls = 0
    const raw = await text(
      continueResponse(response(stream, a), !stream, job(stream), metrics, {}, () =>
        response(stream, ++calls === 1 ? a + ' and more' : ' and more again'),
      ),
    )
    assert.equal(calls, 2)
    assert.equal(parse(raw, stream).end, 'length')
    assert.equal(parse(raw, stream).out, a + ' and more and more again')
  })
}
test('literal punctuation and unknown boundaries are preserved', () => {
  assert.equal(suffix('foo}', '}'), '}')
  assert.equal(suffix('code', '\nmore'), '\nmore')
})
test('stream cancellation stops extra sends and aborts output', async () => {
  const ac = new AbortController(),
    j = { ...job(), signal: ac.signal }
  let calls = 0
  await assert.rejects(
    text(
      continueResponse(response(true, 'keep'), false, j, metrics, {}, async () => {
        calls++
        ac.abort()
        return response(true, 'more')
      }),
    ),
    { name: 'AbortError' },
  )
  assert.equal(calls, 1)
})
test('a later stream failure keeps delivered text but never invents success', async () => {
  const timing = {}
  const value = 'Δ'.repeat(150)
  const raw = await text(
    continueResponse(response(true, 'start'), false, job(), metrics, timing, async () => {
      const stream = Readable.from(
        (async function* () {
          yield Buffer.from('data: ' + JSON.stringify({ choices: [{ delta: { content: value } }] }) + '\n\n')
          throw Error('socket closed')
        })(),
      )
      return Object.assign(stream, { headers: { 'content-type': 'text/event-stream' }, statusCode: 200 })
    }),
  )
  assert.equal(parse(raw).out, 'start' + value)
  assert.equal(parse(raw).end, 'length')
  assert.ok(timing.partialResume)
})
test('incomplete or malformed first event is never continued', async () => {
  for (const bad of ['data: invalid\n\n', response(true, 'test').raw.split('data: [DONE]')[0]]) {
    let count = 0
    const raw = await text(
      continueResponse(Readable.from([Buffer.from(bad)]), false, job(), metrics, {}, () => count++),
    )
    assert.equal(raw, bad)
    assert.equal(count, 0)
  }
})
test('stream length: a duplicated paragraph split among events is discarded only at the join', async () => {
  const prefix = 'long sentence repeated in the previous segment. '.repeat(5)
  const r = response(true, ' tail', 'stop')
  const bytes = r.raw.replace(
    'data: ',
    'data: ' +
      JSON.stringify({ choices: [{ delta: { content: prefix.slice(0, 128) } }] }) +
      '\n\ndata: ' +
      JSON.stringify({ choices: [{ delta: { content: prefix.slice(128) } }] }) +
      '\n\ndata: ',
  )
  const next = Object.assign(Readable.from([Buffer.from(bytes)]), { headers: r.headers, statusCode: 200 })
  const raw = await text(
    continueResponse(response(true, prefix), false, job(), metrics, {}, async () => next),
  )
  assert.equal(parse(raw).out, prefix + ' tail')
})
test('SSE first text does not wait for the next chunk or the next request', async () => {
  let release
  const gate = new Promise((r) => (release = r))
  const part = Buffer.from('data: {"choices":[{"delta":{"content":"here"}}]}\n\n')
  const stream = Readable.from(
    (async function* () {
      yield part
      await gate
    })(),
  )
  const c = continueResponse(stream, false, job(), metrics, {}, () => assert.fail())
  const it = c[Symbol.asyncIterator]()
  try {
    assert.deepEqual((await it.next()).value, part)
  } finally {
    release()
    await it.return()
  }
})
test('the continuation keeps explicit server opt-out', () => {
  const j = job(false)
  j.body.context_compaction = 'off'
  assert.equal(
    plan(j, metrics, { prompt_tokens: 141, completion_tokens: 6144 }, 'prefix').body.context_compaction,
    'off',
  )
})
for (const stream of [false, true])
  test('KV totals require complete measurements for all segments ' + stream, async () => {
    for (const n of [0, 20, undefined, 165]) {
      const stat = (v) => ({ prompt_tokens_details: { cached_tokens: v } })
      const first = response(stream, 'First part. ', 'length', stat(50))
      const result = parse(
        await text(
          continueResponse(first, !stream, job(stream), metrics, {}, () =>
            response(stream, 'Fine.', 'stop', stat(n)),
          ),
        ),
        stream,
      )
      assert.equal(result.usage.prompt_tokens, 240)
      assert.equal(
        result.usage.prompt_tokens_details?.cached_tokens,
        n === 0 || n === 20 ? 50 + n : undefined,
      )
    }
  })
