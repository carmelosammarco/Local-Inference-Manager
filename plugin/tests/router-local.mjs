import {delivery} from '../health.js'
// Explicit loopback integration test. No model or Harness installation required.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { Engine } from '../engine.js'
import { gateway, listen } from '../router.js'
const engine = new Engine({ port: 0, file: '/nonexistent/colibri-207-test' })
const marker = '```'
let count = 0,
  mode
const backend = createServer(async (req, res) => {
  let raw = ''
  for await (const part of req) raw += part
  const body = JSON.parse(raw)
  count++
  const second = count === 2
  if (mode.startsWith('long-')) {
    const cap = body.max_tokens
    const text = second ? ' ending' : 'First part'
    const finish_reason = second ? 'stop' : 'length'
    const usage = { prompt_tokens: second ? 6200 : 100, completion_tokens: second ? 2 : cap }
    if (second) {
      assert.equal(body.messages.length, 3)
      assert.equal(body.messages[1].content, 'First part')
      assert.equal(body.messages[2].role, 'user')
      assert.equal(cap, mode === 'long-legacy' ? 3868 : 1820)
    }
    if (!body.stream) {
      res.writeHead(200, { 'content-type': 'application/json' })
      return res.end(
        JSON.stringify({
          choices: [{ message: { role: 'assistant', content: text }, finish_reason }],
          usage,
        }),
      )
    }
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    for (const obj of [
      { choices: [{ delta: { role: 'assistant' } }] },
      { choices: [{ delta: { content: text } }] },
      { choices: [{ delta: {}, finish_reason }] },
      { choices: [], usage },
    ]) {
      res.write('data: ' + JSON.stringify(obj) + '\n\n')
    }
    return res.end('data: [DONE]\n\n')
  }
  const adjusted = second && !['explicit', 'fixed'].includes(mode) && process.env.COLI_TEMP == null
  assert.equal(body.temperature, mode === 'explicit' ? 0.5 : adjusted ? 1 : undefined)
  assert.equal(body.top_p, adjusted ? 1 : undefined)
  assert.deepEqual(body.messages, [{ role: 'user', content: 'Test request.' }])
  if (second && mode === 'error') return res.writeHead(503).end()
  const content = second && mode !== 'repeat' ? '<html>café</html>' : marker
  if (body.stream) {
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    for (const delta of [{ role: 'assistant' }, { content }, {}])
      res.write(
        'data: ' +
          JSON.stringify({ choices: [{ delta, finish_reason: Object.keys(delta).length ? null : 'stop' }] }) +
          '\n\n',
      )
    res.end('data: [DONE]\n\n')
  } else {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] }))
  }
})
try {
  engine.url = 'http://127.0.0.1:' + (await listen(backend, 0))
  await gateway(engine)
  engine.models = [{ id: 'future', path: 'future', efforts: [] }]
  engine.id = 'future'
  engine.child = { exitCode: null }
  engine.metrics = { context: 16384, maxOutput: 8192 }
  for (const stream of [false, true])
    for (mode of ['recover', 'error', 'repeat', 'unmarked', 'manual', 'off', 'explicit', 'fixed']) {
      engine.cfg.retryFence = mode !== 'off'
      engine.cfg.adaptiveRetry = mode !== 'fixed'
      count = 0
      const response = await fetch('http://127.0.0.1:' + engine.port + '/v1/chat/completions', {
        method: 'POST',
        signal: AbortSignal.timeout(6000),
        headers: {
          'content-type': 'application/json',
          'x-colibri-mode': mode === 'unmarked' ? '' : engine.modeKey,
          'x-colibri-auto-output': mode === 'manual' ? '' : engine.modeKey,
        },
        body: JSON.stringify({
          model: 'future',
          temperature: mode === 'explicit' ? 0.5 : undefined,
          stream,
          max_tokens: 1024,
          messages: [{ role: 'user', content: 'Test request.' }],
        }),
      })
      const text = await response.text()
      await engine.queue
      assert.equal(response.status, 200, text)
      assert.equal(count, ['recover', 'repeat', 'error', 'explicit', 'fixed'].includes(mode) ? 2 : 1, mode)
      assert.equal(text.includes(marker), !['recover', 'explicit', 'fixed'].includes(mode), mode)
      assert.equal(text.includes('café'), ['recover', 'explicit', 'fixed'].includes(mode), mode)
      assert.equal(text.split('[DONE]').length, stream ? 2 : 1)
      if (mode === 'repeat') assert.equal(engine.lastChat.retry, 'exhausted')
      if (mode === 'error') assert.equal(engine.lastChat.retry, 'fallback')
      if (mode === 'recover') assert.equal(engine.lastChat.retry, 'sent')
    }
  engine.metrics = { context: 8192, maxOutput: 8192 }
  for (const stream of [false, true])
    for (const kind of ['normal', 'legacy', 'disabled', 'foreign', 'cap', 'manual', 'ngen']) {
      mode = 'long-' + kind
      engine.cfg.autoContinue = kind !== 'disabled'
      engine.cfg.dynamicBudget = kind !== 'legacy'
      engine.cfg.retryFence = true
      engine.running = { selected: 'future', profiles: { future: kind === 'ngen' ? { ngen: 6144 } : {} } }
      count = 0
      const r = await fetch('http://127.0.0.1:' + engine.port + '/v1/chat/completions', {
        method: 'POST',
        signal: AbortSignal.timeout(6000),
        headers: {
          'content-type': 'application/json',
          'x-colibri-session':'a'.repeat(32),
          'x-colibri-mode': kind === 'foreign' ? '' : engine.modeKey,
          'x-colibri-auto-output': kind === 'manual' ? '' : engine.modeKey,
          ...(kind === 'cap' ? { 'x-colibri-output-cap': '256' } : {}),
        },
        body: JSON.stringify({
          model: 'future',
          stream,
          stream_options: { include_usage: true },
          max_tokens: 2562,
          messages: [{ role: 'user', content: 'Long request' }],
        }),
      })
      const answer = await r.text()
      await engine.queue
      const resume = ['normal', 'legacy'].includes(kind)
      assert.equal(r.status, 200, answer)
      assert.equal(count, resume ? 2 : 1, mode)
      assert.equal(answer.includes(' ending'), resume)
      assert.equal(answer.includes('"length"'), !resume)
      if (stream) assert.equal(answer.split('[DONE]').length, 2)
      if (resume) {
        const audit=delivery(engine,'a'.repeat(32),'future')
        assert.equal(audit.user,1)
        assert.equal(audit.input,6300)
        assert.equal(engine.lastChat.resumeStatus, 'done')
        assert.equal(engine.lastChat.output, kind === 'legacy' ? 4098 : 6146)
        assert.equal(engine.lastChat.resumeInput, 6200)
        assert.equal(engine.lastChat.input, 6300)
        assert.equal(engine.lastChat.initialInput, 100)
      }
    }
  console.log('30 loopback cases passed')
  engine.manager = { active: 'colibri' }
  engine.scanned = Date.now()
  const url = 'http://127.0.0.1:' + engine.port + '/v1'
  const send = (headers = {}, path = '/chat/completions') =>
    fetch(url + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify({ model: 'future', messages: [{ role: 'user', content: 'Test request.' }] }),
    })
  const original = count
  assert.equal((await fetch(url + '/models')).status, 200)
  assert.equal((await send()).status, 403)
  assert.equal((await send({ 'x-colibri-mode': 'wrong' })).status, 403)
  assert.equal((await send({ 'x-colibri-mode': engine.modeKey }, '/completions')).status, 403)
  assert.equal(count, original)
  mode = 'unmarked'
  count = 0
  engine.toolReports=new Map()
  const headers={'x-colibri-mode':engine.modeKey,'x-colibri-session':'a'.repeat(32),'x-colibri-tools-id':'11'}
  const response=await send(headers)
  assert.equal(response.status,200)
  await response.text()
  await engine.queue
  assert.ok(engine.lastChat.composition.sizes.user>0)
  assert.equal((await send(headers)).status,409)
  assert.equal(count, 1)
  engine.manager.active = 'ollama'
  assert.equal((await send({ 'x-colibri-mode': engine.modeKey })).status, 409)
  console.log('Colibri managed gateway isolation OK')
} finally {
  engine.pool?.destroy()
  engine.server?.close()
  backend.close()
}
