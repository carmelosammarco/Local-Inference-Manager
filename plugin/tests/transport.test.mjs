import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { buffer } from 'node:stream/consumers'
import { prepare, observe } from '../transport.js'
import { metrics, normalize, mask } from '../mode.js'
const tool = (name) => ({ type: 'function', function: { name } })
const cfg = { noThinking: true, tools: normalize({ read: false, write: false, edit: false }) }
const model = { id: 'future-model', path: '/new', efforts: ['none', 'high'] }
const make = (body = {}, marked = true) => ({
  body: {
    model: model.id,
    tools: [tool('cua_run_code'), tool('read'), tool('extra')],
    messages: [{ role: 'system', content: 'unchanged' }],
    ...body,
  },
  marked,
  path: '/v1/chat/completions',
  raw: Buffer.from('original'),
})
test('unmarked and non-chat requests unchanged', () => {
  for (const j of [make({}, false), { ...make(), path: '/v1/completions' }]) {
    const original = JSON.stringify(j)
    prepare(j, cfg, model)
    assert.equal(JSON.stringify(j), original)
  }
})
test('chat only, no stale tool settings or injected reasoning', () => {
  const j = make({ tool_choice: 'auto', parallel_tool_calls: true })
  prepare(j, cfg, model)
  assert.equal(j.raw, null)
  assert.equal(j.originalCount, 3)
  assert.deepEqual(j.body, {
    messages: [{ role: 'system', content: 'unchanged' }],
    model: model.id,
    reasoning_effort: 'none',
    enable_thinking: false,
  })
})
test('unknown templates and explicit controls', () => {
  for (const efforts of [undefined, [], ['high']]) {
    const j = make()
    prepare(j, cfg, { ...model, efforts })
    assert.equal(j.body.reasoning_effort, undefined)
    assert.equal(j.body.tools, undefined)
  }
  for (const values of [
    { enable_thinking: true },
    { reasoning_effort: 'high' },
    { chat_template_kwargs: { enable_thinking: true } },
  ]) {
    const j = make(values)
    prepare(j, cfg, model)
    assert.deepEqual(j.body, { messages: make().body.messages, model: model.id, ...values })
  }
})
test('all groups follow toggles with stable definition order and history preserved', () => {
  for (const [k, name] of Object.entries({
    read: 'read',
    write: 'write',
    edit: 'edit',
    terminal: 'bash',
    search: 'grep',
    computer: 'cua_run_code',
    composio: 'composio_search',
    codex: 'subagent_codex',
  })) {
    const history = [
      { role: 'assistant', tool_calls: [{ id: 'one' }] },
      { role: 'tool', tool_call_id: 'one', content: 'ok' },
    ]
    const j = make({ tools: [tool('other'), tool(name)], messages: history })
    prepare(j, { tools: { ...cfg.tools, [k]: true } }, model)
    assert.deepEqual(j.body.tools, [tool(name)])
    assert.equal(j.body.messages, history)
  }
})
test('explicitly required disabled tool rejected', () => {
  for (const choice of ['required', tool('cua_run_code')])
    assert.throws(() => prepare(make({ tool_choice: choice }), cfg, model), { status: 400 })
})
test('direct CUA registration fallback', () => {
  const tools = {
    getAll: () => [{ name: 'read' }, { name: 'cua_run_code' }],
    restrict: ({ allow }) => {
      if (allow.includes('cua_run_code')) throw Error('direct tool')
      assert.deepEqual(allow, ['read'])
      return () => {}
    },
  }
  assert.equal(mask(tools, {}, normalize({ computer: true })).count, 1)
})
test('stream response unchanged even with fragmented UTF8, reasoning and usage', async () => {
  const timing = { send: performance.now() }
  const data = Buffer.from(
    'data: {"choices":[{"delta":{"reasoning_content":"è"}}]}\r\n\r\ndata: {"choices":[{"delta":{"content":"OK"}}]}\n\ndata: {"usage":{"prompt_tokens":15,"completion_tokens":4}}\n\ndata: [DONE]\n\n',
  )
  const out = await buffer(Readable.from([...data].map((v) => Buffer.from([v]))).pipe(observe(timing)))
  assert.deepEqual(out, data)
  assert.equal(timing.reasoning, true)
  assert.ok(timing.text >= timing.send)
  assert.equal(timing.input, 15)
  assert.equal(timing.output, 4)
})
test('first event and first text are distinct', () => {
  const m = metrics(),
    s = {}
  m.accept(s, {
    type: 'request/header',
    data: { header: { tools: [{}], config: { provider: 'colibri-local', model: 'other' } } },
  })
  m.accept(s, { type: 'step/start', time: 200 })
  m.accept(s, {
    type: 'assistant/message',
    time: 800,
    data: {
      stream: [
        { type: 'chunk', chunk: { type: 'block-start', blockType: 'reasoning' }, time: 250 },
        { type: 'text-chunks', time0: 770 },
      ],
    },
  })
  const r = m.recent[0]
  assert.equal(r.first, 50)
  assert.equal(r.firstText, 570)
  assert.equal(r.reasoning, true)
})
test('native end marker only with verified single-text template, no tools or explicit options', () => {
  const template = { ...model, textBoundary: true }
  const messages = [{ role: 'user', content: 'hi' }]
  const j = make({ messages })
  prepare(j, cfg, template)
  assert.deepEqual(j.body.stop, ['<|end_message|>'])
  for (const options of [
    { messages, stop: 'mine' },
    { messages, reasoning_effort: 'high' },
    { messages, response_format: { type: 'json_object' } },
    { messages: [{ role: 'assistant', content: 'partial' }] },
    { messages: [{ role: 'user', content: [{ type: 'image_url' }] }] },
  ]) {
    const job = make(options)
    prepare(job, cfg, template)
    assert.equal(job.body.stop, options.stop)
  }
  const withTools = make({ messages })
  prepare(withTools, { ...cfg, tools: { read: true } }, template)
  assert.equal(withTools.body.stop, undefined)
})
test('legacy definitions and forced calls use the same permission gate', () => {
  const j = make({
    tools: [],
    functions: [{ name: 'read' }, { name: 'bash' }],
    function_call: { name: 'read' },
  })
  prepare(j, { tools: { read: true } }, model)
  assert.deepEqual(j.body.tools, [tool('read')])
  assert.deepEqual(j.body.tool_choice, tool('read'))
  assert.equal(j.body.functions, undefined)
  assert.equal(j.body.function_call, undefined)
  for (const choice of [{ function_call: { name: 'bash' } }, { tool_choice: { name: 'bash' } }]) {
    assert.throws(() => prepare(make({ tools: [], functions: [{ name: 'bash' }], ...choice }), cfg, model), {
      status: 400,
    })
  }
  for (const values of [
    { tools: [tool('bash')], functions: [{ name: 'read' }] },
    { tool_choice: 'none', strict_tool_calls: true },
  ]) {
    const job = make(values)
    prepare(job, { tools: { read: true } }, model)
    for (const key of ['tools', 'functions', 'strict_tool_calls', 'tool_choice'])
      assert.ok(!(key in job.body))
  }
})
test('every tool combination including legacy functions and future models', () => {
  const groups = {
    read: ['read'],
    write: ['write'],
    edit: ['edit'],
    terminal: ['pwsh', 'bash'],
    computer: ['cua_run_code', 'load_workspace_dependencies'],
    search: ['glob', 'grep'],
    composio: ['composio_run'],
    codex: ['subagent_codex'],
  }
  const all = [...Object.values(groups).flat(), 'future_tool']
  for (let mask = 0; mask < 256; mask++) {
    const flags = Object.fromEntries(Object.keys(groups).map((k, i) => [k, !!(mask & (1 << i))]))
    const expected = Object.entries(groups)
      .flatMap(([k, names]) => (flags[k] ? names : []))
      .map(tool)
    for (const payload of [
      { tools: all.map(tool) },
      { tools: [], functions: all.map((name) => ({ name })) },
    ]) {
      const job = make(payload)
      prepare(job, { tools: flags }, model)
      assert.deepEqual(job.body.tools ?? [], expected)
    }
  }
})
test('no text boundary with tool history, structured data or preserved reasoning', () => {
  const user = { role: 'user', content: 'More' }
  for (const opts of [
    { logprobs: true },
    { grammar: 'x' },
    { preserve_thinking: true },
    { chat_template_kwargs: { preserve_thinking: true } },
    { messages: [{ role: 'tool', content: 'x' }, user] },
    { messages: [{ role: 'assistant', content: '', tool_calls: [{}] }, user] },
  ]) {
    const j = make({ messages: [user], ...opts })
    prepare(j, cfg, { ...model, textBoundary: true })
    assert.equal(j.boundary, undefined)
    assert.equal(j.body.stop, undefined)
  }
})
test('per-model effort and global off respect capabilities', () => {
  for (const effort of ['none', 'minimal', 'low', 'medium', 'high', 'xhigh']) {
    const m = { ...model, efforts: ['none', effort] }
    for (const noThinking of [true, false]) {
      const j = make()
      prepare(j, { noThinking, efforts: { [m.path]: effort } }, m)
      assert.equal(j.body.reasoning_effort, noThinking ? 'none' : effort)
    }
  }
})
test('JSON telemetry, bounded inspection and UTF8 pass-through', async () => {
  for (const size of [80, 300000]) {
    const data = Buffer.from(
      JSON.stringify(
        {
          choices: [{ message: { content: 'è'.repeat(size) }, finish_reason: 'length' }],
          usage: { completion_tokens: 10, completion_tokens_details: { reasoning_tokens: 2 } },
        },
        null,
        2,
      ),
    )
    const t = {}
    assert.deepEqual(
      await buffer(Readable.from([data.subarray(0, 37), data.subarray(37)]).pipe(observe(t, true))),
      data,
    )
    assert.equal(t.text, undefined)
    if (size > 262144) assert.equal(t.incomplete, true)
    else {
      assert.equal(t.finish, 'length')
      assert.equal(t.reasoning, true)
      assert.equal(t.output, 10)
    }
  }
})
test('last visible chunk and finish are independent of usage and DONE', async () => {
  const data = Buffer.from(
    [
      'null',
      '{"choices":[{"delta":{"content":"A"}}]}',
      '{"choices":[{"delta":{"content":"B"}}]}',
      '{"choices":[{"delta":{},"finish_reason":"stop"}]}',
      '{"usage":{"completion_tokens":3}}',
      '[DONE]',
    ]
      .map((v) => 'data: ' + v + '\n\n')
      .join(''),
  )
  const t = {}
  assert.deepEqual(await buffer(Readable.from([data]).pipe(observe(t))), data)
  assert.ok(t.lastText >= t.text)
  assert.equal(t.finish, 'stop')
  assert.equal(t.output, 3)
})
