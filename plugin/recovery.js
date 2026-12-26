import { isAscii } from 'node:buffer'
import { Readable } from 'node:stream'

// Language-independent checks for an ordinary local text turn.
// Do not interpret explicit output contracts, tool history or model-specific formats.
export function plainTurn(job, cfg) {
  const b = job.body
  if (
    !job.marked ||
    job.title ||
    job.path !== '/v1/chat/completions' ||
    !cfg?.continuity ||
    !job.autoOutput ||
    job.outputCap != null ||
    (b.max_completion_tokens ?? b.max_tokens ?? Infinity) < 32 ||
    b.seed != null ||
    b.logit_bias != null ||
    b.prediction != null ||
    b.response_schema != null ||
    b.tools?.length ||
    b.functions?.length ||
    (b.stop != null && !job.boundary) ||
    b.audio ||
    b.modalities ||
    b.logprobs ||
    b.preserve_thinking ||
    b.chat_template_kwargs?.preserve_thinking ||
    b.response_format ||
    b.grammar ||
    b.json_schema ||
    b.continue_final_message ||
    b.add_generation_prompt === false ||
    (b.n != null && b.n !== 1) ||
    !Array.isArray(b.messages) ||
    !b.messages.length ||
    !b.messages.every(
      (m) =>
        m &&
        ['user', 'system', 'assistant', 'developer'].includes(m.role) &&
        !m.tool_calls?.length &&
        !m.function_call &&
        !m.audio &&
        !m.reasoning_content &&
        !m.reasoning &&
        (typeof m.content === 'string' ||
          (Array.isArray(m.content) &&
            m.content.every((p) => p?.type === 'text' && typeof p.text === 'string'))),
    )
  )
    return false
  return b.messages.at(-1).role === 'user'
}

export function candidate(job, cfg) {
  if (!cfg?.retryFence || !plainTurn(job, cfg)) return false
  const b = job.body
  if (b.temperature === 0 || b.top_p === 0 || b.top_k === 1) return false
  const last = b.messages.at(-1)
  if (last?.role !== 'user') return false
  const parts = typeof last.content === 'string' ? [last.content] : last.content.map((p) => p.text)
  // Never reinterpret literal delimiters supplied as input.
  return parts.some((t) => t.trim()) && !parts.some((t) => t.includes('```') || t.includes('~~~'))
}

// Inspect a bounded prefix. The original bytes go through unchanged unless a
// complete, successful, otherwise empty fence is confirmed. Never replay a tool.
export async function inspectStart(stream, json, ping = () => {}) {
  const parts = []
  const iter = stream[Symbol.asyncIterator]()
  let size = 0,
    text = '',
    pending = '',
    stopped = false,
    done = false
  function frame(line) {
    if (!line) return true
    if (!json && line.startsWith(':')) {
      ping()
      return true
    }
    if (!json && !line.startsWith('data:')) return false
    const raw = json ? line : line.slice(5).trim()
    if (done) return false
    if (raw === '[DONE]') return (done = stopped)
    let event
    try {
      event = JSON.parse(raw)
    } catch {
      return false
    }
    if (
      !Array.isArray(event?.choices) ||
      event.error ||
      event.choices.length > 1 ||
      event.usage?.completion_tokens_details?.reasoning_tokens > 0
    )
      return false
    const c = event.choices[0]
    if (!c) return !!event.usage
    const delta = json ? c.message : c.delta
    if (
      !json &&
      !stopped &&
      delta?.reasoning_content === '' &&
      Object.keys(delta).length === 1 &&
      c.finish_reason == null
    ) {
      ping()
      return true
    }
    if (
      stopped ||
      (c.index ?? 0) !== 0 ||
      !delta ||
      Object.keys(delta).some((k) => !['role', 'content'].includes(k) && delta[k] != null) ||
      (delta.content != null && typeof delta.content !== 'string')
    )
      return false
    text += delta.content || ''
    if (c.finish_reason != null) {
      if (c.finish_reason !== 'stop') return false
      stopped = true
    }
    const start = text.trim()
    return (
      !start || ['`', '``', '~', '~~'].includes(start) || /^(?:`{3}|~{3})[a-zA-Z0-9_+#.-]{0,24}$/.test(start)
    )
  }
  function replay() {
    return Readable.from(
      (async function* () {
        try {
          yield* parts
          for (;;) {
            const next = await iter.next()
            if (next.done) return
            yield next.value
          }
        } finally {
          stream.destroy()
        }
      })(),
      { objectMode: false },
    )
  }
  for (;;) {
    const next = await iter.next()
    if (next.done) break
    const buf = next.value
    parts.push(buf)
    size += buf.length
    if (size > 8192 || parts.length > 64 || !isAscii(buf)) return { stream: replay() }
    pending += buf.toString('ascii')
    if (json) continue
    let pos
    while ((pos = pending.indexOf('\n')) >= 0) {
      if (!frame(pending.slice(0, pos).trim())) return { stream: replay() }
      pending = pending.slice(pos + 1)
    }
  }
  if (pending.trim() && !frame(pending.trim())) return { stream: replay() }
  return {
    stream: replay(),
    cause: text.trim() ? 'fence' : 'empty',
    retry:
      stopped &&
      (json || done) &&
      (!text.trim() || /^(?:`{3}|~{3})[a-zA-Z0-9_+#.-]{0,24}$/.test(text.trim())),
  }
}
