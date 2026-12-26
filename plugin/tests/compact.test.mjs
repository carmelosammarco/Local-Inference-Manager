import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compactRuntime, runtimeTracker } from '../compact.js'
import { prepare } from '../transport.js'
const key = 'ephemeral'
const session = {}
const line = 'Current working directory: "/test".'
const note =
  '<system-reminder>\nThe following information describes your current session:\n\n' +
  line +
  '\n</system-reminder>'
const question = 'Explain the project ⚡'
const user = (text) => ({ role: 'user', content: [{ type: 'text', text }] })
const source = {
  kind: 'runtime-context',
  form: 'snapshot',
  sections: [{ name: 'working-directory:current', text: line }],
}
function fixture(src = source) {
  const tracker = runtimeTracker(key)
  tracker.accept(session, { ...user(question), source: { kind: 'user' } })
  tracker.accept(session, { ...user(note), source: src })
  const history = [
    { role: 'system', content: 'Respect project instructions.' },
    user(question),
    user(note),
    { role: 'assistant', content: 'Answer A' },
    user('Follow-up B'),
  ]
  return {
    tracker,
    history,
    job: {
      marked: true,
      path: '/v1/chat/completions',
      runtimeProof: tracker.header(session),
      body: { messages: history },
      raw: Buffer.from('raw'),
    },
  }
}
test('compact directory preserves explicit question, instructions, prior reply and follow-up', () => {
  const { job, history, tracker } = fixture()
  const original = structuredClone(history)
  compactRuntime(job, key)
  assert.equal(job.body.messages[1].content, '[cwd: "/test"]\n\n' + question)
  assert.deepEqual(job.body.messages.slice(2), history.slice(3))
  assert.equal(job.body.messages[0], history[0])
  assert.deepEqual(history, original)
  assert.equal(job.raw, null)
  assert.ok(job.runtimeSaved > 0)
  assert.equal(tracker.header({}), '')
  assert.match(job.runtimeProof, /^[a-f0-9]{32}$/)
  tracker.clear(session)
  assert.equal(tracker.header(session), '')
})
test('unverified sources, titles, other routes and wrong keys never change history', () => {
  for (const src of [
    { kind: 'user' },
    { ...source, form: 'delta' },
    { ...source, sections: [] },
    { ...source, sections: [...source.sections, {}] },
  ]) {
    const { job, history } = fixture(src)
    compactRuntime(job, key)
    assert.equal(job.body.messages, history)
  }
  for (const change of [
    { marked: false },
    { title: true },
    { path: '/v1/completions' },
    { runtimeProof: 'a'.repeat(32) },
    {},
  ]) {
    const { job, history } = fixture()
    compactRuntime(Object.assign(job, change), Object.keys(change).length ? key : 'other')
    assert.equal(job.body.messages, history)
  }
})
test('ambiguity, changed messages, attachments and metadata bypass compacting', () => {
  for (const update of [
    (a) => a.push(user(question), user(note)),
    (a) => (a[1].name = 'other'),
    (a) => a[1].content.push({ type: 'image' }),
    (a) => (a[2].content[0].text += 'more'),
    (a) => (a[1] = user('edited')),
  ]) {
    const { job, history } = fixture()
    update(history)
    compactRuntime(job, key)
    assert.equal(job.body.messages, history)
  }
})
test('same initial prompt across follow-ups even with all tools disabled', () => {
  const { job, history } = fixture()
  const first = { ...job, body: { messages: history.slice(0, 3) } }
  for (const turn of [first, job]) {
    turn.body.tools = [{ type: 'function', function: { name: 'read' } }]
    turn.body.functions = [{ name: 'bash' }]
    turn.body.tool_choice = 'auto'
    turn.body.parallel_tool_calls = true
    prepare(
      turn,
      { tools: { read: false, write: false, edit: false }, noThinking: true },
      { path: 'future', efforts: ['none'] },
    )
    compactRuntime(turn, key)
    for (const name of ['tools', 'functions', 'tool_choice', 'parallel_tool_calls'])
      assert.ok(!(name in turn.body))
    assert.equal(turn.body.enable_thinking, false)
  }
  assert.deepEqual(first.body.messages, job.body.messages.slice(0, 2))
})
test('collapse repeated authenticated cwd only across simple replies', () => {
  for (const tool of [false, true]) {
    const { job, history, tracker } = fixture()
    tracker.accept(session, { ...user('Follow-up B'), source: { kind: 'user' } })
    tracker.accept(session, { ...user(note), source })
    job.runtimeProof = tracker.header(session)
    if (tool) history[3].tool_calls = [{ id: 'work' }]
    history.push(user(note))
    compactRuntime(job, key)
    assert.equal(job.body.messages.at(-1).content, (tool ? '[cwd: "/test"]\n\n' : '') + 'Follow-up B')
    assert.equal(history.length, 6)
  }
})
test('5.0.3 · chat-only path cleanup does not shorten user content or tool history',()=>{
 for(const tools of [false,true]){
  const {job,history}=fixture()
  if(tools)history.push({role:'tool',content:'output',tool_call_id:'1'})
  prepare(job,{tools:{read:false,write:false,edit:false}},{})
  compactRuntime(job,key)
  assert.equal(job.body.messages[1].content,(tools?'[cwd: "/test"]\n\n':'')+question)
  assert.deepEqual(job.body.messages.slice(2),history.slice(3))
  assert.equal(job.raw,null)
 }
})
