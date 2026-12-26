import {existsSync} from 'node:fs'
import {totalmem} from 'node:os'
import {createHash} from 'node:crypto'
import {ensureDirectory} from './library.js'
import {dirs,project,pruneDeletedBuilds,defaultLibrary,localKeys,scopeLibrary} from './readiness.js'
import {scaffold,prepareHome} from './install.js'
import {acquire,origin,prerequisites,revision,workspace,repos} from './install.js'
import {sourceRoot,buildSource} from './source.js'

const check=(v,m)=>{if(!v)throw Error(m)}
export function policyId(k,id){return createHash('sha256').update(JSON.stringify([k,id])).digest('hex')}
const canonical=(m,k)=>m.runs[k]?.d.provider||'colibri-local'
export function preferences(m,k){
 return {link:true,sync:true,...m.cfg.linkPrefs?.[k]}
}
export function connection(m,k,info){
 const p=canonical(m,k),route=info?.routes.get(p)
 const ids=new Set(m.list(k).filter(x=>k!=='splash'||x.splash?.ready).map(x=>x.id))
 const known=new Set(route?.models.map(x=>x.id))
 return {...preferences(m,k),error:m.linkErrors?.[k],registered:!!route,
  pending:[...ids].filter(id=>!known.has(id)).length,
  obsolete:route?[...known].filter(id=>!ids.has(id)):[],
  revision:route?.section.revision,canonical:p,
  credential:route?.cfg.apiKeyEnv||route?.cfg.apiKey?'Configured':m.provisioned?.[k]?'Verified':'Unverified'}
}
export async function connect(m,k){
 const pref=preferences(m,k)
 if(!pref.link||!m.bridge?.()||!m.list(k).length)return
 try{
  const info=m.refreshRoutes()
  check(info,'Harness settings not available. Check Models.')
  const p=canonical(m,k)
  check(!info.conflicts.has(p),'More providers on the gateway. Check Models.')
  if(!pref.sync&&info.routes.has(p)){
    await m.sync(k,true)
    return
  }
  await m.sync(k)
  ;(m.linkErrors??={})[k]=''
 }catch(e){(m.linkErrors??={})[k]=e.message.slice(0,200)}
}
export async function prune(m,k,x){
 const r=m.runs[k]
 check(x.confirm===true&&Array.isArray(x.ids)&&x.ids.length,'Select the recordings to remove.')
 check(!m.agentBusy?.(),'Wait for the end of the turn.')
 if(r&&!r.d.needsRoot&&!r.d.offlineCatalog&&k!=='unsloth')check(r.alive&&r.ready,'Start the service first.')
 await m.readCatalog(k)
 const p=canonical(m,k),info=m.refreshRoutes(),route=info?.routes.get(p)
 check(route&&route.provider===p&&!info.conflicts.has(p)&&route.section.revision!=null&&route.section.revision===x.revision,'Modified or ambiguous link. Update.')
 const current=new Set(m.list(k).map(a=>a.id))
 check(current.size,'Empty or unverifiable catalog. No removal.')
 const ids=new Set(x.ids)
 check([...ids].every(id=>!current.has(id)&&route.models.some(a=>a.id===id)&&id!==r?.id&&id!==m.waiting(k)&&!(k==='colibri'&&id===m.engine.id)),'Catalog changed. Update.')
 const keep=route.models.filter(row=>!ids.has(row.id))
 check(keep.length,'Connect an available model first.')
 await m.bridge().settings.mutate(route.section.ns,[{op:'set',path:[...route.path,'models'],value:keep}],route.section.revision)
 m.message='Removed only the recordings selected in Models.'
}
export function status(m,k){
 let source=m.cfg.sources?.[k]
 if(source)try{sourceRoot(k,source.source)}catch{source=undefined}
 return {source,repo:repos[k],checks:m.requirements?.[k],update:m.upstream?.[k]}
}
export function startInstall(m,k,x){
 check(Object.hasOwn(repos,k),'Engine not installable from sources.')
 const base=m.cfg.library||defaultLibrary()
 const controller=new AbortController(),signal=controller.signal
 const stage=s=>{m.stage=s}
 check(!m.busy&&!m.buildTask&&!m.agentBusy?.()&&!m.inflight&&!m.closing,'Wait for the end of the work in progress.')
 m.buildTask=m.exclusive(async()=>{
  m.cancel=controller
  try{
   if(x.action==='requirements'){
    stage('Requirements control')
    ;(m.requirements??={})[k]=await prerequisites(k,existsSync(base)?base:'/',x,signal)
    m.message=m.requirements[k].join(' · ')
    return
   }
   if(x.action==='upstream'){
    stage('GitHub control')
    const details={}
    const remote=await revision(k,x,signal,details)
    ;(m.upstream??={})[k]={...details,sha:remote,repo:x.repo,ref:x.ref||'HEAD',date:Date.now()}
    m.message=remote===m.cfg.sources?.[k]?.sha?'You have already downloaded this version.':'GitHub verification completed.'
    return
   }
   check(x.confirm===true,'Confirm the sources and build.')
   check(m.active!==k&&!m.live(k)&&!m.remote[k],'Turn off the engine first.')
   const {repo}=origin(k,x.repo,x.ref||'HEAD')
   check(repo===repos[k]||x.trust===x.repo,'Confirm the custom repository.')
   let record=m.cfg.sources?.[k]
   if(!x.retry){
    check(existsSync(base),'Choose a folder for the engines.')
    if(x.compile!==false){
      stage('Requirements control')
      const list=await prerequisites(k,base,x,signal)
      ;(m.requirements??={})[k]=list
      check(!list.some(a=>a.startsWith('×')),list.filter(a=>a.startsWith('×')).join(' · '))
    }
    record=await acquire(k,x,base,signal,stage,dirs(m.cfg,base))
    pruneDeletedBuilds(m.cfg,base)
    ;(m.cfg.sources??={})[k]=record
    m.save()
   }
   check(record,'Download the sources first.')
   if(x.retry){
     check(x.source===record.source,'Sources changed. Refresh the panel.')
     sourceRoot(k,record.source)
     const home=project(base,k,m.cfg)
     if(record.output===home+'/Builds'&&record.root===(dirs(m.cfg,base).models||home+'/LLMs'))await prepareHome(home,dirs(m.cfg,base).models)
     pruneDeletedBuilds(m.cfg,base)
   }
   if(x.compile===false){m.message='Saved sources. LLMs ready. Press Build to complete.';return}
   const previous=m.cfg[k]||{}
   const root=x.keepRoot&&(k==='colibri'?m.engine.cfg.root:previous.root)||record.root
   const kind=k==='splash'?'Splash · Metal':k==='exo'?'EXO · MLX':k==='omlx'?(x.basic?'MLX base':'MLX+Metal'):x.basic?'CPU':'Metal'
   const name=(k==='colibri'?(x.selective===true?'Selective · ':'Complete · '):'')+kind+' · '+new Date().toLocaleString('en-US',{dateStyle:'medium',timeStyle:'short'})
   let label=name,i=1
   while(m.cfg.installs[k]?.some(v=>v.label===label))label=name+' ('+(++i)+')'
   const cfg=m.versionConfig(k,{exe:record.source,root,port:previous.port,label})
   const built=await buildSource(k,{...cfg,privateRust:k==='exo'&&x.privateRust===true,basic:x.basic===true,selective:k==='colibri'&&x.selective===true},record.output,stage,signal)
   signal.throwIfAborted()
   stage('Verification and registration')
   built.detail+=' · '+record.repo+' · '+(record.sha||record.hash).slice(0,12)
   built.origin={...record,basic:x.basic===true}
   await m.saveVersion(k,built,built)
   if(x.apply!==false){
    signal.throwIfAborted()
    await m.useVersion(k,built)
   }
  }finally{m.cancel=null}
 }).catch(e=>{m.message=signal.aborted?'Operation canceled.':e.message.slice(0,320)}).finally(()=>{m.buildTask=null})
}
export async function makeRoot(m,x){
 check(!localKeys.some(k=>m.active===k||m.live(k))&&!m.agentBusy?.(),'Turn off the folder engine first.')
 const path=await workspace(x.path,x.create===true)
 if(x.shared||m.cfg.sharedLayout){
   const cfg=m.cfg, next={...cfg,sharedLayout:true}
   if(cfg.library!==path){delete next.enginesRoot;delete next.modelsRoot}
   const paths=dirs(next,path)
   check(!path.includes(':'),'Use a path without colons for EXO.')
   if(cfg.scopedLibrary===path&&!cfg.sharedLayout&&localKeys.some(k=>cfg[k]?.exe))
     throw Error('This workspace uses separate libraries. Choose a new LIM folder or migrate the existing workspace before switching.')
   for(const p of Object.values(paths))await ensureDirectory(p)
   await scaffold(path,paths)
   cfg.sharedLayout=true;cfg.enginesRoot=next.enginesRoot;cfg.modelsRoot=next.modelsRoot
 }else await scaffold(path)
 if(m.cfg.scopedLibrary!==path)scopeLibrary(m,path,true)
 m.cfg.library=path
 m.save()
 m.message=m.cfg.sharedLayout?'Shared library ready. Each engine has private builds and caches.':'Folder ready. Each engine has its own LLMs, Builds and Cache. Downloads go into Sources.'
}
export function recommendation(k,model,profile,resources){
 const bytes=model?.bytes
 const low=resources?.pressure>=2||(bytes>0&&bytes>totalmem()*0.72)
 const priorities={strata:'Use the Desktop Metal profile. Try MTP off and a shorter context under memory pressure.',exo:'Check the RAM per node and the actual distribution in the dashboard.',colibri:'Check expert cache and context. For dense models, the RAM budget does not limit weight memory.',ollama:'Check the keep-alive interval, batch size and KV precision.',lmstudio:model?.format?.toLowerCase()==='mlx'?'Check the MLX context.':'Check GGUF context and batch size.',llamacpp:'Try a lower microbatch and check the K/V cache.',omlx:'Reserve memory for weights before increasing the RAM cache.',unsloth:'Check the cost of the auxiliary model and the context.'}
 return {warning:!!low,advice:priorities[k]}
}
