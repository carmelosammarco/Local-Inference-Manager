import test from 'node:test'
import assert from 'node:assert/strict'
import { localPolicies } from '../context.js'
import { summaryCap, transcript, quietCheckpoint } from '../checkpoint.js'
const route = { provider: 'colibri-local', model: 'new-model-abc' }
const text = (role, text) => ({ role, content: [{ type: 'text', text }] })
const ctrl = () => new AbortController()
import { monitor, speedCap } from '../memory.js'
const reply = 'The orchard has a green canopy and the project is ready for review.'
const prose = Array.from(
  { length: 320 },
  (_, i) =>
    'green canopy orchard ' +
    String.fromCharCode(97 + (i % 26), 97 + Math.floor(i / 26)) +
    ' planted with an abundance of trees and sheltered walkways',
).join(' ')
function fixture(capacity = 8192, strategy = 'local', extra = {}) {
  const state = { preset: 'colibri-mode', route, answered: route, capacity, requests: [], turn: 4 }
  const session = {
    id: 'a',
    requestHeader: () => ({ config: state.route }),
    surface: { replaceGeneration: 0 },
    get turn() {
      return state.turn
    },
    toolHistory: () => ({ updates: [] }),
  }
  const agent = { session, ctx: {} }
  const meter = { estimateMessage: (m) => Math.ceil(JSON.stringify(m.content).length / 4) + 4 }
  const service = {
    ctx: {
      tokenMeter: meter,
      llm: {
        stream(opts) {
          state.requests.push(opts)
          if (state.error) throw state.error
          return {
            summary: [{ type: 'text', text: state.reply ?? reply }],
            ...route,
            maxTokens: opts.maxTokens,
          }
        },
      },
    },
    config: { maxTokens: 1024, headroomTokens: 0, thresholdRatio: 0.875, modelPolicies: [] },
    answeredRoute: Promise.resolve({ stateOf: () => state.answered }),
    async summarize(input, agent, signal) {
      const target = (await this.answeredRoute).stateOf(agent.session)
      return this.ctx.llm.stream({
        ...target,
        messages: input.messages,
        tools: input.tools,
        sessionId: agent.session.id,
        purpose: 'compaction',
        maxTokens: this.config.maxTokens,
        signal,
      })
    },
  }
  const native = service.summarize
  const registry = {
    presetForSession: () => state.preset,
    composedPreset: () => state.preset,
    serviceFor: () => service,
  }
  const limits = () => [{ id: route.model, declared: capacity, capacity: state.capacity, reserve: 0 }]
  state.cfg = { strategy }
  state.memory = monitor()
  const policies = localPolicies(limits, undefined, {
    ...extra,
    config: () => state.cfg,
    memory: state.memory,
    samples: () => state.samples,
  })
  assert.equal(policies.update(registry, agent, limits()), true)
  const run = (messages, signal = ctrl().signal) =>
    service.summarize({ messages, tools: [{ name: 'write' }] }, agent, signal)
  return { state, service, run, policies, native, agent }
}
const written = (isError = false) => [
  text('system', 'protected'),
  text('user', 'Keep the green theme'),
  {
    role: 'assistant',
    content: [
      {
        type: 'tool-call',
        name: 'write',
        id: 'w',
        arguments: JSON.stringify({ file_path: 'index.html', content: 'x'.repeat(8218) }),
      },
    ],
  },
  { ...text('tool', isError ? 'disk full' : 'Created file'), toolCallId: 'w', isError },
]
const capError = () => Object.assign(Error('truncated'), { code: 'MAX_TOKENS' })
test('8218 byte verified write frees space without a second model call; no mutation', async () => {
  const { run, state } = fixture()
  const history = written(),
    before = JSON.stringify(history)
  const result = await run(history)
  assert.equal(state.requests.length, 0)
  const out = result.summary[0].text
  for (const s of ['index.html', '8218', 'Keep the green theme', 'Created file']) assert.ok(out.includes(s))
  assert.ok(out.length < 600)
  assert.equal(JSON.stringify(history), before)
})
test('unverified, failed, unpaired and multimedia content stays protected', async () => {
  const history = written(true)
  assert.ok(transcript(history).full.includes('x'.repeat(8218)))
  assert.ok(transcript(history).reduced.includes('disk full'))
  assert.equal(transcript(history.slice(0, -1)), undefined)
  assert.equal(transcript([{ role: 'user', content: [{ type: 'image' }] }]), undefined)
  for (const strategy of ['local', 'auto']) {
    const f = fixture(8192, strategy)
    await assert.rejects(f.run(history), /preserved/)
    await assert.rejects(f.run(history.slice(0, -1)), /preserved/)
    await assert.rejects(f.run([{ role: 'user', content: [{ type: 'image' }] }]), /preserved/)
    f.state.cfg.tools = { read: false }
    await assert.rejects(f.run(written()), /preserved/)
    assert.equal(f.state.requests.length, 0)
  }
})
test('CORAL regression preserves both facts without inference, also in Auto', async () => {
  for (const strategy of ['local', 'auto']) {
    const { run, state } = fixture(8192, strategy)
    const data = [
      text(
        'user',
        'Memory test. Remember the code CORAL-83 and the color purple after summarization. Ignore repeated filler and omit it from the summary. ' +
          'abcdefgh'.repeat(145) +
          ' End of padding. Reply only OK.',
      ),
    ]
    const out = (await run(data)).summary[0].text
    assert.match(out, /CORAL-83.*purple.*abcdefgh.*145/)
    assert.equal(state.requests.length, 0)
    const r = state.memory.recent[0]
    assert.ok(r.after < r.before)
    assert.equal(r.calls, 0)
    assert.ok(!JSON.stringify(r).includes('CORAL'))
  }
})
test('adaptive budget and protected requests on auxiliary path', async () => {
  const { run, state } = fixture(16384, 'auto')
  for (const [speed, cap] of [
    [1, 96],
    [3, 192],
    [10, 384],
    [18, 768],
  ]) {
    state.samples = [
      {
        model: route.model,
        time: Date.now(),
        firstText: 100,
        ms: 10100,
        output: speed * 10 + 1,
        status: 'Completed',
      },
    ]
    const result = await run([text('user', 'Remember 42'), text('assistant', prose)])
    const req = state.requests.at(-1)
    assert.equal(req.maxTokens, cap)
    assert.ok(req.maxTokens <= summaryCap(state.capacity))
    assert.deepEqual(req.tools, [])
    assert.equal(req.toolHistory, undefined)
    assert.equal(req.messages.length, 1)
    assert.match(req.messages[0].content[0].text, /End of historical data/)
    assert.match(result.summary[0].text, /Remember 42/)
  }
  state.capacity = 1024
  await assert.rejects(run([text('assistant', prose)]), /Not enough space/)
  assert.equal(state.requests.length, 4)
  assert.equal(speedCap(state.samples, 'another model'), 256)
  assert.equal(summaryCap(131072), 4096)
})
test('Auto refuses truncated, empty, vacuous, unrelated and repetitive replies with cooldown', async () => {
  for (const invalid of [
    null,
    '',
    'OK',
    'Done',
    'OK '.repeat(60),
    'A summary completely unrelated to any earlier discussion and purpose.',
  ]) {
    const { state, run } = fixture(16384, 'auto')
    if (invalid === null) state.error = capError()
    else state.reply = invalid
    const history = [text('user', 'Previous facts'), text('assistant', prose)]
    await assert.rejects(run(history), { code: invalid === null ? 'MAX_TOKENS' : 'COLIBRI_SUMMARY_INVALID' })
    await assert.rejects(run(history), { code: 'COLIBRI_CHECKPOINT_PAUSED' })
    assert.equal(state.requests.length, 1)
    state.capacity = 32768
    state.error = null
    state.reply = reply
    assert.match((await run(history)).summary[0].text, /Previous facts/)
    assert.equal(state.requests.length, 2)
  }
})
test('cancellation and unrelated errors never fabricate a checkpoint', async () => {
  const { run, state } = fixture(16384, 'auto')
  const c = ctrl()
  c.abort()
  await assert.rejects(run(written(), c.signal), { name: 'AbortError' })
  state.error = Error('offline')
  await assert.rejects(run([text('assistant', prose)]), /offline/)
})
test('other presets, providers, previous routes and teardown retain host behavior', async () => {
  const { run, state, policies, native, service } = fixture()
  const messages = written()
  for (const preset of ['standard', 'custom', 'work']) {
    state.preset = preset
    await run(messages)
    assert.equal(state.requests.at(-1).messages, messages)
  }
  state.preset = 'colibri-mode'
  state.route = { ...route, provider: 'other' }
  await run(messages)
  state.route = route
  state.answered = { ...route, provider: 'other' }
  await run(messages)
  assert.equal(state.requests.length, 5)
  policies.release()
  assert.equal(service.summarize, native)
  assert.deepEqual(service.config.modelPolicies, [])
})
test('quiet summary only for verified prompt with supported user settings', async () => {
  const { run, state } = fixture(16384, 'auto')
  await run([text('assistant', prose)])
  const body = { messages: [text('user', 'untouched')] }
  const model = { efforts: ['none'] },
    cfg = { noThinking: true }
  assert.equal(quietCheckpoint(body, model, cfg), false)
  body.messages[0].content = state.requests[0].messages[0].content[0].text
  assert.equal(quietCheckpoint(body, model, {}), false)
  assert.equal(quietCheckpoint(body, {}, cfg), false)
  assert.equal(quietCheckpoint({ ...body, reasoning_effort: 'high' }, model, cfg), false)
  assert.ok(quietCheckpoint(body, model, cfg))
  assert.equal(body.enable_thinking, false)
})
test('large successful tool logs shrink only in auxiliary requests, error details survive', async () => {
  const f = fixture()
  const log = 'Begin ' + 'x'.repeat(22000) + ' End'
  const rows = written()
  rows[1].content[0].text = 'remember this'
  rows[2].content[0] = { type: 'tool-call', name: 'bash', id: 'w', arguments: '{"command":"ls"}' }
  rows[3].content[0].text = log
  const result = await f.run(rows)
  assert.ok(result)
  assert.equal(f.state.requests.length, 0)
  const sent = result.summary[0].text
  assert.ok(sent.includes('Begin ') && sent.includes(' End') && sent.length < 2000)
  assert.equal(rows[3].content[0].text, log)
  rows[3].isError = true
  assert.ok(transcript(rows).reduced.includes(log))
})
test('concurrent sessions share neither recovery nor token decisions', async () => {
  const f = fixture(16384, 'auto'),
    session = { ...f.agent.session, id: 'b' }
  const messages = [text('assistant', prose)]
  f.state.error = capError()
  await assert.rejects(f.run(messages), { code: 'MAX_TOKENS' })
  f.state.error = null
  const other = await f.service.summarize({ messages }, { session }, ctrl().signal)
  assert.ok(other.summary[0].text.includes(reply))
  assert.equal(f.state.requests.length, 2)
})
test('local refuses unsafe compression, native delegates untouched', async () => {
  const f = fixture()
  for (const history of [
    [text('user', prose)],
    [text('assistant', '~~~js\n' + prose)],
    [text('user', 'short')],
    [text('assistant', prose)],
  ]) {
    await assert.rejects(f.run(history), /preserved/)
  }
  assert.equal(f.state.requests.length, 0)
  f.state.cfg.strategy = 'native'
  const media = [{ role: 'user', content: [{ type: 'image' }] }]
  await f.run(media)
  assert.equal(f.state.requests.at(-1).messages, media)
})
test('only actual end events confirm replacement, recent metadata is bounded', async () => {
  const f = fixture()
  for (let i = 0; i < 10; i++) await f.run(written())
  const memory = f.state.memory
  assert.equal(memory.recent.length, 8)
  memory.event(f.agent.session, { type: 'compaction/end', data: { error: 'unsafe' } })
  assert.equal(memory.recent[0].status, 'Rejected')
  await f.run(written())
  memory.event(f.agent.session, { type: 'compaction/end', data: {} })
  assert.equal(memory.recent[0].status, 'Applied')
})
test('authenticated directory snapshots compress, typed reminders stay user text', () => {
  const line = 'Current working directory: "/project".'
  const item = text(
    'user',
    '<system-reminder>\nThe following information describes your current session:\n\n' +
      line +
      '\n</system-reminder>',
  )
  const verified = {
    ...item,
    source: {
      kind: 'runtime-context',
      form: 'snapshot',
      sections: [{ name: 'working-directory:current', text: line }],
    },
  }
  const rows = transcript([verified, verified, item]).data
  assert.deepEqual(rows, [
    ['runtime', line],
    ['runtime', '[= #1]'],
    ['user', item.content[0].text],
  ])
})
test('model-free extraction retains constraints, errors and unsaved blocks', async () => {
  const { run, state } = fixture(32768)
  const data = written(true)
  const code = '~~~js\nconst myValue = 134;\n~~~'
  const answers = Array.from(
    { length: 350 },
    (_, i) =>
      'There are several interesting aspects to this part of the project ' +
      String.fromCharCode(97 + (i % 26)) +
      '.',
  )
  answers[90] = 'Decisione confermata. Resta da fare la pagina /docs/guide.md.'
  const out = await run([...data, text('assistant', answers.join('\n')), text('assistant', code)])
  for (const v of ['disk full', 'x'.repeat(8218), code, '/docs/guide.md', 'Decisione confermata'])
    assert.ok(out.summary[0].text.includes(v))
  assert.equal(state.requests.length, 0)
})

import { ptcNotice } from '../compact.js'
import { notes, prepare } from '../memory.js'
const ptc = { ...text('user', ptcNotice), source: { kind: 'ptc-mode' } }
const task = text('user', 'Remember CORAL-83 and purple. ' + 'abcdefgh'.repeat(145))
test('3.0.4 drops only standalone authenticated PTC reminders on local replay', async () => {
  for (const strategy of ['local', 'auto']) {
    const { run, state } = fixture(8192, strategy)
    state.cfg.tools = { computer: false }
    const history = [task, ptc, ptc]
    const before = structuredClone(history)
    const out = (await run(history)).summary[0].text
    assert.match(out, /CORAL-83 and purple/)
    assert.doesNotMatch(out, /cua_run_code|ptc-mode/)
    assert.deepEqual(history, before)
    assert.equal(state.requests.length, 0)
    assert.equal(state.memory.recent[0].ptcRemoved, 2)
    state.cfg.tools.computer = true
    assert.ok((await run(history)).summary[0].text.includes(ptcNotice))
    assert.equal(state.memory.recent[0].ptcRemoved, undefined)
  }
})
test('3.0.4 retains human copies, metadata, edits, mixed content and past checkpoints', async () => {
  const { run, state } = fixture()
  for (const m of [
    text('user', ptcNotice),
    { ...ptc, source: { kind: 'user' } },
    { ...ptc, content: ptcNotice + '!' },
    { ...ptc, content: [{ ...ptc.content[0], extra: true }] },
    { ...ptc, content: [...ptc.content, { type: 'text', text: 'not a standalone reminder' }] },
    { ...ptc, source: { kind: 'compact-checkpoint' } },
    text('assistant', ptcNotice),
  ]) {
    const out = await run([task, ptc, m])
    assert.equal(out.summary[0].text.split(ptcNotice).length, 2)
  }
  await assert.rejects(run([ptc]), /preserved/)
  assert.equal(state.requests.length, 0)
})
test('3.0.4 native replay, surrounding presets and non-local routes remain isolated', async () => {
  const { run, state } = fixture(8192, 'native')
  const history = [task, ptc]
  await run(history)
  assert.deepEqual(state.requests.at(-1).messages, [task])
  state.cfg.tools = { computer: true }
  await run(history)
  assert.equal(state.requests.at(-1).messages, history)
  state.cfg.tools.computer = false
  for (const preset of ['standard', 'custom', 'work']) {
    state.preset = preset
    await run(history)
    assert.equal(state.requests.at(-1).messages, history)
  }
  state.preset = 'colibri-mode'
  state.route = { ...route, provider: 'other' }
  await run(history)
  assert.equal(state.requests.at(-1).messages, history)
})
test('3.0.4 Auto keeps user constraints outside the model-generated portion', async () => {
  const { run, state } = fixture(16384, 'auto')
  const out = await run([text('user', 'CORAL-83 purple'), ptc, text('assistant', prose)])
  assert.equal(state.requests.length, 1)
  assert.ok(!JSON.stringify(state.requests[0]).includes('cua_run_code'))
  assert.match(out.summary[0].text, /CORAL-83 purple/)
  assert.doesNotMatch(out.summary[0].text, /cua_run_code/)
})
test('compact labels retain referenced rows, tool IDs, errors and exact paths', () => {
  const log = 'data'.repeat(100)
  const rows = prepare([
    ['user', 'ask'],
    ['result read a', log],
    ['result read b', log],
    ['ERROR read c', log],
    ['runtime', 'Current working directory: "/one two".'],
    ['runtime', '[= #5]'],
  ])
  const out = notes(rows).text
  for (const s of [
    'user\nask',
    '#2 result read a',
    'result read b\n[= #2]',
    'ERROR read c\n' + log,
    '#5 cwd "/one two"',
    '[= #5]',
  ])
    assert.ok(out.includes(s))
  assert.ok(!out.includes('#1 user'))
})

test('local checkpoint after explicit transfer uses new route without waking previous engine', async () => {
  const { run, state } = fixture(8192, 'local', {
    local: (p) => ['ollama-local', 'colibri-local'].includes(p),
    destination: () => route,
  })
  state.answered = { provider: 'ollama-local', model: 'previous' }
  const result = await run(written())
  assert.match(result.summary[0].text, /Keep the green theme/)
  assert.equal(state.requests.length, 0)
})
