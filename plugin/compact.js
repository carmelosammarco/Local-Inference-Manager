import { createHmac } from 'node:crypto'

export const ptcNotice =
  '<system-reminder>\nThis session has a fresh persistent PTC environment for `cua_run_code`. Recreate variables and object handles before using them. Check files and completed external actions before repeating work.\n</system-reminder>'
export function isNotice(message) {
  return message?.role === 'user' && singleText(message.content) === ptcNotice
}

function singleText(content) {
  if (typeof content === 'string') return content
  if (
    Array.isArray(content) &&
    content.length === 1 &&
    content[0]?.type === 'text' &&
    typeof content[0].text === 'string' &&
    Object.keys(content[0]).every((k) => k === 'type' || k === 'text')
  )
    return content[0].text
}

const head = '<system-reminder>\nThe following information describes your current session:\n\n'
const tail = '\n</system-reminder>'
function directory(text) {
  if (!text?.startsWith(head) || !text.endsWith(tail) || text.length > 8192) return
  const line = text.slice(head.length, -tail.length)
  const match = /^Current working directory: ("[^"\r\n]+")\.$/.exec(line)
  if (match) return { line, path: match[1] }
}
function proof(secret, user, reminder) {
  return createHmac('sha256', secret)
    .update('cwd-v1\0')
    .update(String(user.length))
    .update(':')
    .update(user)
    .update(reminder)
    .digest('hex')
    .slice(0, 32)
}

// Hold only a digest of a verified consecutive pair, never the chat or path.
export function runtimeTracker(secret) {
  const first = new WeakMap(),
    pairs = new WeakMap()
  return {
    accept(session, data) {
      const user = first.get(session)
      first.delete(session)
      const text = singleText(data?.content)
      if (!text || !secret) return
      if (data.source?.kind === 'user') {
        if (text.length <= 65536)
          first.set(
            session,
            createHmac('sha256', secret)
              .update('cwd-v1\0')
              .update(String(text.length))
              .update(':')
              .update(text),
          )
        return
      }
      const src = data.source
      if (!user || src?.kind !== 'runtime-context' || src.form !== 'snapshot') return
      const dir = directory(text)
      if (
        !dir ||
        src.sections?.length !== 1 ||
        src.sections[0]?.name !== 'working-directory:current' ||
        src.sections[0]?.text !== dir.line
      )
        return
      const hashes = pairs.get(session) ?? new Set()
      if (hashes.size < 32) hashes.add(user.update(text).digest('hex').slice(0, 32))
      pairs.set(session, hashes)
    },
    header(session) {
      return [...(pairs.get(session) ?? [])].join(',')
    },
    clear(session) {
      first.delete(session)
      pairs.delete(session)
    },
  }
}

// Never promote user content to system. Preserve the actual question and all
// messages other than the authenticated directory-only reminder.
export function compactRuntime(job, secret) {
  const msgs = job.body.messages
  if (
    !job.marked ||
    job.title ||
    job.path !== '/v1/chat/completions' ||
    !Array.isArray(msgs) ||
    !secret ||
    !job.runtimeProof ||
    !/^[a-f0-9]{32}(,[a-f0-9]{32}){0,31}$/.test(job.runtimeProof)
  )
    return
  const hashes = new Set(job.runtimeProof.split(','))
  const matches = new Map()
  for (let i = 1; i < msgs.length; i++) {
    const a = msgs[i - 1],
      b = msgs[i]
    if (a?.role !== 'user' || b?.role !== 'user') continue
    const text = singleText(b.content),
      dir = directory(text)
    if (!dir || [a, b].some((m) => Object.keys(m).some((k) => k !== 'role' && k !== 'content'))) continue
    const user = singleText(a.content)
    if (!user || user.length > 65536) continue
    const key = proof(secret, user, text)
    if (!hashes.has(key)) continue
    matches.set(key, matches.has(key) ? null : { i, user, dir, text })
  }
  const pairs = [...matches.values()].filter(Boolean).sort((a, b) => b.i - a.i)
  if (!pairs.length) return
  // Never discard ambiguous pairs, tool history or user-authored path text.
  const omitPath = job.plainChat && !job.body.tools?.length && !job.body.functions?.length &&
    msgs.every(m => m && ['user','assistant','system','developer'].includes(m.role) && !m.tool_calls && !m.function_call)
  const out = msgs.slice()
  for (const [index, { i, user, dir, text }] of pairs.entries()) {
    const prior = pairs[index + 1]
    if (prior && prior.i >= i - 1) return
    const repeated =
      prior?.dir.path === dir.path &&
      msgs
        .slice(prior.i + 1, i - 1)
        .every((m) => m?.role === 'assistant' && !m.tool_calls && !m.function_call)
    if (omitPath) job.runtimeRemoved = (job.runtimeRemoved || 0) + 1
    const pre = omitPath || repeated ? '' : '[cwd: ' + dir.path + ']\n\n'
    out.splice(i - 1, 2, { role: 'user', content: pre + user })
    job.runtimeSaved = (job.runtimeSaved || 0) + text.length - pre.length
  }
  job.body.messages = out
  job.raw = null
}

// Prove a user question + a native selection event, never a substring.
function selectionKey(secret, question, notice) {
  return createHmac('sha256', secret)
    .update('selection-v1\0')
    .update(String(question.length))
    .update(':')
    .update(question)
    .update(notice)
    .digest('hex')
    .slice(0, 32)
}
export function selectionTracker(secret) {
  const turns = new WeakMap(),
    proofs = new WeakMap()
  return {
    accept(session, data) {
      const prev = turns.get(session)
      turns.delete(session)
      const text = singleText(data?.content),
        src = data?.source
      if (!secret || !text || text.length > 65536) return
      if (src?.kind === 'user') {
        // Keep only an irreversible digest between events.
        turns.set(
          session,
          createHmac('sha256', secret)
            .update('selection-v1\0')
            .update(String(text.length))
            .update(':')
            .update(text),
        )
        return
      }
      if (
        !prev ||
        src?.kind !== 'model-selection' ||
        src.form !== 'notice' ||
        typeof src.summary !== 'string' ||
        src.summary.length > 1024
      )
        return
      const ids = src.summary.split(' → ')
      if (ids.length !== 2 || ids.some((id) => !id || /[\r\n\[\]]/.test(id))) return
      if (
        text !==
        '[model changed: assistant turns above this point were generated by ' +
          ids[0] +
          '; the session continues with ' +
          ids[1] +
          ']'
      )
        return
      const set = proofs.get(session) ?? []
      if (set.length < 64) set.push(prev.update(text).digest('hex').slice(0, 32))
      proofs.set(session, set)
    },
    header(session) {
      return [...(proofs.get(session) ?? [])].join(',')
    },
    clear(session) {
      turns.delete(session)
      proofs.delete(session)
    },
  }
}
export function compactSelections(job, secret) {
  const list = job.body.messages,
    header = job.selectionProof
  if (
    !job.marked ||
    job.title ||
    job.path !== '/v1/chat/completions' ||
    !secret ||
    !Array.isArray(list) ||
    typeof header !== 'string' ||
    !/^[a-f0-9]{32}(,[a-f0-9]{32}){0,63}$/.test(header)
  )
    return
  // The same switch can occur several times. Count authenticated pairs
  // separately and keep the whole ambiguous group if any occurrence is unproven.
  const allowed = new Map(),
    found = new Map(),
    remove = new Set()
  for (const hash of header.split(',')) allowed.set(hash, (allowed.get(hash) || 0) + 1)
  const plain = (m) => m?.role === 'user' && Object.keys(m).every((k) => k === 'role' || k === 'content')
  for (let i = 0; i < list.length; i++) {
    const text = singleText(list[i]?.content)
    if (!text?.startsWith('[model changed:') || text.length > 1280) continue
    if (!found.has(text)) found.set(text, [])
    found.get(text).push(i)
  }
  for (const [text, indices] of found) {
    if (indices.length > 64) continue
    const counts = new Map()
    const valid = indices.every((i) => {
      if (!plain(list[i]) || !plain(list[i - 1])) return false
      const question = singleText(list[i - 1].content)
      if (!question?.trim() || question.length > 65536) return false
      const hash = selectionKey(secret, question, text)
      counts.set(hash, (counts.get(hash) || 0) + 1)
      return counts.get(hash) <= (allowed.get(hash) || 0)
    })
    if (valid && [...counts].every(([hash, n]) => allowed.get(hash) === n))
      for (const i of indices) remove.add(i)
  }
  if (!remove.size) return
  job.body.messages = list.filter((_, i) => !remove.has(i))
  job.selectionsRemoved = remove.size
  job.raw = null
}
