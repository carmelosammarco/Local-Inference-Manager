import { isolatedService, attachCheckpoint, summaryCap } from './checkpoint.js'
// Match the limits used by the native pre-step hook. No writes to provider settings.
const positive = (value) => Number.isSafeInteger(value) && value > 0
export function budgets(engine, info) {
  if (!engine.server || !info?.list) return []
  const byId = new Map(engine.models.filter((m) => !m.error).map((m) => [m.id, m]))
  const limits = []
  for (const row of info.list) {
    const model = byId.get(row.id)
    if (!model) continue
    const active = engine.id === row.id && !!engine.child
    const measured = active ? engine.metrics?.context : undefined
    const profile = engine.cfg.profiles[model.path] || {}
    const seen = engine.observedContexts?.get(row.id)
    const cached =
      seen?.path === model.path && seen.profile === JSON.stringify(profile) ? seen.context : undefined
    const configured = profile.ctx
    const physical = positive(measured)
      ? measured
      : positive(cached)
        ? cached
        : positive(configured)
          ? configured
          : Math.min(model.defaultCtx || 8192, model.maxCtx || 8192)
    const declared = row.contextWindow ?? info.defaultContextWindow
    if (!positive(physical) || !positive(declared)) continue
    const capacity = Math.min(physical, declared)
    const reserve = positive(row.maxTokens) ? row.maxTokens : 0
    limits.push({
      id: row.id,
      capacity,
      declared,
      explicit: positive(row.contextWindow),
      reserve,
      source: positive(measured)
        ? 'engine'
        : positive(cached)
          ? 'Last start'
          : positive(configured)
            ? 'profile'
            : 'Prudent estimate',
    })
  }
  return limits
}
export function threshold(capacity, output = 0) {
  // Harness keeps one quarter of the remaining window as a safety margin.
  const room = Math.ceil(Math.min(1024, summaryCap(capacity)) * 4 / 3)
  return Math.max(0, Math.min(Math.floor(capacity * 0.875), capacity - Math.max(room, output)))
}
// Only the compaction service owned by the isolated Colibrì-mode mount is eligible.
// Frozen snapshots let concurrent agents share the preset without changing a global service.
export function localPolicies(liveLimits, dependencies, options) {
  const originals = new WeakMap()
  const managed = new Set()
  const agents = new WeakMap()
  function update(registry, agent, limits) {
    if (registry.presetForSession(agent.session) !== 'colibri-mode') return false
    if (registry.composedPreset && registry.composedPreset(agent.ctx) !== 'colibri-mode') return false
    const service = isolatedService(registry, agent)
    const config = service?.config
    if (
      !config ||
      config.thresholdRatio !== 0.875 ||
      config.headroomTokens !== 0 ||
      config.maxTokens !== 1024 ||
      !Array.isArray(config.modelPolicies)
    )
      return false
    let entry = originals.get(service)
    if (!entry) {
      entry = { original: config, current: config, limits }

      originals.set(service, entry)
      managed.add(new WeakRef(service))
    }
    if (service.config !== entry.current) return false
    entry.limits = limits
    agents.set(agent, entry)
    // An unavailable summarizer must never disable pressure limits.
    if (!entry.restore?.ready) {
      try {
        entry.restore = attachCheckpoint(
          service,
          registry,
          liveLimits ?? (() => entry.limits),
          dependencies,
          options,
        )
      } catch {}
    }
    const policies = entry.original.modelPolicies.slice()
    for (const { id, capacity, declared, reserve, provider } of limits) {
      if (capacity > declared || !Number.isSafeInteger(capacity)) continue
      const target = threshold(capacity)
      if (!target) continue
      policies.push(
        Object.freeze({
          provider: provider || 'colibri-local',
          model: id,
          // The native engine subtracts both this difference and the actual request maxTokens.
          headroomTokens: declared - capacity,
          thresholdRatio: Math.min(0.875, (target + 0.25) / declared),
          retainRatio: Math.min(0.16, (Math.max(1, capacity - reserve) * 0.16) / declared),
          minSummaryTokens: Math.min(1024, summaryCap(capacity)),
          maxTokens: summaryCap(capacity),
        }),
      )
    }
    const key = JSON.stringify(policies)
    if (entry.key !== key) {
      const next = Object.freeze({ ...entry.original, modelPolicies: Object.freeze(policies) })
      service.config = next
      entry.current = next
      entry.key = key
    }
    return true
  }
  function release() {
    for (const ref of managed) {
      const service = ref.deref()
      const entry = originals.get(service)
      entry?.restore?.()
      if (entry && service.config === entry.current) service.config = entry.original
    }
    managed.clear()
  }
  return { update, release, ready: (agent) => !!agents.get(agent)?.restore?.ready?.() }
}
