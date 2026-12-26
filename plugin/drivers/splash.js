import {inspectCache} from './splash-cache.js'
import {randomBytes,createHash} from 'node:crypto'
import {execFile} from 'node:child_process'
import {mkdir,readdir,lstat} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {basename,dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {folders,mlxProblem} from './model-files.js'
import {catalog as ggufs,transferSize} from './llamacpp.js'

export const definition={
  name:'Splash',exe:'splash',provider:'splash-local',port:8119,gateway:8019,needsRoot:true,
  note:'Build Splash in Installation or select its compiled launcher.',
  fields:{
    metalGiB:['Metal memory budget · GiB',1,1024],
    kvFormat:['KV storage',['int8','bf16','nvfp4','q4_gs32_zpf16']],
    expertGiB:['Expert store · GiB (blank for adaptive)',1,1024],
    verifyRows:['DFlash2 verification',['auto','all']],
    prefixMode:['Persistent prefix cache',['auto','off','custom']],
    diskGiB:['Custom quota · GiB',0,512],
  }
}
export function ready(exe){
  if(!exe||!['.venv/bin/python','build/splash','build/splash.metallib','install/local.py'].every(f=>existsSync(join(dirname(exe),f))))
    return 'Select the Splash launcher in a complete Metal build.'
}
function environment(r){
  const base=r.cfg.cacheHome||join(dirname(r.exe),'Cache')
  return {HOME:base,HF_HOME:join(base,'hf'),HF_HUB_CACHE:join(base,'hf/hub'),SPLASH_DATA_DIR:join(base,'data'),
    HF_HUB_DISABLE_TELEMETRY:'1',HF_HUB_OFFLINE:'1',PIP_DISABLE_PIP_VERSION_CHECK:'1',PYTHONDONTWRITEBYTECODE:'1',PYTHONNOUSERSITE:'1'}
}
const probe=fileURLToPath(new URL('./splash_probe.py',import.meta.url))
async function inspect(r,paths,drafts,download,signal){
  const cwd=dirname(r.exe),env=environment(r)
  await mkdir(env.HOME,{recursive:true,mode:0o700})
  if(download)delete env.HF_HUB_OFFLINE
  return new Promise((ok,fail)=>{
    const child=execFile(join(cwd,'.venv/bin/python'),['-IB',probe],{
      env:{PATH:'/usr/bin:/bin:/usr/sbin:/sbin',LANG:'en_US.UTF-8',...env},
      cwd,signal,timeout:download?3600000:120000,maxBuffer:4194304
    },(err,out,log)=>{
      if(err)return fail(Error(signal?.aborted?'Download cancelled.':'Splash · '+(log.trim().split('\n').pop()?.replace(/https?:\/\/\S+/g,'[URL]').slice(0,200)||'Check Python and the Metal build.')))
      try{ok(JSON.parse(out))}catch{fail(Error('Invalid Splash inspection result.'))}
    })
    child.stdin.on('error',()=>{})
    child.stdin.end(JSON.stringify({paths,drafts,download}))
  })
}
export async function catalog(r){
  if(!r.cfg.exe)return []
  r.detect?.()
  if(ready(r.exe))return []
  const root=r.cfg.root,targets=await ggufs({cfg:{root,shared:true}})
  for(const t of targets){t.format='GGUF';t.bytes=await transferSize(t)}
  const dirs=await folders(root),drafts=[]
  for(const dir of [root,...dirs]){
    const draft=join(dir,'DFlash2')
    if((await lstat(draft).catch(()=>null))?.isDirectory()&&existsSync(join(draft,'config.json')))drafts.push(draft)
    if(dir===root||!existsSync(join(dir,'config.json'))||await mlxProblem(dir))continue
    let bytes=0
    for(const f of await readdir(dir,{withFileTypes:true}))if(f.isFile()&&f.name.endsWith('.safetensors'))bytes+=(await lstat(join(dir,f.name))).size
    targets.push({file:dir,label:basename(dir),format:'MLX',bytes})
  }
  if(!targets.length)return []
  const rows=await inspect(r,targets.map(t=>t.file),drafts)
  const out=[]
  for(const [i,t] of targets.entries()){
    const {family,repo,ready:available,draft,draftBytes,native,issue,experts,thinking,kv,cap}=rows[i]
    if(issue?.includes('Metal device unavailable'))throw Error(issue)
    if(!family)continue
    const id=t.format.toLowerCase()+'-'+t.label.replace(/\.gguf$/i,'').replace(/[^\w.-]/g,'-').slice(0,78)+'-'+createHash('sha256').update(t.file.slice(root.length)).digest('hex').slice(0,8)
    out.push({...t,id,draft,cap,splash:{family,repo,draftBytes,native,experts,thinking,kv,ready:available}})
  }
  return out
}
export async function prepare(r,repo,signal){
  if(!/^incoai\/[\w.-]+$/.test(repo))throw Error('Unknown draft publisher.')
  const models=await catalog(r)
  const target=models.find(m=>m.splash.repo===repo&&!m.splash.ready)
  if(!target)throw Error('No matching missing draft. Refresh the catalog.')
  await inspect(r,[target.file],[],repo,signal)
  const fresh=await catalog(r)
  if(!fresh.find(m=>m.id===target.id)?.splash.ready)throw Error('Refresh the library and check the draft.')
  r.models=fresh
}
export function check(r,p,id){
  if(!id)return
  const model=r.models.find(m=>m.id===id)
  if(!model?.splash?.ready)throw Error('Open Splash → Service to prepare the DFlash2 draft before starting.')
  if(p.kvFormat&&!model.splash.kv.includes(p.kvFormat))throw Error('Choose a KV format available for this family.')
  if(p.expertGiB&&!model.splash.experts)throw Error('This model has no routed experts.')
  if(p.expertGiB&&p.metalGiB&&p.expertGiB>=p.metalGiB)throw Error('Leave room in the Metal budget for the model and context.')
}
export function args(r,m){
  const p={...r.profile,diskGiB:r.prefixLimit??r.profile.diskGiB}
  return ['serve','--offline','--model','local/'+m.id,'--model-dir',m.file,...(m.draft?['--draft-model',m.draft]:[]),
    '--max-context',String(p.ctx),'--language-only','--max-concurrent-requests','1',
    ...(p.metalGiB?['--max-memory',p.metalGiB+'G']:[]),...(p.kvFormat?['--kv-format',p.kvFormat]:[]),
    '--verify-rows',p.verifyRows||'auto',...(p.expertGiB?['--expert-memory',p.expertGiB+'G']:[]),
    '--max-cache-disk',p.diskGiB?p.diskGiB+'G':'0',...(p.diskGiB?['--persistent-cache','--cache-dir',join(environment(r).HOME,'prefix',m.id)]:[]),
    '--host','127.0.0.1','--port',String(r.port)]
}
export async function start(r,loading){
  check(r,r.profile,r.requested)
  const m=r.models.find(m=>m.id===r.requested)
  delete r.cacheInfo
  delete r.last
  r.prefixLimit=(await inspectCache(r,m.id,r.profile,true)).limit
  const key=randomBytes(32).toString('hex')
  r.auth={Authorization:'Bearer '+key}
  await r.spawn(args(r,m),{...environment(r),SPLASH_API_KEY:key})
  loading()
  await r.wait('/v1/models')
  const listing=await r.api('/v1/models')
  if(!listing.data?.some(item=>item.id==='local/'+m.id))throw Error('Splash did not confirm the requested model.')
  const unauthenticated=await fetch('http://127.0.0.1:'+r.port+'/v1/models',{redirect:'error',signal:AbortSignal.timeout(3000)})
  await unauthenticated.body?.cancel()
  if(![401,403].includes(unauthenticated.status))throw Error('Splash could not confirm API authentication.')
  const status=await r.api('/status').catch(()=>null)
  r.splashStats={...metrics(status),at:Date.now()}
  r.context=Math.min(r.profile.ctx,Number(status?.maximum_context_tokens)||r.profile.ctx)
}
export async function load(r,id){
  if(id!==r.requested)throw Error('Restart Splash with the selected model.')
}
export function chat(r,body){
  body.model='local/'+r.requested
  if(r.models?.find(m=>m.id===r.requested)?.splash?.thinking===false)delete body.chat_template_kwargs
  else body.chat_template_kwargs={enable_thinking:r.profile.thinking}
  return {path:'/v1/chat/completions',body}
}

export async function refresh(r){
  if(!r.ready||!r.child||r.readingStats)return
  const child=r.child
  r.readingStats=true
  try{
    const status=await r.api('/status',null,1200)
    if(r.ready&&r.child===child)r.splashStats={...metrics(status),at:Date.now()}
  }finally{r.readingStats=false}
}
export function metrics(status){
  const n=x=>Number.isFinite(x)&&x>=0?x:undefined
  const s=status?.streamed_experts,usage=status?.metrics
  return {drafted:n(usage?.drafted_tokens),accepted:n(usage?.accepted_draft_tokens),
    peak:n(status?.memory_actual?.peak_bytes),resident:n(s?.resident),slots:n(s?.slots),
    read:n(s?.decode?.read_bytes),prefill:n(s?.prefill?.read_bytes)}
}
