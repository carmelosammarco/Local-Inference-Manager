import {exoImports} from './shared-models.js'
import {checkAllocation} from '../health.js'
import {randomUUID} from 'node:crypto'
import {tmpdir} from 'node:os'
import {constants} from 'node:fs'
import {open,mkdir,access,lstat,mkdtemp,symlink,readdir} from 'node:fs/promises'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {setTimeout as delay} from 'node:timers/promises'

export const definition={name:'EXO',exe:'exo',port:52415,gateway:8017,provider:'exo-local',
  needsRoot:true,fields:{},note:'Connect EXO in its .venv environment and select LLMs.'}
const bridge=fileURLToPath(new URL('./exo_bridge.py',import.meta.url))
const requireOk=(v,msg)=>{if(!v)throw Error(msg)}
export const roles=['main','worker','control']
export function settings(c){
  requireOk(roles.includes(c.role),'Choose a role for this Mac in EXO → Manage → Service and select Save node.')
  requireOk(/^[a-zA-Z0-9_-]{1,48}$/.test(c.namespace||''),'Use 1–48 letters, numbers, hyphens, or underscores.')
  return {role:c.role,namespace:c.namespace,online:c.online!==false}
}
const python=r=>join(dirname(r.exe),'python3')
export async function check(r){
  await access(resolve(dirname(r.exe),'../../dashboard/build/index.html')).catch(()=>{throw Error('Missing dashboard/build. Build EXO from Installation.')})
  await access(python(r)).catch(()=>{throw Error('EXO requires Python in .venv/bin.')})
}
export async function status(r){
  try{
    const s=await r.api('/_lim/status',null,2200)
    requireOk(s?.me&&s.leader&&Array.isArray(s.instances)&&Array.isArray(s.nodes)&&Number.isInteger(s.active),'EXO status incomplete.')
    if(s.dashboard&&s.instances.some(x=>x.deployment===s.dashboard))r.owned=s.dashboard
    r.cluster=s
    return s
  }catch(e){r.cluster=null;throw e}
}
export function manifest(c){
  if(typeof c?.build!=='string'||!c.build.length||c.build.length>220||/[\x00-\x1f]/.test(c.build)||!Number.isSafeInteger(c.wire)||c.wire<0)return null
  return {format:'lim/exo-1',build:c.build,wire:c.wire,
    ...(/^[0-9a-f]{40}$/.test(c.commit)?{commit:c.commit}:{}),
    ...(/^[0-9a-f]{64}$/.test(c.lock)?{lock:c.lock}:{})}
}
const waits={
  DeviceAway:'A required node is offline. Reconnect it or check placement in the EXO dashboard.',
  NoDevicesWithFiles:'No available node has the model files. Check Downloads in EXO.',
  NotEnoughDevices:'Too few nodes have this model. Check Downloads and node availability in EXO.',
  DoesNotFit:'Not enough memory on the available nodes. Free memory or choose a smaller model.'
}
export function savedState(s){
  if(!s?.primary||!s.stable||s.instances.length||!s.deployments?.length)return null
  const [d]=s.deployments
  if(s.deployments.length!==1||!d.model||!/^[a-zA-Z0-9_-]+$/.test(d.id||''))
    return {label:'Check dashboard',reason:'Review the saved deployments in the EXO dashboard before loading a model.'}
  if(d.hold==='Restored')return {label:'Paused',model:d.model,reason:'Select to resume. Choosing another model replaces this saved launch.'}
  if(d.hold)return {label:'Paused',model:d.model,reason: d.hold==='CrashLoop'||d.hold==='StartFailed'
    ? 'EXO paused this model after repeated failures. Check the dashboard before resuming manually.'
    : 'Resume this model manually in the EXO dashboard.'}
  return {label:'Waiting',model:d.model,reason:waits[d.waiting]||'EXO is preparing this deployment. Check placement in the dashboard.'}
}
export function summary(s){
  if(!s)return null
  const saved=savedState(s)
  return {...(saved?{saved}:{}),count:s.nodes.filter(n=>n.state==='Alive').length,primary:s.primary,stable:s.stable,active:s.active,
    ...(manifest(s.compatibility)?{compatibility:manifest(s.compatibility)}:{}),
    ...(Number.isSafeInteger(s.compatibility?.other)&&s.compatibility.other>=0?{other:s.compatibility.other}:{}),
    ...(s.downloads?.length?{downloading:s.downloads.length}:{}),
    ...(s.instances?.some(x=>x.failed)?{failed:true}:s.instances?.some(x=>!x.ready)?{loading:true}:{})}
}
export function sender(s){
  requireOk(s.stable,'The cluster is reconnecting. Check the nodes before sending.')
  requireOk(s.primary&&s.me===s.leader,'Send requests from the coordinator elected by EXO.')
  requireOk(!s.active,'EXO is already processing a request.')
}
export async function authorize(r,signal){
  requireOk(r.cfg.role!=='worker','This Mac only offers resources.')
  let s=await status(r)
  // EXO can announce RunnerReady before the warmup task has cleared.
  const limit=Date.now()+3200
  while(signal&&s.active&&s.primary&&s.me===s.leader&&s.stable&&!s.sources?.length&&
      s.instances.some(x=>x.model===r.id&&x.ready)&&Date.now()<limit){
    await delay(160,null,{signal})
    s=await status(r)
  }
  signal?.throwIfAborted()
  sender(s)
  requireOk(s.instances.some(x=>x.model===r.id&&x.ready),'The model is not ready. Refresh the EXO catalog.')
}
export function risk(s){
  if(!s||!s.stable)return 'Cluster status uncertain. Exiting could interrupt another Mac.'
  const shared=s.instances.filter(x=>x.nodes.includes(s.me)&&(!s.primary||x.nodes.length>1)||s.primary&&x.nodes.some(n=>n!==s.me))
  if(!s.active&&!shared.length&&!s.downloads?.length)return ''
  const names=s.nodes.filter(x=>x.id!==s.me).map(x=>x.name).join(', ')
  const coordinator=s.nodes.find(n=>n.id===s.leader)?.name
  const sources=s.nodes.filter(n=>s.sources?.includes(n.id)).map(n=>n.name)
  const resources=s.nodes.filter(n=>shared.some(x=>x.nodes.includes(n.id))).map(n=>n.name)
  return [s.downloads?.length?'Download on this Mac · '+s.downloads.join(', '):'',s.active?(sources.length?'Request from · '+sources.join(', '):'Processing in progress. Request source not verifiable.'):shared.length?'Shared model.':'',
    coordinator?'Coordinator · '+coordinator:'',resources.length?'Resources · '+resources.join(', '):'',
    ...s.instances.map(x=>x.model),names?'Other nodes present · '+names:'', 'Leaving the cluster may interrupt work.'].filter(Boolean).join('\n')
}
export async function guardExit(r,afterRemoval=false){
  if(!r.alive||!r.ready)return
  let s=await status(r).catch(()=>null)
  // Never dismiss activity by age. Only give the last local runner time to
  // drain after a confirmed removal. Any remaining risk needs fresh consent.
  const deadline=performance.now()+1600
  while(afterRemoval&&s?.stable&&s.primary&&s.me===s.leader&&s.runnerOnly&&s.active===1&&
        s.nodes.length===1&&s.nodes[0].id===s.me&&!s.sources?.length&&!s.downloads?.length&&
        !s.instances.length&&s.deployments?.length===0&&performance.now()<deadline){
    await delay(100)
    s=await status(r).catch(()=>null)
  }
  const message=risk(s)
  if(!message){delete r.challenge;return}
  const signature=JSON.stringify([s?.leader,s?.stable,s?.sources,s?.downloads,s?.nodes.map(n=>[n.id,n.state]),s?.active,s?.instances])
  const prior=r.challenge
  if(prior&&prior.token===r.consent&&prior.signature===signature&&prior.until>Date.now()){delete r.challenge;return}
  const token=randomUUID()
  r.challenge={token,signature,until:Date.now()+30000}
  throw Object.assign(Error('EXO · Please confirm that you want to leave the cluster before switching engines.'),{exoChallenge:{message,token}})
}
export async function resident(r){
  const s=await status(r)
  return s.primary&&s.stable?s.instances.find(x=>x.ready)?.model||'':''
}
export async function catalog(r,current){
  if(r.cfg.role==='worker')return []
  if(!r.alive||!r.ready)return r.models||[]
  const s=current||await status(r)
  if(!s.primary||!s.stable)return []
  const {data}=await r.api('/v1/models?status=downloaded',null,15000)
  const list=data.filter(m=>m.id&&(!m.tasks||m.tasks.includes('TextGeneration'))).map(m=>({
    id:m.id,label:m.name||m.id,cap:m.context_length||m.contextLength,format:'MLX'}))
  for(const x of s.instances)if(x.ready&&!x.failed&&!list.some(m=>m.id===x.model))list.push({id:x.model,label:x.model})
  return list
}
export function placement(previews){
  const valid=previews.filter(p=>!p.error&&p.instance)
  requireOk(valid.length,'No distribution possible. Check model, memory, and nodes in the dashboard.')
  const size=p=>Object.keys(p.memory_delta_by_node||p.memoryDeltaByNode||{}).length
  const rdma=p=>Number((p.instance_meta||p.instanceMeta)==='MlxJaccl')
  return valid.sort((a,b)=>size(b)-size(a)||rdma(b)-rdma(a))[0].instance
}
export function modelPhase(s,target){
  const current=s?.instances?.[0]?.model||s?.deployments?.[0]?.model
  if(current&&current!==target)return 'Switching model'
  return s?.deployments?.[0]?.hold==='Restored'&&current===target&&!s.instances?.length?'Restoring model':'Loading model'
}

// Only the explicit picker may retire a saved launch. Automatic routing
// must never interpret an old session binding as a user selection.
export async function confirmReplacement(r,s,target){
  sender(s)
  const saved=s.deployments?.[0]
  const dormant=!s.instances.length&&saved?.hold==='Restored'&&!!savedState(s)?.model
  const old=dormant?{deployment:saved.id,model:saved.model}:s.instances[0]
  const resumed=r.resumed&&old?.deployment===r.resumed.id&&old.model===r.resumed.model
  const managed=!!old?.deployment&&old.deployment===r.owned
  const known=(resumed||managed)&&old.ready&&!old.failed&&s.instances.length===1&&!saved?.hold&&
    old.nodes?.length&&old.nodes.every(id=>s.nodes.some(n=>n.id===id))
  requireOk((dormant||known)&&s.deployments?.length===1&&saved.id===old.deployment&&
    Array.isArray(s.downloads)&&Array.isArray(s.sources)&&
    saved.model===old.model&&old.model!==target&&!saved.waiting&&
    s.nodes.some(n=>n.id===s.me)&&s.nodes.every(n=>n.state==='Alive')&&!s.sources?.length,
    'This EXO deployment is shared, external or busy. Manage it on its original coordinator.')
  requireOk(!r.autoJoinTarget&&(managed||r.explicitModel===target),'Select the new model in chat to replace the saved launch.')
  const peers=s.nodes.filter(n=>n.id!==s.me)
  const downloads=s.downloads||[]
  const guard={model:old.model,instance:old.id||'',nodes:s.nodes.map(n=>n.id).sort(),
    placement:[...(old.nodes||[])].sort(),downloads:[...downloads].sort()}
  const prior=r.replaceChallenge
  delete r.replaceChallenge
  if(!peers.length&&!downloads.length&&r.cfg.role==='main')return guard
  const signature=JSON.stringify([s.me,old.deployment,guard,target,r.cfg.namespace])
  if(prior&&prior.token===r.consent&&signature===prior.signature&&prior.until>Date.now())return guard
  const token=randomUUID()
  r.replaceChallenge={signature,token,until:Date.now()+30000}
  throw Object.assign(Error('Review the EXO model change.'),{exoChallenge:{
    title:'Switch EXO models?',token,
    message:['Replace '+old.model+' with '+target+'?',peers.length?'Connected nodes · '+peers.map(n=>n.name||n.id).join(', '):'',
      downloads.length?'Downloads in progress · '+downloads.join(', '):'',
      'This replaces the current launch and may interrupt shared work. Model files stay on disk.'].filter(Boolean).join('\n')}})
}
async function remove(r,id,guard){
  const res=await fetch('http://127.0.0.1:'+r.port+'/instance/'+encodeURIComponent(id),
    {method:'DELETE',headers:guard?{...r.auth,'X-LIM-Switch':encodeURIComponent(JSON.stringify(guard))}:r.auth,redirect:'error',signal:AbortSignal.timeout(30000)})
  await res.body?.cancel()
  if(!res.ok)throw Object.assign(Error(res.status===409?'EXO activity or placement changed. Refresh the picker and try again.':'EXO model release not confirmed.'),{httpStatus:res.status})
  for(let i=0;i<60;i++){
    const now=await status(r)
    if(!now.instances.length&&Array.isArray(now.deployments)&&!now.deployments.length){
      r.id='';r.owned=null;r.resumed=null
      r.pendingRemoval=id
      if(guard)sender(now)
      return
    }
    await delay(500)
  }
  throw Error('EXO model still present.')
}
// EXO v1 writes deployments.json by atomic rename. Reopen on each check.
// An empty list alone cannot distinguish an old snapshot from a recorded stop.
async function savedRemoval(dir,id){
  const file=await open(join(dir,'deployments.json'),constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK)
  try{
    const stat=await file.stat()
    if(!stat.isFile()||stat.size>8*1024*1024)return 'unreadable'
    const doc=JSON.parse(await file.readFile('utf8'))
    if(doc?.format!==1||!Array.isArray(doc.deployments)||!doc.removed||
       typeof doc.removed!=='object'||Array.isArray(doc.removed))return 'unknown format'
    if(doc.deployments.some(d=>typeof d?.deploymentId!=='string'))return 'unknown format'
    if(doc.deployments.some(d=>d.deploymentId===id))return 'still listed'
    return Object.hasOwn(doc.removed,id)&&typeof doc.removed[id]==='string'&&doc.removed[id].length?
      'confirmed':'missing removal record'
  }finally{await file.close()}
}
export async function verifyRemoval(dir,id,progress){
  if(!dir||!id)return 'missing node path or launch ID'
  const end=performance.now()+3000
  let reason='read timed out',waiting=false
  for(;;){
    if(end-performance.now()<1)return reason
    let timer
    try{
      const timeout=new Promise(resolve=>{
        timer=setTimeout(()=>resolve(reason),Math.max(0,end-performance.now()))
      })
      reason=await Promise.race([savedRemoval(dir,id),timeout])
    }catch(error){
      if(error.code==='EACCES'||error.code==='EPERM')return 'permission denied'
      reason=error.code==='ENOENT'?'missing file':'unreadable'
    }finally{clearTimeout(timer)}
    const left=end-performance.now()
    if(reason==='confirmed'||reason==='unknown format'||reason==='read timed out'||left<=0)return reason
    if(!waiting){waiting=true;progress?.('Checking saved state')}
    await delay(Math.min(100,left))
  }
}

export async function leave(r,progress){
  if(!r.alive||!r.ready)return
  if(!r.closing)await guardExit(r)
  const s=r.closing?await status(r).catch(()=>null):r.cluster
  const warn=reason=>'EXO · '+reason+' The previous model may return on restart. Check the EXO dashboard.'
  if(!s)return warn('Cluster status unavailable. No launch was removed.')
  if(r.owned&&s.primary&&s.stable&&!s.active&&s.instances.length===1&&s.instances[0].deployment===r.owned){
    try{
      await remove(r,r.owned)
    }catch(error){
      // A new task or placement may need fresh user consent before leaving.
      if(error.httpStatus===409&&!r.closing)throw error
      const why=error.httpStatus?'HTTP '+error.httpStatus:error.name==='TimeoutError'?'request timed out':'unconfirmed response'
      return warn('Could not confirm launch removal ('+why+').')
    }
  }
  // Also cover an explicit deferred switch followed immediately by Stop.
  if(r.pendingRemoval&&!r.resumed&&!r.owned){
    let waited=false
    const reason=await verifyRemoval(r.privateDir,r.pendingRemoval,phase=>{
      waited=true
      progress?.(phase)
    })
    // A transfer or shared job may have started while EXO was writing.
    if(!r.closing&&!risk(s)&&(waited||r.cluster?.active))await guardExit(r,reason==="confirmed")
    if(reason!=='confirmed')return warn('Could not verify the saved stop ('+reason+').')
  }
}
export async function activate(r,id,loading,defer,starting){
  const c=settings(r.cfg)
  if(!r.alive){
    r.owned=null
    delete r.pendingRemoval
    r.resumed=null
    r.cluster=null
    starting()
    const secret=randomUUID()
    await mkdir(r.privateDir,{recursive:true,mode:0o700})
    r.auth={Authorization:'Bearer '+secret}
    const args=['-IB',bridge,'--api-port',String(r.port),'--namespace',c.namespace,
      ...(c.online?[]:['--offline']),...(c.role==='worker'?['--no-api']:['--force-master']),
      ...(c.role==='control'?['--no-worker']:[])]
    const downloads=r.cfg.shared?join(r.cfg.root,'EXO'):r.cfg.root
    if(r.cfg.shared){
      requireOk(!r.cfg.root.includes(':'),'EXO requires a library path without colons.')
      await mkdir(downloads,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST')throw e})
      requireOk((await lstat(downloads)).isDirectory(),'EXO downloads require a real folder.')
      // EXO considers descendants of a read-only root read-only as well. Export
      // only normalized model directories to its temporary read-only view.
      r.temp=await mkdtemp(join(tmpdir(),'lim-exo-models-'))
      r.imported=new Map()
      for(const [path,entry] of await exoImports(r.cfg.root,r.cfg.exoAliases)){
        if(entry.issue||entry.download)continue
        await symlink(path,join(r.temp,entry.id.replace('/','--')),'dir')
        r.imported.set(entry.id,path)
      }
    }
    await r.spawn(args,{EXO_MAX_CONCURRENT_REQUESTS:'1',EXO_HOME:r.privateDir,EXO_RUNTIME_DIR:r.privateDir,EXO_DEFAULT_MODELS_DIR:downloads,
      HF_HOME:join(r.privateDir,'hf'),EXO_MODELS_DIRS:'',EXO_MODELS_READ_ONLY_DIRS:r.cfg.shared?r.temp:'',EXO_OFFLINE:String(!c.online),EXO_DASHBOARD_DIR:resolve(dirname(r.exe),'../../dashboard/build'),
      LIM_EXO_KEY:secret,LIM_EXO_PORT:String(r.port)},python(r))
    try{
      await r.wait('/_lim/status')
      r.ready=true
      let s
      for(let i=0;i<32;i++){
        s=await status(r)
        if(c.role==='worker'||s.primary&&s.stable&&i>=5||s.me!==s.leader)break
        await delay(450)
      }
      r.models=await catalog(r,s);r.catalogRead=true
    }catch(e){if(!r.ready)await r.stop();throw e}
  }
  if(!id){r.id=await resident(r);r.pendingModel=null;return}
  requireOk(c.role!=='worker','This Mac only offers resources.')
  requireOk(r.models.some(m=>m.id===id),'Update the available models in the cluster.')
  let s=await status(r)
  // Allow the short tail of a prior request to settle. Never force a busy switch.
  if(r.explicitModel===id&&s.active&&!s.downloads?.length){
    const until=Date.now()+3200
    while(s.active&&s.stable&&s.primary&&s.me===s.leader&&Date.now()<until){
      await delay(250)
      s=await status(r)
    }
  }
  sender(s)
  if(r.autoJoinTarget)requireOk(startupTarget(s,r.models,r.autoJoinTarget,r.cfg)===id,'Cluster changed. Select the model again.')
  const phase=modelPhase(s,id)
  let saved=savedState(s)
  if(saved){
    requireOk(saved.model&&s.deployments[0].hold==='Restored',saved.reason)
    if(saved.model!==id){
      const guard=await confirmReplacement(r,s,id)
      await remove(r,s.deployments[0].id,guard)
      saved=null
    }
  }
  if(s.instances.length>1)throw Error('Multiple instances are running. Review them in the EXO dashboard.')
  const old=s.instances.find(x=>x.model!==id)
  if(old){
    const guard=await confirmReplacement(r,s,id)
    await remove(r,old.deployment,guard)
  }
  r.pendingModel=null
  if(defer&&!s.instances.some(x=>x.model===id)){r.id='';r.pendingModel=id;return}
  loading(phase)
  if(!s.instances.some(x=>x.model===id)){
    if (c.role==='main') await checkAllocation(undefined,r.protection?.mode())
    try{
      if(saved){
        // A restored deployment belongs to EXO. Never delete it on LIM shutdown.
        await r.api('/deployments/'+s.deployments[0].id+'/resume',{},90000)
        r.owned=null
        r.resumed={id:s.deployments[0].id,model:id}
      }else{
        const plan=await r.api('/instance/previews?model_id='+encodeURIComponent(id),null,30000)
        const instance=placement(plan.previews)
        const result=await r.api('/instance',{instance},90000)
        r.owned=result.deployment_id||result.deploymentId||null
      }
    }catch(error){
      if(!/HTTP 409$/.test(error.message))throw error
      const now=await status(r)
      sender(now)
      if(now.instances.length!==1||now.instances[0].model!==id)
        throw Error('EXO state changed. '+(savedState(now)?.reason||'Refresh the catalog and check the dashboard.'))
    }
  }
  for(let i=0;i<300&&r.alive;i++){
    const current=await status(r)
    requireOk(current.primary&&current.stable&&current.me===current.leader,'The coordinator has changed.')
    const pending=savedState(current)
    if(pending&&(!pending.model||pending.model!==id))throw Error('EXO placement changed. Check the dashboard.')
    if(pending&&current.deployments[0].hold&&current.deployments[0].hold!=='Restored')throw Error(pending.reason)
    if(pending&&i>=5&&(current.deployments[0].waiting||current.deployments[0].hold))
      throw Error(current.deployments[0].hold==='Restored'?'EXO has not confirmed the resume. Check the dashboard.':pending.reason)
    const x=current.instances.find(x=>x.model===id)
    if(x?.failed)throw Error('EXO didn\'t load the model. Check memory, weights and nodes in the dashboard.')
    if(x?.ready){requireOk(current.instances.length===1,'Multiple instances detected. Check the EXO dashboard.');r.id=id;r.pendingModel=null;return}
    await delay(1000)
  }
  throw Error('EXO has not confirmed the load. Check the dashboard.')
}
export function chat(r,b){
  b.enable_thinking=!!r.profile.thinking
  return {path:'/v1/chat/completions',body:b}
}

// Resolve only from the elected coordinator's fresh, downloaded catalog.
// Never turn an explicit pause, an ambiguous placement or a crash into a retry.
export function chatTarget(s,models,previous){
  if(!s?.stable||!s.primary||s.me!==s.leader||s.active||!Array.isArray(s.instances)||!Array.isArray(s.deployments)||s.instances.length>1||s.deployments.length>1)return ''
  const ids=new Set(models.map(m=>m.id))
  const [instance]=s.instances
  if(instance)return instance.ready&&!instance.failed&&ids.has(instance.model)?instance.model:''
  if(s.deployments?.length){
    const saved=savedState(s)
    return s.deployments[0].hold==='Restored'&&ids.has(saved?.model)?saved.model:''
  }
  if(ids.has(previous))return previous
  return ids.size===1?models[0].id:''
}


export function startupTarget(s,models,previous,cfg){
  if(cfg.role==='worker')return ''
  if(cfg.startup==='resume')return chatTarget(s,models,previous)
  if(cfg.startup!=='preferred'||!models.some(m=>m.id===cfg.preferred))return ''
  // A conflicting deployment or missing preference must never load a fallback.
  return chatTarget(s,models,cfg.preferred)===cfg.preferred?cfg.preferred:''
}
