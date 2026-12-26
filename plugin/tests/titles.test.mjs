import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bind } from '../mode.js'

function setup(t) {
  const handlers = {}
  const session = { id: 'local', header: {}, preset: 'colibri-mode', provider: 'colibri-local' }
  const agent = { session, ctx: session, model: { current: () => session } }
  const titles = {
    get: (s) => s.title,
    rename(s, title) {
      return (s.title = { title, eventSeq: (s.title?.eventSeq || 0) + 1, source: { kind: 'user' } })
    },
  }
  const services = { agents: new Map([[session.id, agent]]), sessionTitle: titles }
  bind(
    {
      on: (k, fn) => (handlers[k] = fn),
      effect: (fn) => t.after(fn()),
      get: (name) => services[name],
      agentPresets: { presetForSession: (s) => s.preset, composedPreset: (s) => s.override || s.preset },
    },
    { cfg: {} },
  )
  function send(kind = 'user', seq = 1) {
    handlers['session/event'](session, {
      type: 'user/message',
      seq,
      data: { source: { kind }, content: 'web HTML private' },
    })
  }
  return {
    session,
    send,
    rename: (title) => titles.rename(session, title),
  }
}
test('manual placeholder pins once after dispatch and survives further turns', async (t) => {
  const { session, send, rename } = setup(t)
  send()
  assert.equal(session.title, undefined)
  await Promise.resolve()
  assert.equal(session.title.title, 'Untitled')
  rename('My project')
  send('user', 2)
  await Promise.resolve()
  assert.equal(session.title.title, 'My project')
  assert.equal(session.title.eventSeq, 2)
})
test('concurrent native rename wins over queued placeholder', async (t) => {
  const { session, send, rename } = setup(t)
  send()
  rename('Scelto da me')
  await Promise.resolve()
  assert.equal(session.title.title, 'Scelto da me')
})
test('only fallback matching this message can be replaced', async (t) => {
  const { session, send } = setup(t)
  session.title = { source: { kind: 'fallback' }, messageSeqs: [1], title: 'old' }
  send('user', 2)
  await Promise.resolve()
  assert.equal(session.title.title, 'old')
  send()
  await Promise.resolve()
  assert.equal(session.title.title, 'Untitled')
})
test('no title for foreign sessions, tools, seeded chats, subagents or mode changes during dispatch', async (t) => {
  const { session, send } = setup(t)
  send('tool')
  for (const patch of [
    { provider: 'other' },
    { preset: 'standard' },
    { override: 'plan' },
    { header: { isSeeded: true } },
    { header: { origin: 'subagent' } },
  ]) {
    const original = { ...session }
    Object.assign(session, patch)
    send()
    Object.assign(session, original, { override: undefined })
  }
  await Promise.resolve()
  assert.equal(session.title, undefined)
  send()
  session.preset = 'other'
  await Promise.resolve()
  assert.equal(session.title, undefined)
})
test('native service can become available after dispatch of a long first message', async (t) => {
  const handlers = {}
  const session = { id: 'test', header: {}, requestHeader: () => ({ config: { provider: 'colibri-local' } }) }
  const agent = { session }
  let title = { title: 'Excerpt', source: { kind: 'fallback' }, messageSeqs: [27] }
  const services = { agents: new Map([[session.id, agent]]) }
  bind(
    {
      on: (k, f) => (handlers[k] = f),
      effect: (fn) => t.after(fn()),
      agentPresets: { presetForSession: () => 'colibri-mode' },
    },
    { cfg: {} },
    undefined,
    undefined,
    () => services,
  )
  handlers['session/event'](session, {
    type: 'user/message',
    seq: 27,
    data: { source: { kind: 'user' }, content: 'test '.repeat(4000) },
  })
  await Promise.resolve()
  services.sessionTitle = {
    get: () => title,
    rename: (s, name) => {
      title = { title: name, source: { kind: 'user' } }
    },
  }
  handlers['session/event'](session, { type: 'session/title', data: title })
  await Promise.resolve()
  assert.equal(title.title, 'Untitled')
})
