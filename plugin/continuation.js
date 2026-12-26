import { Readable } from 'node:stream'
import { plainTurn } from './recovery.js'

const MAX_BYTES = 512 * 1024
const RESERVE = 128
const MAX_EXTRA = 2
export const instruction =
  'Continue the previous answer from the exact interruption, in the same language and format. Output only the missing suffix. Preserve spacing and numbering. Start with the next item if the last item is complete. Do not repeat text, reopen code blocks or add a preamble.'

export function eligible(job, cfg, metrics, profile) {
  const b = job.body
  return !!(
    cfg.autoContinue &&
    plainTurn(job, cfg) &&
    !profile?.ngen &&
    !b.tool_choice &&
    !b.function_call &&
    !b.parallel_tool_calls &&
    !b.enable_thinking &&
    !b.chat_template_kwargs?.enable_thinking &&
    [b.reasoning_effort, b.chat_template_kwargs?.reasoning_effort].every(
      (v) => v == null || v === 'none' || v === 'off',
    ) &&
    (!b.stream || b.stream_options?.include_usage === true) &&
    (!b.context_compaction || b.context_compaction === 'off' || job.autoCompact) &&
    Number.isSafeInteger(job.sentOutput) &&
    job.sentOutput >= 32 &&
    Number.isSafeInteger(metrics?.context) &&
    metrics.context > RESERVE &&
    Number.isSafeInteger(metrics.maxOutput) &&
    metrics.maxOutput >= 32
  )
}

// Keep the original template input and slot. The additional messages are private
// to this inference. Never ask the engine to summarize or discard the prefix.
export function plan(job, metrics, usage, text) {
  const p = usage?.prompt_tokens,
    c = usage?.completion_tokens
  if (
    !Number.isSafeInteger(p) ||
    p < 1 ||
    !Number.isSafeInteger(c) ||
    c < 1 ||
    c > job.sentOutput ||
    usage.completion_tokens_details?.reasoning_tokens > 0
  )
    return 'usage'
  if (!text.trim() || Buffer.byteLength(text) > MAX_BYTES) return 'size'
  const room = metrics.context - p - c - RESERVE
  if (room < 128) return 'space'
  const cap = Math.min(4096, metrics.maxOutput, room)
  const b = job.body
  const key = b.max_completion_tokens != null ? 'max_completion_tokens' : 'max_tokens'
  const body = {
    ...b,
    [key]: cap,
    messages: [
      ...b.messages,
      { role: 'assistant', content: text },
      { role: 'user', content: continuationHint(text, cap) },
    ],
  }
  if (body.context_compaction !== 'off') delete body.context_compaction
  return { ...job, body, raw: null, sentOutput: cap }
}

// Drop only substantial, exact overlap. Keep whitespace, short repeated tokens
// and punctuation: these may be significant in a code fragment.
// Markdown fences close only with the same character and at least the opening length.
export function openFence(text) {
  let fence = ''
  for (const line of text.split(/\r?\n/)) {
    const m = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
    if (!m) continue
    if (!fence) {
      if (m[1][0] !== '`' || !m[2].includes('`')) fence = m[1]
    } else if (m[1][0] === fence[0] && m[1].length >= fence.length && !m[2].trim()) fence = ''
  }
  return fence
}
function fragment(previous, limit, fence) {
  if (fence && limit <= 128) {
    const line = previous.slice(previous.lastIndexOf('\n') + 1)
    if (line.trim().length >= 12 && line.length <= 48) return line
    return Array.from(previous.slice(-64)).slice(-32).join('')
  }
  // Keep a useful exact overlap, but avoid consuming half a short continuation.
  return Array.from(previous.slice(-64))
    .slice(limit <= 128 ? -24 : -48)
    .join('')
}
export function continuationHint(previous, limit = Infinity) {
  const fence = openFence(previous)
  const format = fence
    ? ' You are inside an open Markdown code block. Continue the code without reopening it. Preserve indentation and line breaks. When the code is complete, close the block with ' +
      fence.slice(0, 32) +
      ' on its own line.'
    : ''
  if (previous.length < 24 || (!fence && /\s$/.test(previous))) return instruction + format
  const anchor = fragment(previous, limit, fence)

  return (
    'Finish the interrupted answer in the same format. Repeat the fragment below verbatim at the start, then continue immediately where it ends. No preamble.' +
    format +
    ' Start exactly with:\n' +
    anchor
  )
}
export function suffix(previous, value, limit = Infinity) {
  if (!value.trim() || value === previous || (value.length >= 24 && previous.includes(value))) return ''
  if (limit <= 128) {
    const fence = openFence(previous)
    const anchor = fragment(previous, limit, fence)
    if (
      fence &&
      previous.length >= 24 &&
      anchor.length < 24 &&
      anchor.trim().length >= 12 &&
      value.startsWith(anchor)
    )
      return value.slice(anchor.length)
  }
  // The committed stream cannot be edited. Refuse ambiguous joins inside identifiers.
  const max = Math.min(2048, previous.length, value.length)
  for (let n = max; n >= 24; n--) if (previous.endsWith(value.slice(0, n))) return value.slice(n)
  // Some templates reopen a fenced answer before echoing the requested anchor.
  // Never strip a wrapper unless the exact suffix proves the join.
  const wrapper = /^[ \t\r\n]*(`{3,}|~{3,})([a-zA-Z0-9_+#.-]*)[ \t]*\r?\n/.exec(value)
  if (wrapper) {
    const fence = openFence(previous)
    if (fence) {
      const body = value.slice(wrapper[0].length)
      const anchor = fragment(previous, limit, fence)
      if (
        wrapper[1][0] === fence[0] &&
        (anchor.length >= 24 || anchor.trim().length >= 12) &&
        body.startsWith(anchor)
      )
        return body.slice(anchor.length)
      if (wrapper[2]) return ''
    }
  }
  if (value.length >= 64 && previous.includes(value.slice(0, 64))) return ''
  // Within code a cut can split a numbered string literal. Accept only the
  // next member of a verified series, with the original quote and separator.
  if (/^\d/.test(value) && openFence(previous)) {
    const partial = /(["'])([a-zA-Z_][\w.-]{0,63})$/.exec(previous)
    const close = /^([1-9]\d{0,8})(["'])([>,;:)\]}])/.exec(value)
    if (partial && close && partial[1] === close[2]) {
      const head = partial[0],
        tail = close[2] + close[3],
        number = Number(close[1])
      const before = previous.slice(-8192)
      const a = before.lastIndexOf(head + (number - 2) + tail)
      const b = before.lastIndexOf(head + (number - 1) + tail)
      if (number >= 2 && a >= 0 && b > a && !previous.includes(head + number + tail)) return value
    }
  }
  if (/[\p{Script=Latin}\d_]$/u.test(previous) && /^[\p{Script=Latin}\d_]/u.test(value)) return ''
  return value
}
function plain(delta) {
  return (
    delta &&
    (delta.role == null || delta.role === 'assistant') &&
    (delta.content == null || typeof delta.content === 'string') &&
    Object.keys(delta).every(
      (k) =>
        k === 'role' || k === 'content' || delta[k] == null || (k === 'reasoning_content' && delta[k] === ''),
    )
  )
}
function splitFrame(frame) {
  if (frame.startsWith(':')) return 'ping'
  if (!frame.startsWith('data:')) return null
  const raw = frame.slice(5).trim()
  if (raw === '[DONE]') return 'done'
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}
function validEvent(e) {
  return (
    !e?.error &&
    Array.isArray(e?.choices) &&
    e.choices.length <= 1 &&
    (e.choices.length === 0 ? !!e.usage : (e.choices[0]?.index ?? 0) === 0) &&
    !(e.usage?.completion_tokens_details?.reasoning_tokens > 0)
  )
}
const encode = (e) => 'data: ' + JSON.stringify(e) + '\n\n'

// Colibrì emits one data line per event. Reassemble incomplete UTF-8 frames.
// Oversized or unfamiliar frames disable continuation, never lose their bytes.
async function* frames(source, json) {
  let buf = Buffer.alloc(0)
  for await (const part of source) {
    const chunk = Buffer.isBuffer(part) ? part : Buffer.from(part)
    buf = buf.length ? Buffer.concat([buf, chunk]) : chunk
    if (!json) {
      let end
      while ((end = buf.indexOf('\n\n')) >= 0 || buf.includes('\r\n\r\n')) {
        const cr = buf.indexOf('\r\n\r\n')
        const size = cr >= 0 && (end < 0 || cr < end) ? cr + 4 : end + 2
        const bytes = buf.subarray(0, size)
        buf = buf.subarray(size)
        yield [bytes, splitFrame(bytes.toString())]
      }
    }
    if (buf.length > MAX_BYTES) {
      yield [buf, null]
      buf = Buffer.alloc(0)
    }
  }
  if (buf.length) {
    let event = null
    if (json)
      try {
        event = JSON.parse(buf.toString())
      } catch {}
    yield [buf, event]
  }
}

async function* chain(source, json, job, metrics, timing, send) {
  const first = { text: '', held: [], usage: null, finish: null, done: false }
  let disabled = false,
    heldSize = 0
  for await (const [raw, e] of frames(source, json)) {
    if (disabled) {
      yield raw
      continue
    }
    const choice = e?.choices?.[0]
    const delta = json ? choice?.message : choice?.delta
    if (e === 'ping' && !first.finish) {
      yield raw
      continue
    }
    if (e === 'done' && first.finish && !first.done) {
      first.done = true
    } else if (
      first.done ||
      !validEvent(e) ||
      (choice && (!plain(delta) || first.finish)) ||
      (json && !choice) ||
      (!choice && !first.finish) ||
      (choice?.finish_reason && choice.finish_reason !== 'length')
    ) {
      disabled = true
    } else {
      if (e.usage) first.usage = e.usage
      if (choice) {
        first.base ??= e
        first.text += delta.content || ''
        if (first.text.length > MAX_BYTES) disabled = true
        if (choice.finish_reason === 'length') {
          first.finish = e
          if (json) first.done = true
          else if (delta.content) disabled = true
        }
      }
    }
    if (first.finish && (heldSize += raw.length) > MAX_BYTES) disabled = true
    if (disabled) {
      yield* first.held
      first.held = []
      first.text = ''
      yield raw
    } else if (first.finish) first.held.push(raw)
    else yield raw
  }
  if (disabled || !first.done || !first.finish) {
    yield* first.held
    return
  }
  function cached(u) {
    const count = u?.prompt_tokens_details?.cached_tokens
    return Number.isSafeInteger(count) && count >= 0 && count <= u.prompt_tokens ? count : undefined
  }
  let cacheTotal = cached(first.usage)
  let current = job,
    usage = first.usage,
    text = first.text,
    reason = 'length',
    tokens = usage?.completion_tokens
  const base = first.base
  const frame = (delta, finish_reason = null) =>
    encode({ ...base, usage: null, choices: [{ index: 0, delta, finish_reason }] })
  for (let i = 0; i < MAX_EXTRA; i++) {
    job.signal.throwIfAborted()
    const next = plan(current, metrics, usage, text)
    if (typeof next === 'string') {
      timing.resumeStatus = next
      break
    }
    timing.resumeAttempts = i + 1
    let response,
      added = '',
      end = null,
      done = false,
      nextUsage,
      emitted = false,
      rawText = ''
    try {
      response = await send(next)
      const type = response.headers['content-type'] || ''
      if (
        response.statusCode !== 200 ||
        response.headers['content-encoding'] ||
        response.headers['x-colibri-compacted-messages'] > 0 ||
        !(json ? /^application\/json/i : /^text\/event-stream/i).test(type)
      )
        throw Error('transport')
      for await (const [, e] of frames(response, json)) {
        job.signal.throwIfAborted()
        if (e === 'ping') {
          if (!json) yield ': keepalive\n\n'
          continue
        }
        if (e === 'done' && end && !done) {
          done = true
          continue
        }
        if (done || !validEvent(e)) throw Error('format')
        if (e.usage) nextUsage = e.usage
        const c = e.choices[0]
        if (!c) {
          if (!end) throw Error('format')
          continue
        }
        const d = json ? c.message : c.delta
        if (end || !plain(d)) throw Error('format')
        if (c.finish_reason != null) {
          if (!['length', 'stop'].includes(c.finish_reason)) throw Error('format')
          end = c.finish_reason
          if (json) done = true
        }
        const piece = d.content || ''
        if (!piece) continue
        rawText += piece
        if (rawText.length > MAX_BYTES) throw Error('size')
        if (!json) {
          if (!emitted && (rawText.length < 128 || (rawText.length < 2048 && text.includes(rawText))))
            continue
          const tail = emitted ? piece : suffix(text, rawText, next.sentOutput)
          if (!emitted && !tail.trim()) {
            throw Error('repeat')
          }
          if (tail) {
            added += tail
            emitted = true
            yield frame({ content: tail })
          }
        }
      }
      if (!done || !end) throw Error('format')
      if (!emitted) added = suffix(text, rawText, next.sentOutput)
      if (
        !added.trim() ||
        (/^\s*(?:```|~~~)[a-zA-Z0-9_+#.-]*\s*$/.test(added) && !text.includes(added.trim().slice(0, 3)))
      )
        throw Error('repeat')
      const count = nextUsage?.completion_tokens
      if (
        !Number.isSafeInteger(count) ||
        count < 1 ||
        count > next.sentOutput ||
        !Number.isSafeInteger(nextUsage.prompt_tokens) ||
        nextUsage.prompt_tokens < 1
      )
        throw Error('usage')
      if (!json && !emitted) yield frame({ content: added })
      const cache = cached(nextUsage)
      cacheTotal = cacheTotal != null && cache != null ? cacheTotal + cache : undefined
      tokens += count
      timing.resumeInput = (timing.resumeInput || 0) + nextUsage.prompt_tokens
      timing.resumeOutput = (timing.resumeOutput || 0) + count
      timing.resumed = i + 1
      timing.resumeStatus = end === 'stop' ? 'done' : 'limit'
      text += added
      reason = end
      if (end === 'stop') break
      // Keep the full visible answer, never replay the private restart prompts.
      current = { ...job, sentOutput: next.sentOutput }
      usage = nextUsage
    } catch (error) {
      job.signal.throwIfAborted()
      timing.resumeStatus = ['repeat', 'size', 'usage'].includes(error.message) ? error.message : 'error'
      if (emitted) timing.partialResume = true
      break
    } finally {
      response?.destroy()
    }
  }
  if (!timing.resumed) {
    yield* first.held
    return
  }
  const combined = {
    prompt_tokens: first.usage.prompt_tokens + timing.resumeInput,
    completion_tokens: tokens,
    total_tokens: first.usage.prompt_tokens + timing.resumeInput + tokens,
  }
  if (cacheTotal != null) {
    combined.prompt_tokens_details = { cached_tokens: cacheTotal }
    timing.resumeCached = cacheTotal
  }
  if (json) {
    const c = base.choices[0]
    yield JSON.stringify({
      ...base,
      usage: combined,
      choices: [{ ...c, finish_reason: reason, message: { ...c.message, content: text } }],
    })
  } else {
    yield frame({}, reason)
    yield encode({ ...base, choices: [], usage: combined })
    yield 'data: [DONE]\n\n'
  }
}

export function continueResponse(source, json, job, metrics, timing, send) {
  return Readable.from(chain(source, json, job, metrics, timing, send), {
    objectMode: false,
    signal: job.signal,
  })
}
