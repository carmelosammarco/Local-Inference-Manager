import { isAbsolute, join } from 'node:path'
import { realpath } from 'node:fs/promises'
function assert(ok, msg) {
  if (!ok) throw Error(msg)
}
export function filename(value) {
  assert(
    typeof value === 'string' &&
      /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _.-]*\.[a-zA-Z0-9]{1,16}$/u.test(value) &&
      Buffer.byteLength(value) <= 200,
    'Use a simple name with extension, for example poem.md.',
  )
  return value
}
export async function visibleText(ctx, session, id, signal) {
  await ctx.sessions.flush(session)
  const file = await ctx.sessionPersistence.open(session.id, 'read')
  try {
    for (let end = session.seq; end > 0; ) {
      const start = Math.max(0, end - 128)
      const { events } = await file.read(start, end - start, { signal })
      const row = events.find((e) => e.type === 'assistant/message' && e.data.message.id === id)
      if (row) {
        const text = row.data.message.content
          .filter((c) => c.type === 'text')
          .map((c) => c.text)
          .join('')
        assert(
          text.trim() && Buffer.byteLength(text) <= 4 * 1024 * 1024,
          'Empty response or greater than 4 MiB.',
        )
        return text
      }
      end = start
    }
    throw Error('Answer not found in active session.')
  } finally {
    await file[Symbol.asyncDispose]()
  }
}
export async function exportReply(ctx, body, signal) {
  const { sessionId, messageId, op } = body
  assert(
    typeof sessionId === 'string' &&
      typeof messageId === 'string' &&
      sessionId.length <= 200 &&
      messageId.length <= 200,
    'Invalid session.',
  )
  const session = ctx.sessions.get(sessionId)
  const cwd = session?.header?.cwd
  assert(cwd && isAbsolute(cwd), 'Open the chat in the local project.')
  const root = await realpath(cwd)
  assert(ctx.fs.processPathFromHostPath(root) === root, 'Remote project not supported.')
  const policy = ctx.sandboxPolicy.resolve({ session, cwd })
  assert(policy && policy.mode !== 'read-only', 'Read-only project.')
  if (op === 'destination') return { root }
  const name = filename(body.filename)
  assert(root === body.root && op === 'export', 'Folder changed. Reopen the answer.')
  const text = await visibleText(ctx, session, messageId, signal)
  const base = await ctx.fs.resolve(root, { signal })
  const target = await ctx.fs.resolve(join(root, name), { signal })
  assert(ctx.fs.contains(base, target) && ctx.sessions.get(sessionId) === session, 'Invalid destination.')
  const current = ctx.sandboxPolicy.resolve({ session, cwd })
  assert(current && current.mode !== 'read-only', 'Read-only project.')
  try {
    await ctx.fs.writeText(target, text, { kind: 'createIfAbsent' }, signal, current)
  } catch {
    throw Error('Creation failed. Check the permissions or choose a free name.')
  }
  return { saved: name }
}
