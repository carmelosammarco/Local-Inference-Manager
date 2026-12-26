import test from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { buffer } from 'node:stream/consumers'
import { candidate, inspectStart } from '../recovery.js'
import { observe } from '../transport.js'
import { Engine, probeDelay } from '../engine.js'
const cfg = { continuity: true, retryFence: true }
const question = { role: 'user', content: 'Create a web page using HTML.' }
const job = {
  marked: true,
  autoOutput: true,
  path: '/v1/chat/completions',
  body: { model: 'future-model', messages: [question] },
}
const fence = '```'
const data = (delta, finish_reason = null) =>
  'data: ' + JSON.stringify({ choices: [{ delta, finish_reason }] }) + '\n\n'
const stop = data({}, 'stop') + 'data: [DONE]\n\n'
async function check(raw, shouldRetry, json = false, size = 47) {
  const b = Buffer.from(raw),
    chunks = []
  for (let i = 0; i < b.length; i += size) chunks.push(b.subarray(i, i + size))
  const result = await inspectStart(Readable.from(chunks), json)
  assert.equal(!!result.retry, shouldRetry)
  assert.deepEqual(await buffer(result.stream), b)
}
test('only automatic Colibri text prompts, never explicit limits, structured output or tools', () => {
  assert.equal(candidate(job, cfg), true)
  for (const patch of [
    { marked: false },
    { title: true },
    { autoOutput: false },
    { outputCap: 4096 },
    { path: '/v1/responses' },
  ])
    assert.equal(candidate({ ...job, ...patch }, cfg), false)
  for (const patch of [
    { tools: [{}] },
    { functions: [{}] },
    { response_format: {} },
    { n: 2 },
    { stop: ['.'] },
    { temperature: 0 },
    { seed: 1 },
    { messages: [{ ...question, content: 'Output ```' }] },
    { messages: [{ role: 'tool', content: 'x' }, question] },
  ])
    assert.equal(candidate({ ...job, body: { ...job.body, ...patch } }, cfg), false)
  for (const k of Object.keys(cfg)) assert.equal(candidate(job, { ...cfg, [k]: false }), false)
})
test('local text eligibility is independent of request language and topic', () => {
  for (const content of ['Bonjour', 'Reply only OK.', '小説を書いてください', 'ترجمة', 'Ein Gedicht']) {
    assert.equal(candidate({ ...job, body: { messages: [{ role: 'user', content }] } }, cfg), true)
  }
})
test('fragmented SSE and JSON require a complete fence and clean stop', async () => {
  const raw = data({ role: 'assistant' }) + data({ content: fence }) + data({ content: 'html\n' }) + stop
  await check(raw, true, false, 7)
  await check(raw.replaceAll('\n', '\r\n'), true)
  await check(
    JSON.stringify({ choices: [{ message: { role: 'assistant', content: fence }, finish_reason: 'stop' }] }),
    true,
    true,
  )
  await check(data({ content: '' }) + stop, true)
  for (const text of ['OK', '⚡', fence + 'js\nx', fence + '\n' + fence, '<html>', fence + '\nCiao'])
    await check(data({ content: text }) + stop, false)
  for (const extra of [
    { tool_calls: [{}] },
    { reasoning_content: 'thinking' },
    { function_call: {} },
    { refusal: 'no' },
  ])
    await check(data(extra) + raw, false)
  await check(raw.replace('"stop"', '"length"'), false)
  await check(raw.replace('data: [DONE]', ''), false)
  await check('data: {broken}\n' + raw, false)
  await check(' '.repeat(8300) + raw, false, false, 9000)
})
test('normal SSE releases the first text without waiting for finish', async () => {
  let release
  const gate = new Promise((r) => (release = r))
  const first = Buffer.from(data({ content: '<!doctype html>' }))
  const stream = Readable.from(
    (async function* () {
      yield first
      await gate
      yield Buffer.from(stop)
    })(),
  )
  const result = await inspectStart(stream, false)
  const iterator = result.stream[Symbol.asyncIterator]()
  assert.deepEqual((await iterator.next()).value, first)
  release()
  assert.equal((await iterator.next()).value.toString(), stop)
  await iterator.return()
})
test('telemetry distinguishes a reported zero, a missing count and invalid totals', async () => {
  for (const cached of [0, 5, undefined, 11, -2]) {
    const t = {}
    await buffer(
      Readable.from([
        Buffer.from(
          JSON.stringify({
            usage: {
              prompt_tokens: 10,
              input_tokens_details: { cached_tokens: cached },
            },
          }),
        ),
      ]).pipe(observe(t, true)),
    )
    assert.equal(t.cached, [0, 5].includes(cached) ? cached : undefined)
  }
})
test('reading in progress is never reported as a final duration', async () => {
  const e = new Engine({ file: '/nonexistent/empty' })
  e.liveJob = {}
  e.status = async () => ({ active: 1, phase: 'reading', readSeconds: 8 })
  await e.sample()
  assert.equal(e.liveJob.readSeconds, undefined)
  e.status = async () => ({ active: 1, phase: 'writing', readSeconds: 9 })
  await e.sample()
  assert.equal(e.liveJob.readSeconds, 9)
  assert.ok(probeDelay(200) < 95 && probeDelay(35000) > 95)
})
test('empty SSE keepalive survives a slow prefill without losing recovery', async () => {
  let pings = 0
  const raw = data({ reasoning_content: '' }) + data({ content: fence }) + stop
  const result = await inspectStart(Readable.from([Buffer.from(raw)]), false, () => pings++)
  assert.equal(pings, 1)
  assert.equal(result.retry, true)
  assert.equal((await buffer(result.stream)).toString(), raw)
})
