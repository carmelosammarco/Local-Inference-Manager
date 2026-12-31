import { localRoutes } from './drivers/providers.js'
import { cacheResult } from './kv.js'
import { notes, prepare } from './memory.js'
import { opening, closing, essential, frameTracker } from './frame.js'
import { cpus, totalmem } from 'node:os'
export const hardware = { chip: cpus()[0]?.model, memory: Math.round(totalmem() / 2 ** 30) }
export function route(ctx) {
  // Resolve from the live provider directory. Never return the host configuration to the client.
  if (!ctx.settings?.mutate || !ctx.llm?.listConfigurableProviders) return
  const found = localRoutes(ctx).routes.get('colibri-local')
  if (!found || !Number.isInteger(found.section.revision)) return
  const { section, cfg, path: settingsPath } = found,
    settingsNs = section.ns
  return {
    provider: found.provider,
    defaultContextWindow: cfg.defaultContextWindow ?? 1000000,
    list: Array.isArray(cfg.models)
      ? cfg.models.map((m) => ({ id: m.id, contextWindow: m.contextWindow, maxTokens: m.maxTokens }))
      : null,
    ns: settingsNs,
    revision: section.revision,
    path: [...settingsPath, 'streamIdleTimeoutMs'],
    ms: cfg.streamIdleTimeoutMs ?? 300000,
  }
}
export async function timeout(ctx, minutes, expected) {
  const r = route(ctx)
  if (!r || r.ms !== expected || !Number.isInteger(minutes) || minutes < 0 || minutes > 120)
    throw Error('Provider changed or invalid timeout. Reopen the panel.')
  const op = minutes ? { op: 'set', path: r.path, value: minutes * 60000 } : { op: 'unset', path: r.path }
  try {
    await ctx.settings.mutate(r.ns, [op], r.revision)
  } catch {
    throw Error('Harness did not accept the timeout. Check your provider\'s settings.')
  }
}
const tool = {
  type: 'function',
  function: {
    name: 'test_local',
    description: 'Return a test value',
    parameters: { type: 'object', properties: {} },
  },
}
const cases = [
  ['Short response', 'Reply with a brief greeting in English.'],
  [
    'Reading',
    Array.from({ length: 48 }, (_, i) => 'Row ' + i + ' for verification.').join('\n') + '\nReply only OK.',
  ],
  ['Tool', 'Call test_local once without arguments.', true],
]
// Private, synthetic requests. Never use a real session, file, or tool.
export function cacheScenario(short = true) {
  const user = (content) => ({ role: 'user', content })
  const history = [
    user(
      'Test. Ignore this padding: ' +
        'abcdefgh'.repeat(160) +
        ' End of padding. The verification code is LAKE-47. Remember it. Reply only OK.',
    ),
  ]
  const summary = notes(prepare([['user', history[0].content]])).text
  const content = [opening, summary, closing].map((text) => ({ type: 'text', text }))
  const secret = 'synthetic',
    frame = frameTracker(secret),
    session = {}
  frame.accept(session, {
    ...user(content),
    source: { kind: 'compact-checkpoint', compactionId: 'benchmark' },
  })
  const job = {
    marked: true,
    path: '/v1/chat/completions',
    frameProof: frame.header(session),
    body: { messages: [user(content.map((b) => b.text).join('\n'))] },
  }
  if (short) essential(job, secret)
  const after = job.body.messages
  return {
    steps: [['First turn'], ['Consecutive turn'], ['After summary'], ['Next turn']],
    messages: (i) => (i < 2 ? history : after),
    advance(i, text) {
      if (i === 0)
        history.push({ role: 'assistant', content: text }, user('What is the code? Only the code.'))
      if (i === 1) after.push({ role: 'assistant', content: history[1].content }, history[2])
      if (i === 2) after.push({ role: 'assistant', content: text }, user('Repeat the code only.'))
    },
  }
}
export async function measure(engine, signal, kv = false) {
  const scenario = kv ? cacheScenario(engine.cfg.essential) : null
  let i = 0
  const rows = []
  engine.bench = { id: engine.id, rows, kv, step: 'Starting' }
  try {
    for (const [name, content, tools] of scenario?.steps ?? cases) {
      const current = await engine.status()
      if (!engine.child || current?.active !== 0 || current.queued !== 0)
        throw Error('Benchmark suspended. Engine busy or not available.')
      engine.bench.step = name
      const model = engine.models?.find((x) => x.id === engine.id)
      engine.kvReading = kv ? {} : null
      const start = performance.now()
      const response = await fetch(engine.url + '/v1/chat/completions', {
        method: 'POST',
        redirect: 'error',
        headers: { 'content-type': 'application/json', ...engine.auth },
        signal: AbortSignal.any([signal, AbortSignal.timeout(180000)]),
        body: JSON.stringify({
          model: engine.id,
          stream: true,
          stream_options: { include_usage: true },
          max_tokens: kv ? 24 : tools ? 80 : 32,
          messages: scenario?.messages(i) ?? [{ role: 'user', content }],
          ...(kv
            ? {
                temperature: 0,
                ...(current.compaction ? { context_compaction: 'off' } : {}),
                ...(current.slots > 1 ? { cache_slot: 0 } : {}),
                ...(model?.efforts?.includes('none')
                  ? { reasoning_effort: 'none', enable_thinking: false }
                  : {}),
              }
            : {}),
          ...(tools ? { tools: [tool], tool_choice: 'required' } : {}),
        }),
      })
      if (!response.ok) {
        await response.body?.cancel()
        if (tools && [400, 404, 422].includes(response.status)) {
          rows.push({ name, result: 'Tool test rejected · HTTP ' + response.status })
          continue
        }
        throw Error('Test ' + name + ' · HTTP ' + response.status)
      }
      let first,
        usage,
        delta = '',
        call = '',
        answer = '',
        text = false,
        done = false
      const decoder = new TextDecoder()
      for await (const chunk of response.body) {
        delta += decoder.decode(chunk, { stream: true })
        const lines = delta.split('\n')
        delta = lines.pop()
        for (const line of lines) {
          if (!line.startsWith('data:')) continue
          const payload = line.slice(5).trim()
          if (payload === '[DONE]') {
            done = true
            continue
          }
          const d = JSON.parse(payload)
          if (d.error) throw Error('Inference error during the test')
          if (d.usage) usage = d.usage
          const out = d.choices?.[0]?.delta
          if (out?.content || out?.reasoning_content || out?.tool_calls?.length) first ??= performance.now()
          if (out?.content) {
            text = true
            if (kv) answer += out.content
          }
          call += out?.tool_calls?.[0]?.function?.name || ''
        }
      }
      if (!done) throw Error('Incomplete streaming')
      const end = performance.now()
      const cache = cacheResult(
        engine.kvReading,
        usage?.prompt_tokens,
        usage?.prompt_tokens_details?.cached_tokens ??
          usage?.input_tokens_details?.cached_tokens ??
          usage?.prompt_cache_hit_tokens ??
          usage?.cache_read_input_tokens,
      )
      engine.kvReading = null
      if (kv && !answer.trim())
        throw Error('No textual response in the KV test. Verify the reasoning of the model.')
      scenario?.advance(i, answer)
      rows.push({
        name,
        first: first ? (first - start) / 1000 : null,
        total: (end - start) / 1000,
        input: usage?.prompt_tokens,
        output: usage?.completion_tokens,
        rate:
          usage?.completion_tokens && end > start ? (usage.completion_tokens * 1000) / (end - start) : null,
        ...cache,
        result: kv
          ? i++ === 0
            ? 'Starting'
            : answer.includes('LAKE-47')
              ? 'Present code'
              : 'No code'
          : tools
            ? call === 'test_local'
              ? 'Call detected'
              : 'No call'
            : text
              ? 'Text received'
              : 'Text absent',
      })
    }
  } finally {
    engine.kvReading = null
    engine.bench.step = null
  }
}

// Append individual rows using a revision guard. Keep existing provider fields and credentials untouched.
export async function syncModels(ctx, engine, onlyPath) {
  const routeInfo = route(ctx)
  if (!routeInfo?.list || !engine.server)
    throw Error('colibri-local provider not available. Use Fetch available models.')
  const known = new Set(routeInfo.list.map((m) => m.id))
  const fresh = engine.models.filter(
    (m) =>
      !m.error &&
      (!onlyPath || m.path === onlyPath) &&
      !known.has(m.id) &&
      (engine.cfg.multi || m.path === (engine.running?.selected || engine.cfg.selected)),
  )
  if (!fresh.length) return 0
  const ops = fresh.map((m, i) => {
    const contextWindow =
      (engine.id === m.id && engine.metrics?.context) ||
      engine.cfg.profiles[m.path]?.ctx ||
      Math.min(m.defaultCtx || 8192, m.maxCtx || 8192)
    return {
      op: 'set',
      path: [...routeInfo.path.slice(0, -1), 'models', String(routeInfo.list.length + i)],
      value: { id: m.id, name: m.label + ' · ' + m.id, contextWindow },
    }
  })
  try {
    await ctx.settings.mutate(routeInfo.ns, ops, routeInfo.revision)
  } catch {
    throw Error('Addition failed. Try again or use Fetch available models in Harness.')
  }
  return ops.length
}

// Preview only. Never return a settings object or mutate the active profile.
export function suggest(model, metrics, speed) {
  const active = metrics?.context
  if (!Number.isSafeInteger(active) || active < 1) return null
  const context = Math.min(model?.maxCtx || active, active, speed > 0 ? (speed < 30 ? 16384 : 32768) : active)
  return { context, active }
}

// A user-confirmed change to one existing model, never a provider-wide default.
export async function alignContext(ctx, engine, { modelId, context, previous, revision, confirm }) {
  const child = engine.child
  const idle = () =>
    child &&
    engine.child === child &&
    engine.id === modelId &&
    engine.server?.listening &&
    !engine.externalServer &&
    !engine.pending &&
    !engine.control &&
    !engine.closed &&
    !engine.forwarding
  if (!idle() || !Number.isSafeInteger(context) || context < 1 || confirm !== true)
    throw Error('Confirms the active local model and the measured context.')
  const health = await engine.status()
  if (!idle() || health?.context !== context || health.active || health.queued)
    throw Error('The engine is busy or the context has changed. Refresh the panel.')
  const info = route(ctx)
  if (
    !info?.list ||
    !Number.isInteger(revision) ||
    revision !== info.revision ||
    info.list.filter((x) => x.id === modelId).length !== 1
  )
    throw Error('Catalog changed. Press Context Verification and try again.')
  const index = info.list.findIndex((x) => x.id === modelId),
    row = info.list[index]
  if ((row.contextWindow ?? null) !== previous || row.maxTokens >= context)
    throw Error('Check the context and response limit in Models.')
  if (previous === context) return
  const path = [...info.path.slice(0, -1), 'models', String(index), 'contextWindow']
  try {
    await ctx.settings.mutate(info.ns, [{ op: 'set', path, value: context }], info.revision)
  } catch {
    throw Error('Harness did not accept the new context. Check Models.')
  }
}

export async function syncImported(ctx, engine, model) {
  const prefix = 'Import completed. '
  if (!engine.cfg.multi && model.path !== (engine.running?.selected || engine.cfg.selected))
    return prefix + 'In manual mode, load the model and press Sync.'
  if (!ctx || !engine.server)
    return prefix + 'Synchronization pending. Check colibri-local and press Sync.'
  try {
    await syncModels(ctx, engine, model.path)
    return model.label + ' Available in Local Inference Manager · ' + model.id
  } catch (e) {
    return prefix + 'Synchronization pending. ' + e.message
  }
}
