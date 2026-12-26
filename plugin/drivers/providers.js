// Only the managed plugin gateways. Never infer ownership from a model name.
export const gateways = {
  'colibri-local': 8000,
  'lmstudio-local': 8011,
  'ollama-local': 8012,
  'omlx-local': 8015,
  'exo-local': 8017,
  'strata-local': 8018,
  'splash-local': 8019,
  'unsloth-local': 8016,
  'llamacpp-local': 8014,
}
export function localRoutes(ctx) {
  const routes = new Map(),
    conflicts = new Set()
  const directory = ctx.llm.listConfigurableProviders()
  const sections = ctx.settings.describe({ redactSecrets: true })
  for (const entry of directory) {
    const { provider, settingsPath: path, settingsNs } = entry
    if (
      !Array.isArray(path) ||
      (!Object.hasOwn(gateways, provider) &&
        (path.length !== 2 || path[0] !== 'providers' || path[1] !== provider)) ||
      !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(provider)
    )
      continue
    const section = sections.find((x) => x.ns === settingsNs)
    const cfg = path.reduce((obj, k) => obj?.[k], section?.value)
    if (!cfg || (cfg.api && cfg.api !== 'openai-completions')) continue
    const match = /^http:\/\/(?:127\.0\.0\.1|localhost):(\d+)\/v1\/?$/.exec(cfg.baseURL)
    if (!match) continue
    const canonical = Object.keys(gateways).find((id) => String(gateways[id]) === match[1])
    if (!canonical || (Object.hasOwn(gateways, provider) && provider !== canonical)) continue
    const found = { section, path, provider, models: cfg.models || [], cfg }
    const current = routes.get(canonical)
    if (current) conflicts.add(canonical)
    if (!current || provider === canonical) routes.set(canonical, found)
  }
  for (const id of conflicts) if (routes.get(id).provider !== id) routes.delete(id)
  return { routes, conflicts }
}
// The credential is a fixed non-secret for the loopback adapter. Never
// transfer a credential from a different provider or expose it in the UI.
export async function provision(ctx, canonical) {
  if (!ctx?.get) return
  const route = localRoutes(ctx).routes.get(canonical)
  if (!route) throw Error('Provider not yet visible. Try Sync Models again.')
  if (route.cfg.apiKeyEnv || route.cfg.apiKey) return
  const store = ctx.get('credentials')
  if (!store?.modifyRecord) throw Error('In Models set local-only in the local provider\'s API key field.')
  const record = 'llm-pi-ai/' + route.provider
  try {
    if (await store.readRecord?.(record)) return
    await store.modifyRecord(record, async (current) => current ?? { kind: 'api-key', key: 'local-only' })
  } catch {
    throw Error(
      'Check the API key field in Models for ' + route.provider + '. Use local-only on the local gateway.',
    )
  }
}
