import { leanTools } from './cache.js'
import { Transform } from 'node:stream'
import { StringDecoder } from 'node:string_decoder'
import { permitted, normalize, isNotice } from './mode.js'

// Harness can attach tools directly to an agent, bypassing inherited-tool masks.
// A scoped request can only lose definitions here. Never synthesize permissions.
export function prepare(job, cfg, model) {
  if (!job.marked || job.path !== '/v1/chat/completions') return
  const b = job.body
  const topP = cfg.profiles?.[model.path]?.tokenTopP
  if (!job.title && b.top_p == null && Number.isFinite(topP) && topP > 0 && topP <= 1) {
    b.top_p = topP
    job.raw = null
  }
  const flags = normalize(cfg.tools)
  job.plainChat = !Object.values(flags).some(Boolean)
  const names = permitted(flags)
  // Require the session's source tag AND one exact, standalone message.
  if (job.ptc && !flags.computer && Array.isArray(b.messages)) {
    const matches = b.messages.filter(isNotice)
    if (
      matches.length === 1 &&
      b.messages.some((m) => m?.role === 'user' && m !== matches[0]) &&
      Object.keys(matches[0]).every((k) => k === 'role' || k === 'content')
    ) {
      b.messages = b.messages.filter((m) => m !== matches[0])
      job.trimmed = true
      job.raw = null
    }
  }
  // Use the gateway's precedence. A filtered tools list must never reactivate
  // a second legacy functions list. Normalize before checking forced choices.
  const tools = Array.isArray(b.tools) ? b.tools : []
  const legacy = Array.isArray(b.functions) ? b.functions : []
  const incoming = tools.length ? tools : legacy.map((fn) => ({ type: 'function', function: fn }))
  const choice = b.tool_choice ?? b.function_call
  const retained =
    choice === 'none'
      ? []
      : incoming.filter(
          (t) => t?.type === 'function' && names(t.function?.name) && !Object.hasOwn(t.function, 'function'),
        )
  job.originalCount = tools.length + legacy.length
  let selected = choice
  if (choice != null && !['none', 'auto', 'required'].includes(choice)) {
    const forced = choice.function?.name ?? choice.name
    if (!retained.some((t) => t.function.name === forced))
      throw Object.assign(new Error('Function not available in Local Inference Manager.'), { status: 400 })
    selected = { type: 'function', function: { name: forced } }
  }
  if (choice === 'required' && !retained.length)
    throw Object.assign(new Error('The requested tool is disabled in Local Inference Manager.'), { status: 400 })
  if (
    ['tools', 'functions', 'function_call', 'tool_choice', 'parallel_tool_calls', 'strict_tool_calls'].some(
      (k) => k in b,
    )
  ) {
    delete b.functions
    delete b.function_call
    if (retained.length) {
      b.tools = cfg.leanTools ? leanTools(retained, job) : retained
      if (selected != null) b.tool_choice = selected
    } else {
      delete b.tools
      delete b.tool_choice
      delete b.parallel_tool_calls
      delete b.strict_tool_calls
    }
    job.raw = null
  }
  const explicit = ['enable_thinking', 'reasoning_effort'].some(
    (k) => b[k] != null || b.chat_template_kwargs?.[k] != null,
  )
  const effort = cfg.noThinking ? 'none' : cfg.efforts?.[model.path]
  if (!explicit && effort && model.efforts?.includes(effort)) {
    b.reasoning_effort = effort
    if (effort === 'none') {
      b.enable_thinking = false
      if (
        model.textBoundary &&
        !retained.length &&
        b.stop == null &&
        b.x_colibri_ignore_leading_stop == null &&
        !b.response_format &&
        !b.logprobs &&
        !b.grammar &&
        !b.audio &&
        !b.modalities &&
        !b.preserve_thinking &&
        !b.chat_template_kwargs?.preserve_thinking &&
        !b.continue_final_message &&
        b.add_generation_prompt !== false &&
        b.messages?.at(-1)?.role === 'user' &&
        b.messages.every(
          (m) =>
            ['system', 'developer', 'user', 'assistant'].includes(m?.role) &&
            !m.tool_calls?.length &&
            !m.function_call &&
            !m.reasoning_content &&
            !m.reasoning &&
            (typeof m.content === 'string' ||
              (Array.isArray(m.content) &&
                m.content.every((c) => c?.type === 'text' && typeof c.text === 'string'))),
        )
      ) {
        job.boundary = true
        b.stop = ['<|end_message|>']
        b.x_colibri_ignore_leading_stop = true
      }
    }
    job.raw = null
  }
}

// Observe SSE without buffering the response or keeping text in plugin state.
export function observe(timing, json = false, onText) {
  const decoder = new StringDecoder('utf8')
  let pending = '',
    overflow = false
  timing.reasoning = null
  function record(line) {
    if (!json && !line.startsWith('data:')) return
    const value = json ? line : line.slice(5).trim()
    if (!value || value === '[DONE]') return
    let event
    try {
      event = JSON.parse(value)
    } catch {
      return
    }
    if (!event || typeof event !== 'object') return
    const choice = event.choices?.[0]
    if (['stop', 'length', 'tool_calls', 'function_call', 'content_filter'].includes(choice?.finish_reason))
      timing.finish = choice.finish_reason
    const delta = choice?.delta || choice?.message
    if (delta) {
      timing.reasoning ??= false
      if (delta.reasoning_content || delta.reasoning || delta.reasoning_details?.length)
        timing.reasoning = true
      if (!json && typeof delta.content === 'string' && delta.content.length) {
        timing.lastText = performance.now()
        timing.text ??= timing.lastText
        onText?.(delta.content)
      }
    }
    const usage = event.usage
    const reasoning = usage?.completion_tokens_details?.reasoning_tokens
    if (reasoning > 0) timing.reasoning = true
    if (Number.isSafeInteger(reasoning) && reasoning >= 0 && reasoning <= usage.completion_tokens)
      timing.reasoningTokens = reasoning
    if (Number.isSafeInteger(usage?.prompt_tokens)) timing.input = usage.prompt_tokens
    const toolCount = usage?.prompt_tokens_details?.tool_tokens
    if (Number.isSafeInteger(toolCount) && toolCount >= 0 && toolCount <= timing.input)
      timing.toolTokens = toolCount
    if (Number.isSafeInteger(usage?.completion_tokens)) timing.output = usage.completion_tokens
    const cached =
      usage?.prompt_tokens_details?.cached_tokens ??
      usage?.input_tokens_details?.cached_tokens ??
      usage?.prompt_cache_hit_tokens ??
      usage?.cache_read_input_tokens
    if (Number.isSafeInteger(cached) && cached >= 0 && cached <= timing.input) timing.cached = cached
  }
  function consume(str) {
    if (json) {
      if (!overflow) pending += str
      if (pending.length > 262144) {
        overflow = timing.incomplete = true
        pending = ''
      }
      return
    }
    // No array/regexp per stream packet. An oversized line drops only its
    // telemetry, never its bytes nor the next event.
    let start = 0
    while (start < str.length) {
      const nl = str.indexOf('\n', start)
      const end = nl === -1 ? str.length : nl
      if (!overflow) {
        if (pending.length + end - start > 262144) {
          overflow = timing.incomplete = true
          pending = ''
        } else if (nl === -1) pending += str.slice(start)
        else record(pending + str.slice(start, end))
      }
      if (nl === -1) break
      pending = ''
      overflow = false
      start = nl + 1
    }
  }
  return new Transform({
    transform(buf, encoding, done) {
      consume(decoder.write(buf))
      done(null, buf)
    },
    flush(done) {
      consume(decoder.end() + '\n')
      if (json && !overflow) record(pending)
      done()
    },
  })
}

// Called only after model activation. The server counts the rendered input and
// enforces its own remaining context. Keep budgets already within the physical ceiling.
export function fitOutput(job, cfg, metrics) {
  if ((!job.marked && !job.checkpoint) || job.title || job.path !== '/v1/chat/completions') return
  const b = job.body
  // The backend can opt in via COLI_COMPACT even without a request field.
  if (
    cfg.strategy !== 'native' &&
    (metrics?.compaction || b.context_compaction === 'auto' || b.context_compaction === true)
  ) {
    b.context_compaction = 'off'
    job.raw = null
  }
  if (!job.marked) return
  const key = b.max_completion_tokens != null ? 'max_completion_tokens' : 'max_tokens'
  const requested = b[key]
  const positive = (n) => Number.isSafeInteger(n) && n > 0
  if (positive(requested)) job.initialOutput = job.sentOutput = requested
  if (
    !cfg.continuity ||
    !positive(metrics?.context) ||
    !positive(metrics.maxOutput) ||
    !Array.isArray(b.messages) ||
    !b.messages.length ||
    b.continue_final_message ||
    b.add_generation_prompt === false ||
    (b.n != null && b.n !== 1) ||
    (b.max_tokens != null && b.max_completion_tokens != null)
  )
    return
  const ctx = metrics.context
  const ceiling = metrics.maxOutput
  // Preserve complete tool-call pairs and media. Harness still handles its own
  // normal step compaction for workflows outside this conservative text subset.
  if (
    cfg.strategy === 'native' &&
    metrics.compaction &&
    b.context_compaction == null &&
    b.messages.at(-1)?.role === 'user' &&
    b.messages.some((m) => m?.role === 'assistant') &&
    b.messages.every(
      (m) =>
        ['system', 'developer', 'user', 'assistant'].includes(m?.role) &&
        !m.tool_calls?.length &&
        !m.function_call &&
        !m.audio &&
        (typeof m.content === 'string' ||
          (Array.isArray(m.content) && m.content.every((c) => c?.type === 'text'))),
    )
  ) {
    b.context_compaction = 'auto'
    job.autoCompact = true
    job.raw = null
  }
  if (!job.autoOutput || !positive(requested) || (job.outputCap != null && !positive(job.outputCap))) return
  // The engine tokenizes the rendered prompt and clamps to the actual room.
  // Reserve a quarter for prompt and follow-up on small contexts. Do not
  // lower an existing larger grant. Do not change explicit generation caps.
  job.dynamicBudget = !!cfg.dynamicBudget && job.outputCap == null
  const target = Math.min(
    8192,
    Math.floor(ctx * (job.dynamicBudget ? 0.75 : 0.5)),
    ceiling,
    job.outputCap ?? Infinity,
  )
  // An inherited Harness ceiling can exceed the server window (128k vs 32k).
  // Clip automatic budgets only. The server alone can measure the rendered prompt.
  if (requested > Math.min(ctx, ceiling, job.outputCap ?? Infinity)) {
    b[key] = job.sentOutput = Math.min(ctx, ceiling, job.outputCap ?? Infinity)
    job.raw = null
  } else if (requested < target) {
    b[key] = target
    job.sentOutput = target
    job.raw = null
  }
}
