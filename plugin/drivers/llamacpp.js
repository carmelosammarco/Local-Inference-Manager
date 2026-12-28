import {systemMemory} from '../health.js'
import {inspectExperts} from './gguf-experts.js'
import {expertFields,validateExperts,capabilities,planExperts,observeExperts} from './llama-experts.js'
import {supportsGGUF} from './model-files.js'
import {inspectLayers} from './rpc-layout.js'
import {protocol} from './rpc.js'
import {llamaCache} from './llama-cache.js'
import { readdir, stat, open } from 'node:fs/promises'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { mkdtemp, writeFile, unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
export const definition = {
  name: 'llama.cpp',
  exe: 'llama-server',
  provider: 'llamacpp-local',
  port: 8080,
  gateway: 8014,
  needsRoot: true,
  note: 'Select the folder with llama-server and the GGUF library.',
  validate(p) {
    validateExperts(p)
    if(p.storage==='persist'&&(p.diskMin??128)>=p.ctx)throw Error('The minimum prefix must be lower than the context.')
    if(p.flash===false&&p.kv&&p.kv!=='f16')throw Error('To quantize the KV cache use Active Flash Attention or Auto.')
  },
  fields: {
    ...expertFields,
    storage: ['Conversation cache', ['temp','persist']],
    diskLimit: ['SSD limit · MiB', 128, 65536],
    diskMin: ['Minimum prefix · token', 32, 65536],
    expiry: ['Expiration · days of inactivity', 1, 365],
    checkpoints: ['Context checkpoint · maximum number', 0, 64],
    spacing: ['Minimum range · tokens', 0, 65536],
    gpu: ['GPU layer', 0, 999],
    batch: ['Batch', 1, 4096],
    ubatch: ['Micro batch', 1, 2048],
    threads: ['CPU thread', 1, 128],
    flash: ['Flash Attention', 'toggle'],
    kv: ['KV precision', ['f16', 'q8_0', 'q4_0']],
    reuse: ['Minimum reuse · token', 0, 65536],
  },
}
// Vocab-only GGUF files have a valid magic and version but zero tensors.
export async function hasWeights(file) {
  const f = await open(file, 'r')
  try {
    const header = Buffer.alloc(24)
    const { bytesRead } = await f.read(header, 0, 24, 0)
    if (bytesRead !== 24 || header.toString('ascii', 0, 4) !== 'GGUF') return false
    const version = header.readUInt32LE(4)
    if (version === 1) return header.readUInt32LE(8) > 0
    if (version === 2 || version === 3) return header.readBigUInt64LE(8) > 0n
    return header.readUInt32BE(4) === 3 && header.readBigUInt64BE(8) > 0n
  } finally {
    await f.close()
  }
}
export async function catalog(r) {
  const out = []
  async function visit(path, depth) {
    const entries=await readdir(path,{withFileTypes:true})
    if(r.cfg.shared&&entries.some(f=>f.isFile()&&/\.(partial|incomplete|part)$/.test(f.name)))return
    for (const f of entries) {
      if (f.name.startsWith('.')) continue
      const file = join(path, f.name)
      if (depth && f.isDirectory()) await visit(file, depth - 1)
      if (
        !f.isFile() ||
        !f.name.toLowerCase().endsWith('.gguf') ||
        /^(?:ggml-)?vocab[-_.]|mmproj|[-_.]mtp\b/i.test(f.name) ||
        (/-\d{5}-of-/.test(f.name) && !/-00001-of-/.test(f.name))
      )
        continue
      if (!(await hasWeights(file))) continue
      const id = file.slice(r.cfg.root.length).replace(/^\//, '').slice(0, -5)
      const m={id,label:f.name,file,bytes:(await stat(file)).size}
      m.moe=await inspectExperts(file)
      if(r.cfg.shared&&(/^mtp[._-]/i.test(f.name)||!await supportsGGUF(r.cfg,m.moe.arch)))continue
      m.bytes=await transferSize(m).catch(()=>0)
      if(!m.bytes)continue
      if(m.moe.context>=512)m.cap=m.moe.context
      out.push(m)
    }
  }
  await visit(r.cfg.root, 2)
  return out
}
export async function check(r, p, id) {
  if (p.ubatch && p.batch && p.ubatch > p.batch) throw Error('The micro batch surpasses the batch.')
  const help = await r.cli(['--help'], 10000)
  r.moeCaps=capabilities(help)
  const model=r.models?.find(x=>x.id===id)
  if(model)planExperts(r.moeTrial||p,model,r.moeCaps,r.rpcConfig?.enabled)
  if(r.rpcConfig?.enabled){
    if(r.rpcConfig.role==='worker')throw Error('Worker only. Change role in Cluster before using chat.')
    if(!protocol(r.exe)||!help.includes('--rpc')||!help.includes('--device'))throw Error('Rebuild llama.cpp with RPC in Installation.')
    if(r.rpcConfig.role==='both'){
      const devices=await r.cli(['--list-devices'],15000)
      r.rpc.metal=devices.match(/(?:^|\s)((?:MTL|Metal)\d+):/im)?.[1]
      if(!r.rpc.metal)throw Error('Metal device not detected. Use Coordinator only or check the build.')
    }
    if(p.gpu===0)throw Error('Set GPU layers to Auto or a positive number for distributed inference.')
  }
  if (!help.includes('--api-key-file'))
    throw Error('Update llama.cpp. To start it safely you need --api-key-file.')
  for(const [key,flag] of [['checkpoints','--ctx-checkpoints'],['spacing','--checkpoint-min-step'],['flash','--flash-attn']]){
    if(p[key]!=null&&!help.includes(flag))throw Error('Option '+flag+' Not available. Use Auto.')
  }
  r.kvFlags=['--cache-type-k','--cache-type-v'].every(f=>help.includes(f))
  if(p.kv&&p.kv!=='f16'&&!r.kvFlags)throw Error('KV compression not supported by this build.')
  const flags=new Set(help.split(/\s+/))
  r.diskSupport=['--cache-disk','--cache-disk-max-size','--cache-disk-min-tokens','--cache-ram'].every(f=>flags.has(f))
  if(p.storage==='persist'&&!r.diskSupport)throw Error('This llama.cpp build does not offer persistent cache with limits. Select Temporary or update the build.')
  r.corsFlags = [
    ...(help.includes('--cors-origins') ? ['--cors-origins', 'localhost'] : []),
    ...(help.includes('--no-cors-credentials') ? ['--no-cors-credentials'] : []),
  ]
  r.disableWebUI = help.includes('--no-ui') ? '--no-ui' : help.includes('--no-webui') ? '--no-webui' : null
  if (!help.includes('--port') || !help.includes('--host'))
    throw Error('Check the version of llama-server.')
  if (p.reuse != null && !help.includes('--cache-reuse'))
    throw Error('Reuse not available. Leave the field empty.')
}
export async function transferSize(m){
  const shards=/-00001-of-(\d{5})\.gguf$/i.exec(m.file)
  if(!shards)return m.bytes||0
  const count=Number(shards[1])
  if(count<1||count>999)return 0
  let size=0
  for(let i=1;i<=count;i++){
    const file=m.file.slice(0,shards.index)+'-'+String(i).padStart(5,'0')+shards[0].slice(6)
    size+=(await stat(file)).size
  }
  return size
}
export async function start(r, loading = () => {}) {
  const p = r.profile,
    m = r.models.find((x) => x.id === r.requested)
  if (!m) throw Error('Choose a GGUF.')
  const args = [
    '-m',
    m.file,
    '--alias',
    m.id,
    '--host',
    '127.0.0.1',
    '--port',
    String(r.port),
    '-c',
    String(p.ctx),
    '-np',
    '1',
  ]
  for (const [k, v] of Object.entries({
    checkpoints:'--ctx-checkpoints',spacing:'--checkpoint-min-step',
    gpu: '-ngl',
    batch: '-b',
    ubatch: '-ub',
    threads: '-t',
    reuse: '--cache-reuse',
  }))
    if (p[k] != null) args.push(v, String(p[k]))
  if (p.flash != null) args.push('-fa', p.flash ? 'on' : 'off')
  if (p.kv&&r.kvFlags!==false) args.push('-ctk', p.kv, '-ctv', p.kv)
  const localMoE=m.moe?.experts>1&&!r.rpcConfig?.enabled
  const pressure=localMoE&&p.moeMode!=='standard'?(await systemMemory()).pressure:undefined
  const {args:extra,env,...settings}=planExperts(r.moeTrial||p,m,r.moeCaps,r.rpcConfig?.enabled,undefined,pressure)
  args.push(...extra)
  r.expertTail=''
  r.expertRun=localMoE?{id:m.id,...settings}:null
  if(r.rpcConfig?.enabled){
    const plan=await r.rpc.connect(r.rpcConfig,protocol(r.exe),name=>{
      r.issue='Lost '+name+'. Verify the last response, then restart. No request was replayed.'
      r.ready=false
      r.child?.kill('SIGTERM')
    },await transferSize(m),{sizes:await inspectLayers(m.file),gpu:p.gpu})
    args.push(...plan.args)
    if(p.gpu==null)args.push('-ngl','999')
    r.rpcTopology=plan.topology
  }
  if(p.storage==='persist'){
    if(!r.diskSupport)throw Error('Check persistent cache support first.')
    const dir=await llamaCache(r,m)
    args.push('--cache-disk',dir,'--cache-disk-max-size',String(p.diskLimit??4096),'--cache-disk-min-tokens',String(p.diskMin??128),'--cache-ram','512')
  }
  if (r.disableWebUI) args.push(r.disableWebUI)
  const key = randomBytes(32).toString('hex')
  r.temp = await mkdtemp(join(tmpdir(), 'lim-llama-'))
  const file = join(r.temp, 'auth')
  await writeFile(file, key + '\n', { flag: 'wx', mode: 0o600 })
  Object.defineProperty(r, 'auth', {
    value: { Authorization: 'Bearer ' + key },
    configurable: true,
    enumerable: false,
  })
  args.push('--api-key-file', file, ...(r.corsFlags || []))
  try {
    if(r.rpcTopology&&!r.rpc.links)throw Error('Worker disconnected during startup.')
    await r.spawn(args,r.rpcTopology?{GGML_RPC_NO_RDMA:'1',GGML_RPC_NO_COMM:'1'}:env)
    loading()
    await r.wait('/health')
    const roster = await r.api('/v1/models')
    if (!roster?.data?.some(row => row.id === m.id))
      throw Error('llama.cpp does not confirm the selected GGUF.')
    const probe = await fetch('http://127.0.0.1:' + r.port + '/v1/models', {
      redirect: 'error',
      signal: AbortSignal.timeout(3000),
    })
    await probe.body?.cancel()
    if (![401, 403].includes(probe.status))
      throw Error('llama.cpp build does not confirm API protection.')
  } finally {
    await unlink(file).catch(() => {})
  }
  r.context = (await r.api('/props').catch(() => null))?.default_generation_settings?.n_ctx || p.ctx
}
export async function load(r, id) {
  if (id !== r.requested) throw Error('Restart with the GGUF selected.')
}
export function observe(r,text){
  observeExperts(r,text)
  if(r.profile?.storage!=='persist')return
  const scan=/disk prompt cache [^\r\n]+: (\d+) prompts?,/.exec(text)
  if(scan)r.diskEntries=Number(scan[1])
  if(/\bloaded prompt with \d+ tokens from disk,/.test(text))r.diskRead=true
}
export function chat(r, b) {
  b.cache_prompt = true
  b.chat_template_kwargs = { enable_thinking: r.profile.thinking }
  return { path: '/v1/chat/completions', body: b }
}
