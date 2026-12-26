export const definition = {
  name: 'Ollama',
  exe: 'ollama',
  provider: 'ollama-local',
  port: 11434,
  gateway: 8012,
  extra: ['/Applications/Ollama.app/Contents/Resources/ollama'],
  note: 'Install Ollama or choose the ollama file.',
  validate(x) {
    if (x.flash === false && ['q4_0', 'q8_0'].includes(x.kv))
      throw Error('For the quantized KV cache choose Flash Attention Auto or Active.')
  },
  fields: {
    batch: ['Batch', 1, 2048],
    threads: ['CPU thread', 1, 128],
    keep: ['Release after · minutes', 0, 1440],
    flash: ['Flash Attention', 'toggle'],
    kv: ['KV precision', ['f16', 'q8_0', 'q4_0']],
  },
}
export async function check(r) {
  const help = await r.cli(['serve', '--help'])
  if (!help.includes('ollama serve')) throw Error('Check the Ollama CLI.')
}
export async function start(r) {
  const p = r.profile
  await r.spawn(['serve'], {
    OLLAMA_HOST: '127.0.0.1:' + r.port,
    OLLAMA_NO_CLOUD: '1',
    OLLAMA_MAX_LOADED_MODELS: '1',
    OLLAMA_NUM_PARALLEL: '1',
    OLLAMA_ORIGINS: '',
    ...(r.cfg.root ? { OLLAMA_MODELS: r.cfg.root } : {}),
    ...(p.flash != null || (p.kv && p.kv !== 'f16')
      ? { OLLAMA_FLASH_ATTENTION: p.flash === false ? '0' : '1' }
      : {}),
    ...(p.kv ? { OLLAMA_KV_CACHE_TYPE: p.kv } : {}),
  })
  await r.wait('/api/tags')
}
export async function catalog(r) {
  const { models } = await r.api('/api/tags')
  return models
    .filter((m) => !m.remote_model && !m.remote_host && !/(?:^|[-:])cloud(?:$|[-:])/i.test(m.name))
    .map((m) => ({ id: m.name, label: m.name, bytes: m.size }))
}
export function thinkingControl(info, enabled) {
  const values = info.thinking?.values ?? info.thinking?.levels
  if (!Array.isArray(values) || !values.length) {
    return info.capabilities?.includes('thinking')
      ? { kind: 'legacy', value: !!enabled }
      : { kind: 'unknown' }
  }
  const available = values.filter(
    (x) => typeof x === 'boolean' || (typeof x === 'string' && /^[a-z0-9_-]{1,32}$/i.test(x)),
  )
  const off = [false, 'off', 'none'].find((x) => available.includes(x))
  const on = [true, 'on', 'medium', 'high', 'low'].find((x) => available.includes(x))
  if (off !== undefined && available.every((x) => [false, 'off', 'none'].includes(x)))
    return { kind: 'absent' }
  if (off === undefined) return { kind: 'fixed', available }
  return { kind: 'switch', value: enabled ? on : off, available }
}
// Only use explicit runtime announcements. Do not retain logs or infer from command flags.
export function observe(r,text){
  if(!r.observing)return
  const flag=/(?:resolve_fused_ops: Flash Attention |warmup: flash attention is )(enabled|disabled)\s*$/im.exec(text)
  const types=/llama_kv_cache: size = [^\r\n]+ K \((f16|q8_0|q4_0)\):[^\r\n]+ V \((f16|q8_0|q4_0)\):/i.exec(text)
  if(flag)r.attentionReport={id:r.observing,flash:flag[1].toLowerCase()==='enabled'}
  if(types)r.precisionReport={id:r.observing,kv:types[1]===types[2]?types[1]:types[1]+'/'+types[2]}
}
export async function load(r, id) {
  delete r.attentionReport
  delete r.precisionReport
  const info = await r.api('/api/show', { model: id })
  if (
    info.remote_model ||
    info.remote_host ||
    (info.capabilities && !info.capabilities.includes('completion'))
  )
    throw Error('Choose a local chat model.')
  const metadata = info.model_info
  const cap = metadata?.[metadata['general.architecture'] + '.context_length']
  if (Number.isSafeInteger(cap) && cap >= 512) {
    const row = r.models?.find((x) => x.id === id)
    if (row) row.cap = cap
    r.profile.ctx = Math.min(cap, r.profile.ctx)
  }
  const control = thinkingControl(info, r.profile.thinking)
  r.thinks = control.value !== undefined
  r.thinkValue = control.value
  r.thinkingControl = { id, ...control }
  const live = await r.api('/api/ps')
  for (const m of live.models)
    if (m.name !== id) await r.api('/api/generate', { model: m.name, keep_alive: 0 })
  r.observing=id
  try{
    await r.api('/api/generate', { model: id, stream: false, keep_alive: r.profile.keep===0?-1:(r.profile.keep??5)+'m', options: options(r) })
  }finally{delete r.observing}
  const row = (await r.api('/api/ps')).models.find((m) => m.name === id)
  if (!row) throw Error('Ollama did not confirm the load.')
  r.context = row.context_length || r.profile.ctx
}
function options(r) {
  const p = r.profile
  return { num_ctx: p.ctx, num_batch: p.batch, num_thread: p.threads }
}
function indexToolNames(messages) {
  const names=new Map()
  for(const entry of messages)for(const call of entry.tool_calls||[])
    if(!names.has(call.id))names.set(call.id,call.function?.name)
  return names
}
export function chat(r, b) {
  let toolNames
  const messages = b.messages.map((m) => {
    const o = { role: m.role, content: m.content || '' }
    if (Array.isArray(o.content)) {
      const parts = o.content
      if (parts.some((v) => !['text', 'image_url'].includes(v.type)))
        throw Error('Attachment not supported by Ollama.')
      o.content = parts
        .filter((v) => v.type === 'text')
        .map((v) => v.text)
        .join('\n')
      const imgs = parts
        .filter((v) => v.type === 'image_url')
        .map((v) => {
          const x = v.image_url?.url?.match(/^data:image\/[^;]+;base64,(.+)$/)
          if (!x) throw Error('Use local images.')
          return x[1]
        })
      if (imgs.length) o.images = imgs
    }
    if (m.tool_calls)
      o.tool_calls = m.tool_calls.map((t) => ({
        function: {
          name: t.function.name,
          arguments:
            typeof t.function.arguments === 'string'
              ? JSON.parse(t.function.arguments)
              : t.function.arguments,
        },
      }))
    if (m.role === 'tool')
      o.tool_name =
        m.name ||
        (toolNames??=indexToolNames(b.messages)).get(m.tool_call_id)
    return o
  })
  const p = r.profile
  return {
    path: '/api/chat',
    native: true,
    body: {
      model: b.model,
      messages,
      tools: b.tools,
      stream: true,
      think: r.thinks ? r.thinkValue : undefined,
      keep_alive: p.keep === 0 ? -1 : (p.keep ?? 5) + 'm',
      options: {
        ...options(r),
        num_predict: b.max_tokens,
        temperature: b.temperature,
        top_p: b.top_p,
        stop: b.stop,
        seed: b.seed,
      },
    },
  }
}
export async function resident(r) {
  return (await r.api('/api/ps')).models[0]?.name || ''
}
