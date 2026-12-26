import { frameTracker } from './frame.js'
import { runtimeTracker, selectionTracker, isNotice } from './compact.js'
import { sessionKey, untitled } from './cache.js'
import { monitor } from './memory.js'
import { localPolicies } from './context.js'
export const modeId = 'colibri-mode'
const groups = {
  read: ['read'],
  write: ['write'],
  edit: ['edit'],
  search: ['glob', 'grep'],
  terminal: ['bash', 'pwsh'],
  computer: ['cua_run_code', 'load_workspace_dependencies'],
  codex: ['subagent_codex'],
}
export const defaults = {
  read: true,
  write: true,
  edit: true,
  search: false,
  terminal: false,
  computer: false,
  composio: false,
  codex: false,
}
export function normalize(input = {}) {
  return Object.fromEntries(
    Object.entries(defaults).map(([k, v]) => [k, typeof input?.[k] === 'boolean' ? input[k] : v]),
  )
}
export function permitted(flags) {
  const enabled = new Set(
    Object.entries(groups)
      .filter(([k]) => flags[k])
      .flatMap(([, names]) => names),
  )
  return (name) =>
    typeof name === 'string' && (enabled.has(name) || (flags.composio && name.startsWith('composio_')))
}
export function mask(tools, agent, flags) {
  const keep = tools
    .getAll(agent)
    .map((t) => t.name)
    .filter(permitted(flags))
  try {
    return { release: tools.restrict({ allow: keep }), count: keep.length }
  } catch (err) {
    // Directly registered CUA entries are not inherited and cannot be named by restrict().
    if (!keep.includes('cua_run_code')) throw err
    const inherited = keep.filter((name) => name !== 'cua_run_code')
    return { release: tools.restrict({ allow: inherited }), count: inherited.length }
  }
}
export function metrics() {
  const states = new WeakMap()
  const recent = []
  const reports = new WeakMap()
  function accept(session, event) {
    let s = states.get(session)
    if (!s) {
      s = { calls: new Map() }
      states.set(session, s)
    }
    const { type, data, time } = event
    if (type === 'request/context' || type === 'model/selection') {
      s.provider = data.provider
      s.model = data.model
    }
    if (type === 'request/header') {
      s.count = data.header?.tools?.length
      const config = data.header?.config
      if (config?.provider) {
        s.provider = config.provider
        s.model = config.model
      }
    }
    if (type === 'step/start') {
      s.start = time
      s.last = null
    }
    if (s.provider !== 'colibri-local') return
    if (type === 'assistant/message' || type === 'assistant/attempt') {
      const u = data.usage
      const first = data.stream?.find?.((c) => c.type === 'chunk' && c.chunk?.type !== 'finish')?.time
      const stream = Array.isArray(data.stream) ? data.stream : []
      const text = stream.find((c) => c.type === 'text-chunks' || c.chunk?.type === 'text-delta')
      const firstText = text?.time0 ?? text?.time
      const reasoning = stream.length
        ? stream.some(
            (c) =>
              c.type === 'reasoning-chunks' ||
              c.chunk?.blockType === 'reasoning' ||
              c.chunk?.type === 'reasoning-delta',
          )
        : null
      const duration = s.start != null ? Math.max(0, time - s.start) : null
      const row = {
        time,
        model: s.model,
        count: s.count,
        ...reports.get(session),
        reasoning,
        firstText: firstText != null && s.start != null ? Math.max(0, firstText - s.start) : null,
        ms: duration,
        first: first && s.start ? first - s.start : null,
        input: u?.inputTokens,
        output: u?.outputTokens,
        cacheRead: u?.cacheReadTokens,
        cacheWrite: u?.cacheWriteTokens,
        status:
          type === 'assistant/message'
            ? stream.some((c) => c.chunk?.reason?.kind === 'max-tokens')
              ? 'Response limit'
              : 'Completed'
            : data.stream?.at?.(-1)?.chunk?.reason?.failure?.code || 'Interrupted',
      }
      reports.delete(session)
      s.last = row
      s.start = time
      recent.unshift(row)
      recent.length = Math.min(8, recent.length)
    }
    if (type === 'tool/call' && s.last) s.calls.set(data.callId, { time, row: s.last })
    if (type === 'tool/result') {
      const key = data.callId ?? data.message?.toolCallId
      const call = s.calls.get(key)
      if (call) {
        call.row.toolMs = (call.row.toolMs || 0) + Math.max(0, time - call.time)
        s.calls.delete(key)
      }
    }
    if (type === 'turn/end') s.calls.clear()
  }
  return { recent, accept, reports }
}
export { isNotice, ptcNotice } from './compact.js'

export function bind(
  ctx,
  engine,
  limits = () => [],
  registered = () => false,
  services = () => null,
  summaryServices,
) {
  const suite = engine.manager
  const local = (p) => p === 'colibri-local' || !!suite?.key(p)
  const config = (p) =>
    p === 'colibri-local' || !suite || suite.key(p) === 'colibri'
      ? engine.cfg
      : {
          ...suite.runs[suite.key(p)]?.cfg,
          strategy: 'local',
          essential: true,
          compactSelections: true,
          compactRuntime: true,
          continuity: true,
        }
  function effective(p,id,sid){
    const base=config(p)
    if(!suite?.policy)return base
    const key=suite.key(p)
    const target=(typeof id==='string'?id:id?.id)||suite.waiting?.(key)||(key==='colibri'?engine.id:suite.runs[key]?.id)
    return {...base,...suite.policy(key,target,sid)}
  }
  const frames = frameTracker(engine.modeKey)
  const runtime = runtimeTracker(engine.modeKey)
  const switches = selectionTracker(engine.modeKey)
  const notices = new WeakMap()
  let owner, timer, selection
  const recentSessions = new Map()
  function cancelSelection() {
    clearTimeout(timer)
    selection = null
  }
  function select(session, event) {
    const cold = !engine.child && !!engine.server?.listening && !engine.held && !engine.externalServer
    if (!cold && (!owner || session.id !== owner)) return
    const agent = cold ? ctx.get?.('agents')?.get(session.id) : null
    if (cold && (!agent || agent.session !== session || session.header?.origin === 'subagent')) return
    cancelSelection()
    if (
      (suite && (suite.active !== 'colibri' || suite.cfg?.deferred || engine.pendingModel)) ||
      (event.data?.provider !== 'colibri-local' && suite?.key(event.data?.provider) !== 'colibri') ||
      !engine.cfg.multi ||
      (!suite && !engine.cfg.preselect)
    )
      return
    const id = event.data.model
    const token = (selection = { session })
    const valid = () =>
      selection === token &&
      !suite?.cfg?.deferred &&
      !suite?.busy &&
      (cold
        ? !engine.child &&
          ctx.get?.('agents')?.get(session.id) === agent &&
          agent.status !== 'running' &&
          agent.model?.current?.()?.provider === event.data?.provider &&
          agent.model.current().model === id &&
          inMode(agent)
        : session.id === owner) &&
      !active.size &&
      ctx.agentPresets.presetForSession(session) === modeId &&
      registered(id)
    timer = setTimeout(async () => {
      try {
        if (valid()) await engine.dispatch('preselect', { id, valid, cold })
      } catch {
        // The engine records launch failures. The next send can try again.
      } finally {
        if (selection === token) selection = null
      }
    }, 75)
    timer.unref?.()
  }
  const memory = monitor()
  const policies = localPolicies(limits, summaryServices, {
    memory,
    config: (p,id,sid) => effective(p ?? 'colibri-local',id,sid),
    local,
    destination: (session) => suite?.destination?.(session),
    samples: () => telemetry.recent,
  })
  const masks = new Map()
  const active = new Set()
  if (suite) suite.agentBusy = () => active.size > 0
  const telemetry = metrics()
  const reports = (engine.toolReports = new Map())
  let serial = 0
  const state = { recent: telemetry.recent, compactions: memory.recent }
  const pending = new WeakMap()
  let disposed = false
  function inMode(agent) {
    const registry = ctx.agentPresets
    return (
      registry.presetForSession(agent.session) === modeId &&
      (typeof registry.composedPreset !== 'function' || registry.composedPreset(agent.ctx) === modeId)
    )
  }
  // The host rejects reentrant event publication. Pin the first title after
  // dispatch through its public API. The revision invalidates pending titles.
  const titleEvents = new WeakMap()
  function liveAgent(session) {
    const agent =
      services()?.agents?.get(session.id) ??
      ctx.get?.('agents')?.get(session.id) ??
      [...active].find((a) => a.session === session)
    if (
      disposed ||
      !agent ||
      agent.session !== session ||
      session.header?.origin === 'subagent' ||
      !local(agent.model?.current?.()?.provider ?? session.requestHeader?.()?.config?.provider) ||
      !inMode(agent)
    )
      return
    return agent
  }
  function remember(session) {
    if (recentSessions.get(session.id)?.deref() === session) return
    if (recentSessions.size >= 128) recentSessions.delete(recentSessions.keys().next().value)
    recentSessions.set(session.id, new WeakRef(session))
  }
  function pinTitle(session) {
    const seq = titleEvents.get(session)
    if (seq == null) return
    try {
      if (!liveAgent(session)) return
      const titles = services()?.sessionTitle ?? ctx.get?.('sessionTitle')
      if (!titles?.rename) return
      const current = titles.get(session)
      if (current && !(current.source?.kind === 'fallback' && current.messageSeqs?.[0] === seq)) {
        titleEvents.delete(session)
        return
      }
      titles.rename(session, untitled)
      titleEvents.delete(session)
    } catch {
      // A store may still be dispatching. Recheck once after the current turn of the event loop.
    }
  }
  function firstTitle(session, event) {
    if (
      event.data?.source?.kind !== 'user' ||
      event.seq == null ||
      session.header?.isSeeded ||
      session.header?.origin === 'subagent' ||
      !liveAgent(session)
    )
      return
    remember(session)
    titleEvents.set(session, event.seq)
    queueMicrotask(() => {
      pinTitle(session)
      if (titleEvents.get(session) === event.seq) setImmediate(() => pinTitle(session)).unref?.()
    })
  }
  function wrongMode() {
    return new Error(
      'Select Local Inference Manager (Colibrì-mode) in New task or choose another provider.',
    )
  }
  function followSelection(session, event) {
    if (!local(event.data?.provider) || session.header?.origin === 'subagent') return
    const agent = ctx.get?.('agents')?.get(session.id)
    if (!agent || agent.session !== session || agent.status === 'running' || session.requestHeader?.()) return
    const token = {}
    pending.set(session, token)
    queueMicrotask(async () => {
      if (disposed || pending.get(session) !== token) return
      pending.delete(session)
      try {
        const current = agent.model.current()
        if (
          ctx.get('agents')?.get(session.id) !== agent ||
          agent.status === 'running' ||
          current?.provider !== event.data.provider ||
          current.model !== event.data.model ||
          ctx.agentPresets.presetForSession(session) === modeId
        )
          return
        // Only the registry may recompose a session. It rejects locked turns.
        await ctx.agentPresets.select(agent, modeId)
        if (!disposed && !engine.child && inMode(agent)) select(session, event)
      } catch {
        // A locked session stays intact. The guards below explain the next step.
      }
    })
  }
  ctx.on(
    'agent/pre-step',
    async ({ agent, modelSelection }, next) => {
      if (suite && inMode(agent)) suite.guardChoice?.(agent.session.id, modelSelection)
      if (suite && inMode(agent) && modelSelection?.provider && !local(modelSelection.provider))
        throw Error(
          'Select a model in Local Inference Manager. If it\'s missing, use Sync Models or change mode.',
        )
      if (local(modelSelection?.provider)) {
        if (!inMode(agent)) throw wrongMode()
        if (suite) await suite.ensure(modelSelection.provider, modelSelection.model, agent.session)
        setup(agent, modelSelection)
        if (!active.has(agent)) throw wrongMode()
      }
      return next()
    },
    true,
  )
  ctx.on('llm/stream', (req, next) => {
    if (
      local(req.provider) &&
      req.sessionId &&
      req.purpose === 'compaction' &&
      effective(req.provider,req.model,req.sessionId)?.strategy !== 'native'
    ) {
      const agent =
        [...active].find((a) => a.session.id === req.sessionId) ?? ctx.get?.('agents')?.get?.(req.sessionId)
      if (
        agent &&
        inMode(agent) &&
        !(effective(req.provider,req.model,req.sessionId)?.strategy === 'auto' && memory.running.get(req.sessionId)?.())
      )
        throw Error(
          'Summary of the model not authorized by the Colibrì-mode strategy. History preserved.',
        )
    }
    if (
      local(req.provider) &&
      req.sessionId &&
      !req.purpose &&
      ![...active].some((agent) => agent.session.id === req.sessionId && inMode(agent))
    )
      throw wrongMode()
    return next()
  })
  function setup(agent, selected) {
    try {
      active.delete(agent)
      const provider =
        selected?.provider ??
        agent.model?.current?.()?.provider ??
        agent.session.requestHeader?.()?.config?.provider ??
        agent.options?.provider
      if (!local(provider) || !inMode(agent)) {
        masks.get(agent)?.release()
        masks.delete(agent)
        return
      }
      active.add(agent)
      try {
        const rows = limits()
        state.adaptive = policies.update(ctx.agentPresets, agent, rows)
        state.checkpoint = state.adaptive && policies.ready(agent)
        state.adaptiveModel =
          selected?.model ?? agent.model?.current?.()?.model ?? agent.session.requestHeader?.()?.config?.model
        state.adaptiveCapacity = rows.find(
          (x) => x.id === state.adaptiveModel && (x.provider || 'colibri-local') === provider,
        )?.capacity
      } catch {
        state.adaptive = false
        state.checkpoint = false
        state.adaptiveModel = undefined
      }
      const flags = normalize(effective(provider,selected?.model??agent.model?.current?.()?.model,agent.session.id).tools)
      const previous = masks.get(agent)
      const key = JSON.stringify([provider, flags])
      if (previous?.key === key) return
      previous?.release()
      masks.delete(agent)
      const entry = mask(agent.ctx.tools, agent, flags)
      masks.set(agent, { ...entry, key })
      state.count = entry.count
      state.warning = null
    } catch {
      state.warning = 'Filter not available. Check the actual tools in the registry.'
    }
  }
  // Harness snapshots model.current() before agent/pre-step. Select synchronously
  // on the running boundary, after the preset is committed, for this session only.
  // Never call the UI selectModel RPC here: it persists a global default too.
  function syncFirstModel(agent) {
    const session = agent.session
    try {
      if (
        disposed ||
        !suite?.firstModel ||
        !session?.id ||
        session.header?.isSeeded ||
        session.header?.origin === 'subagent' ||
        typeof session.requestHeader !== 'function' ||
        !inMode(agent) ||
        typeof agent.model?.select !== 'function'
      )
        return
      const current = agent.model.current()
      if (suite.paused?.(session.id)) return
      const chosen = suite.choice?.(session.id)
      if (chosen) {
        if (chosen.model && local(chosen.provider) &&
            (current?.provider !== chosen.provider || current?.model !== chosen.model))
          agent.model.select(chosen)
        return
      }
      if (session.requestHeader() || local(current?.provider)) return
      const target = suite.firstModel(session.id)
      // Resolving the target also refreshes custom loopback aliases.
      if (!target || local(current?.provider) || !local(target.provider)) return
      agent.model.select(target)
    } catch {
      // The pre-step and stream guards still reject non-local routes.
    }
  }
  ctx.on('agent/status', ({ agent, status }) => {
    if (status === 'running') {
      cancelSelection()
      syncFirstModel(agent)
      setup(agent)
    }
    if (status === 'idle') suite?.clearTemporary?.(agent.session.id)
    if (status === 'idle' && active.delete(agent)) {
      state.context = null
      try {
        const header = agent.session.requestHeader()
        const route = header?.config
        if (route?.provider !== 'colibri-local' && suite?.key(route?.provider) !== 'colibri') return
        const used = agent.ctx.tokenMeter?.measure(agent.session, header)?.totalTokens
        if (Number.isFinite(used) && used >= 0)
          state.context = { id: route.model, used, reserved: route.maxTokens, time: Date.now() }
      } catch {
        state.context = null
      }
    }
  })
  ctx.on('agent/disposed', ({ agent }) => {
    suite?.clearTemporary?.(agent.session.id,true)
    pending.delete(agent.session)
    runtime.clear(agent.session)
    switches.clear(agent.session)
    titleEvents.delete(agent.session)
    recentSessions.delete(agent.session.id)
    if (selection?.session === agent.session) cancelSelection()
    if (agent.session.id === owner) {
      cancelSelection()
      owner = undefined
    }
    active.delete(agent)
    masks.get(agent)?.release()
    masks.delete(agent)
  })
  ctx.on('session/event', (session, event) => {
    try {
      if (
        (session.id === owner || selection?.session === session) &&
        (event.type === 'model/selection' || event.type === 'agent-preset/selected')
      )
        cancelSelection()
      if (event.type === 'agent-preset/selected' || event.type === 'model/selection') {
        pending.delete(session)
        titleEvents.delete(session)
      }
      if (event.type === 'session/title' && titleEvents.has(session)) {
        if (event.data?.source?.kind !== 'fallback') titleEvents.delete(session)
        else queueMicrotask(() => pinTitle(session))
      }
      if (ctx.agentPresets.presetForSession(session) !== modeId) {
        recentSessions.delete(session.id)
        if (!suite && event.type === 'model/selection') followSelection(session, event)
        if (session.id === owner) {
          owner = undefined
        }
        return
      }
      if (event.type === 'user/message') {
        frames.accept(session, event.data)
        firstTitle(session, event)
        if ((suite || engine.cfg?.compactSelections) && liveAgent(session))
          switches.accept(session, event.data)
        if ((suite || engine.cfg?.compactRuntime) && liveAgent(session)) runtime.accept(session, event.data)
      }
      if (event.type === 'user/message' && isNotice(event.data)) {
        const trusted = event.data.source?.kind === 'ptc-mode'
        notices.set(session, trusted && notices.get(session) !== false)
      }
      if (event.type === 'model/selection') select(session, event)
      memory.event(session, event)
      telemetry.accept(session, event)
    } catch {}
  })
  ctx.on('llm-pi-ai/request-headers', (req, headers, next) => {
    if (!local(req.provider)) return next()
    const r = suite?.runs[suite.key(req.provider)]
    const port = r?.d.gateway || engine.port
    const unavailable = r ? !r.gateway?.listening : engine.externalServer || !engine.server?.listening
    const matches = ['127.0.0.1', 'localhost'].some(
      (host) => req.baseURL?.replace(/\/$/, '') === 'http://' + host + ':' + port + '/v1',
    )
    if (req.sessionId && !req.purpose && (!matches || unavailable || engine.closed))
      throw new Error(
        (r ? 'Local gateway' : 'Colibrì router') +
          ' Not available. Check the provider http://127.0.0.1:' +
          port +
          '/v1.',
      )
    if (matches && !unavailable) {
      if (req.purpose) {
        if (req.purpose === 'compaction' && req.sessionId && memory.running.get(req.sessionId)?.())
          headers.set('x-colibri-checkpoint', engine.modeKey)
        if (
          suite &&
          req.purpose === 'compaction' &&
          req.sessionId &&
          effective(req.provider,req.model,req.sessionId).strategy === 'native'
        ) {
          const current =
            [...active].find((a) => a.session.id === req.sessionId) ??
            ctx.get?.('agents')?.get?.(req.sessionId)
          if (
            current &&
            inMode(current) &&
            current.session.requestHeader?.()?.config?.provider === req.provider
          )
            headers.set('x-colibri-native', engine.modeKey)
        }
        // Titles may finish after a chat. They are never chat jobs.
        const last = recentSessions.get(req.sessionId)?.deref()
        if (
          req.purpose === 'session-title' &&
          last &&
          last.id === req.sessionId &&
          ctx.agentPresets.presetForSession(last) === modeId
        )
          headers.set('x-colibri-title', engine.modeKey)
        return next()
      }
      for (const agent of active)
        if (agent.session.id === req.sessionId && inMode(agent)) {
          owner = agent.session.id
          remember(agent.session)
          if (titleEvents.has(agent.session)) queueMicrotask(() => pinTitle(agent.session))
          headers.set('x-colibri-mode', engine.modeKey)
          const reportId = String(++serial)
          headers.set('x-colibri-tools-id', reportId)
          const counts = {}
          telemetry.reports.set(agent.session, counts)
          if (reports.size >= 32) reports.delete(reports.keys().next().value)
          reports.set(reportId, (received, sent) => {
            reports.delete(reportId)
            if (Number.isSafeInteger(received) && Number.isSafeInteger(sent) && sent >= 0 && sent <= received)
              Object.assign(counts, { received, sent, filtered: received - sent })
          })
          const modelId=typeof req.model==='string'?req.model:agent.model?.current?.()?.model
          reports.get(reportId).policy=effective(req.provider,modelId,req.sessionId)
          if (suite?.onLoadFailure)
            reports.get(reportId).onLoadFailure = suite.onLoadFailure(req.sessionId, suite.key(req.provider))
          if (r || engine.cfg.cacheAffinity)
            headers.set('x-colibri-session', sessionKey(engine.modeKey, req.sessionId))
          // Capture policy before Pi-AI turns its context estimate into a wire limit.
          // A configured session or model cap remains an upper bound.
          try {
            const config = agent.session.requestHeader()?.config
            if (
              (r || engine.cfg.continuity) &&
              config?.provider === req.provider &&
              config.model === req.model
            ) {
              const row = limits().find(
                (item) => item.id === req.model && (item.provider || 'colibri-local') === req.provider,
              )
              if (
                row &&
                Number.isSafeInteger(row.reserve) &&
                row.reserve >= 0 &&
                (config.maxTokens == null || (Number.isSafeInteger(config.maxTokens) && config.maxTokens > 0))
              ) {
                const cap = Math.min(config.maxTokens ?? Infinity, row.reserve || Infinity)
                headers.set('x-colibri-auto-output', engine.modeKey)
                if (Number.isFinite(cap)) headers.set('x-colibri-output-cap', String(cap))
              }
            }
          } catch {}
          const frame = frames.header(agent.session)
          if (config(req.provider).essential && frame) headers.set('x-colibri-frame', frame)
          if (config(req.provider).compactSelections) {
            const proof = switches.header(agent.session)
            if (proof) headers.set('x-colibri-selections', proof)
          }
          if (config(req.provider).compactRuntime) {
            const proof = runtime.header(agent.session)
            if (proof) headers.set('x-colibri-runtime', proof)
          }
          if (notices.get(agent.session) === true) headers.set('x-colibri-ptc', '1')
          return next()
        }
    }
    if (req.sessionId && !req.purpose) throw wrongMode()
    return next()
  })
  ctx.effect(() => () => {
    disposed = true
    cancelSelection()
    for (const entry of masks.values()) entry.release()
    reports.clear()
    recentSessions.clear()
    active.clear()
    masks.clear()
    policies.release()
  })
  return state
}
