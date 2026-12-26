import {mlxProblem,folders} from './model-files.js'
import {basename} from 'node:path'
import {prepare,compressionReady} from './omlx-cache.js'
import { readdir, access, realpath, stat } from 'node:fs/promises'
import { join } from 'node:path'
export const definition = {
  name: 'oMLX',
  exe: 'omlx',
  provider: 'omlx-local',
  port: 8100,
  gateway: 8015,
  needsRoot: true,
  note: 'Select omlx and a folder containing MLX models.',
  fields: {
    storage: ['Conversation cache', ['temp','persist','off']],
    expiry: ['Expiration · days of inactivity', 1, 365],
    writeThrough: ['Save the RAM blocks on SSD now','toggle'],
    compression: ['KV precision', ['native','affine8','affine4']],
    memory: ['Memory limit · GB', 1, 512],
    ssd: ['SSD Cache · GB', 1, 2048],
    hot: ['RAM Cache · GB', 0, 256],
  },
}
export async function catalog(r) {
  const models = []
  if(r.cfg.shared){
    for(const file of await folders(r.cfg.root)){
      const id=basename(file)
      if(models.some(m=>m.id===id)||await mlxProblem(file,r.cfg))continue
      const names=(await readdir(file)).filter(n=>n.endsWith('.safetensors'))
      let bytes=0
      for(const name of names)bytes+=(await stat(join(file,name))).size
      models.push({id,label:id,file,bytes,format:'MLX'})
    }
    return models
  }
  for (const f of await readdir(r.cfg.root, { withFileTypes: true })) {
    if ((!f.isDirectory() && !f.isSymbolicLink()) || f.name.startsWith('.')) continue
    try {
      const entry = join(r.cfg.root, f.name)
      const file = f.isSymbolicLink() ? await realpath(entry) : entry
      await access(join(file, 'config.json'))
      const names = await readdir(file)
      if (names.includes('.colibri-download.json')) continue
      const weights=names.filter(name=>name.endsWith('.safetensors'))
      if(weights.length){
        let bytes
        try{
          if(weights.length<=256){
            bytes=0
            for(const name of weights)bytes+=(await stat(join(file,name))).size
          }
        }catch{bytes=undefined}
        models.push({ id:f.name,label:f.name,file,...(bytes>0?{bytes}:{}) })
      }
    } catch {}
  }
  return models
}
export async function check(r, p) {
  const help = await r.cli(['serve', '--help'], 15000)
  const extra = []
  if (!['--host', '--port', '--model-dir'].every((arg) => help.includes(arg)))
    throw Error('Incompatible oMLX CLI. Check serve --help.')
  if (help.includes('--max-concurrent-requests')) extra.push('--max-concurrent-requests', '1')
  if (p.memory) {
    if (help.includes('--memory-guard-gb')) extra.push('--memory-guard-gb', String(p.memory))
    else if (help.includes('--max-model-memory')) extra.push('--max-model-memory', p.memory + 'GB')
    else throw Error('Memory limit not supported. Use Auto.')
  }
  if(p.compression&&p.compression!=='native'&&(!help.includes('--base-path')||!await compressionReady(r.exe)))
    throw Error('KV format not verified for this version oMLX. Use Native.')
  if(p.storage==='off'){
    if(!help.includes('--no-cache'))throw Error('Disabling cache not available.')
    extra.push('--no-cache')
  }
  if(p.storage==='persist'&&!help.includes('--paged-ssd-cache-dir'))throw Error('Persistent cache not supported.')
  if(p.storage==='persist'&&p.writeThrough&&p.hot>0){
    if(!help.includes('--hot-cache-write-through'))throw Error('Instant writing not supported.')
    extra.push('--hot-cache-write-through')
  }
  if (p.storage!=='off'&&(p.ssd||p.storage==='persist')) {
    if (!help.includes('--paged-ssd-cache-max-size'))
      throw Error('SSD cache not supported by this version.')
    extra.push('--paged-ssd-cache-max-size', (p.ssd||8) + 'GB')
  }
  if (p.storage!=='off'&&p.hot != null) {
    if (!help.includes('--hot-cache-max-size')) throw Error('RAM cache not supported by this version.')
    extra.push('--hot-cache-max-size', p.hot + 'GB')
  }
  r.extra = extra
}
export async function start(r) {
  const m = r.models.find((x) => x.id === r.requested)
  if (!m) throw Error('Choose an MLX model.')
  r.confirmed = null
  const folder = await r.isolate(m)
  const args = ['serve', '--model-dir', folder, '--host', '127.0.0.1', '--port', String(r.port)]
  args.push(...r.extra)
  await prepare(r,m,args)
  await r.spawn(args, { HOME: r.temp, HF_HUB_OFFLINE: '1' })
  await r.wait('/v1/models')
  const rows = (await r.api('/v1/models')).data
  if (rows.length !== 1) throw Error('oMLX must display only one model.')
  r.instance = rows[0].id
  r.context = Math.min(r.profile.ctx, rows[0].context_length || r.profile.ctx)
}
export async function load(r, id) {
  if (id !== r.requested) throw Error('Restart with the chosen model.')
  const model = r.instance
  if (typeof model !== 'string' || !model || model === '.' || model === '..' || model.includes('/'))
    throw Error('ID oMLX not valid for preloading. Try deferred loading.')
  // The native API waits for the engine. Never send a synthetic generation.
  try {
    const result = await r.api('/v1/models/' + encodeURIComponent(model) + '/load', {})
    if (result?.status !== 'ok' || result.model_id !== model)
      throw Error('Loading not confirmed by oMLX.')
    const status = await r.api('/v1/models/status', null, 10000)
    const row = status?.models?.find((x) => x.id === model)
    if (row?.loaded !== true || row.is_loading || row.pending_unload_reason)
      throw Error('oMLX does not confirm the model in memory.')
    r.confirmed = id
  } catch (error) {
    if (/HTTP 507$/.test(error.message))
      throw Error(
        'Insufficient memory for oMLX. Check the memory limit or choose a smaller model.',
      )
    throw Error(
      'Preloading oMLX · ' + error.message + ' Verify the version or enable deferred loading.',
    )
  }
}
export function observe(r,text){
  if(r.profile?.storage!=='persist')return
  const scan=/SSD cache scan complete: scanned=\d+, indexed=(\d+),/.exec(text)
  if(scan)r.diskEntries=Number(scan[1])
  if(/Prefix cache restore for [^\r\n]+source=paged cached=[1-9]\d* /.test(text))r.pagedRead=true
}
export function chat(r, b) {
  b.model = r.instance
  b.chat_template_kwargs = { enable_thinking: r.profile.thinking }
  return { path: '/v1/chat/completions', body: b }
}
