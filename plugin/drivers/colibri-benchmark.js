// Dedicated to the synthetic comparison. Normal Colibrì chat stays in transport.js.
export function benchmarkPayload(engine, id, body) {
  const m = engine.models.find((model) => model.id === id)
  const effort = engine.cfg.noThinking ? 'none' : engine.cfg.efforts?.[m?.path]
  if (!effort || !m?.efforts?.includes(effort)) return body
  return { ...body, reasoning_effort: effort, ...(effort === 'none' ? { enable_thinking: false } : {}) }
}
