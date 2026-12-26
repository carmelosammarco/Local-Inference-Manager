// Read only the capabilities reported by the running local LM Studio server.
export async function compatibility(r, { action, id }) {
  if (action !== 'cardCheck' || typeof id !== 'string' || !id)
    throw Error('Select a local model and check compatibility.')
  const matches = (await r.driver.catalog(r)).filter(model => model.id === id)
  if (matches.length !== 1) throw Error('Refresh the catalog and select the exact local model.')
  const options = [...new Set(matches[0].thinkingOptions.filter(v => typeof v === 'string' && v.trim()))]
  return { id, options, state: options.includes('off') ? 'ready' : options.length ? 'restricted' : 'unknown' }
}
