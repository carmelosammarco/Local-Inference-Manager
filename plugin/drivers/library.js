import {nodeHome,cardIndex,prepareExo} from './exo-prepare.js'
import {syncImported} from '../performance.js'
import {suggestRepo,exoImports,validRepo,compareWeights,duplicateKey} from './shared-models.js'
import {join,resolve,dirname,basename,isAbsolute} from 'node:path'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdir,lstat,realpath,readdir,writeFile,rename} from 'node:fs/promises'
import {statSync,readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {dirs,localKeys,project} from './readiness.js'
import {folders,ggufInfo,jsonFile,mlxProblem,digest} from './model-files.js'
import {scaffold} from './install.js'
import {transferSize} from './llamacpp.js'
const check=(x,s)=>{if(!x)throw Error(s)}
const inTree=(file,base)=>file===base||file.startsWith(base+'/')
export async function ensureDirectory(p){
 check(isAbsolute(p)&&resolve(p)!=='/','Choose an absolute folder path.')
 await mkdir(p,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST')throw e})
 check((await lstat(p)).isDirectory(),'Select a real folder, not a link.')
 return realpath(p)
}
export function bindLibrary(m){
 const c=m.cfg
 if(!c.sharedLayout)return
 const d=dirs(c)
 if(m.libraryIndex?.root!==d.models)m.libraryIndex=undefined
 if(!m.libraryIndex){
  try{
   const p=indexPath(m)
   if(statSync(p).size<16777216){
    const index=JSON.parse(readFileSync(p,'utf8'))
    if(index.root===d.models&&Array.isArray(index.rows))m.libraryIndex=index
   }
  }catch{}
 }
 m.libraryRows=undefined
 for(const k of localKeys){
  const cfg=c[k],home=project(c.library,k,c)
  if(k==='colibri')continue
  const source=c.installs[k]?.find(x=>x.exe===cfg.exe)?.source
  // Derived paths are never persisted or exported as user preferences.
  for(const [key,value] of Object.entries({shared:cfg.root===d.models,cacheHome:join(home,'Cache'),
   archSource:k==='llamacpp'&&source?join(source,'src','llama-arch.cpp'):undefined}))
    Object.defineProperty(cfg,key,{value,configurable:true,writable:true,enumerable:false})
 }
}
function stamp(file){
 try{const s=statSync(file);return [file,s.ino,s.size,s.mtimeMs]}catch{return null}
}
function build(m,k){
 const exe=m.cfg[k].exe
 return exe&&digest([stamp(exe),k==='colibri'?stamp(join(m.engine.c,'family_registry.py')):null])
}
function indexPath(m){return join(dirname(m.file),'lim-model-index.json')}
async function store(m){
 const p=indexPath(m),tmp=p+'.'+randomUUID()
 await writeFile(tmp,JSON.stringify(m.libraryIndex),{mode:0o600,flag:'wx'})
 await rename(tmp,p)
}
function match(row,k,id){
 return id&&row.ids[k]===id
}
export function verified(m,k){
 if(!localKeys.includes(k)||!m.libraryIndex||m.waiting(k))return
 const id=k==='colibri'?m.engine.id:m.runs[k].id
 const row=m.libraryIndex.rows.find(a=>match(a,k,id))
 if(k==='exo'&&row?.exo&&!row.exo.download&&m.runs.exo.imported?.get(id)!==row.path)return
 if(!row||!(row.status[k]==='Compatible'||k==='exo'&&row.status[k]==='Unverified')||row.builds[k]!==build(m,k))return
 row.status[k]='Verified'
 row.reason[k]='Loaded with this build'
 // Do not block model startup on an optional catalog write.
 m.libraryWrite=(m.libraryWrite||Promise.resolve()).then(()=>store(m)).catch(()=>{})
}
async function describe(path,files){
 const names=files.map(f=>f.name)
 const config=await jsonFile(join(path,'config.json'))||{}
 const native=names.includes('.colibri-download.json')||names.includes('gguf.json')
 const gg=names.filter(s=>/\.gguf$/i.test(s)&&!/(?:mmproj|^mtp[-_.]|[-_.]mtp\b|^ggml-vocab)/i.test(s)&&!/-0000[2-9]-of-/.test(s))
 const ggfile=gg.find(n=>!/-\d{5}-of-/.test(n)||/-00001-of-/.test(n))
 const meta=ggfile?await ggufInfo(join(path,ggfile)):{}
 const arch=meta.arch||config.model_type||'Unknown'
 const bits=config.quantization?.bits
 const safe=names.some(n=>/\.safetensors$/i.test(n))
 const format=ggfile?'GGUF':safe?'Safetensors':'Other'
 const special=safe&&!ggfile&&native
 const variant=special?'Colibrì Native':safe&&!ggfile&&bits&&config.quantization?.group_size?'MLX':''
 const metaFile=names.find(n=>n.endsWith('_meta.json'))
 const layout=special&&metaFile?await jsonFile(join(path,metaFile)):null
 const quant=ggfile?ggfile.match(/(?:IQ|Q|F|BF)\d[\w]+/i)?.[0]||('GGUF type '+(meta.type??'?')):bits?bits+' bit':special?layout?.ebits?'I'+layout.ebits+(layout.expert_gs?' GS'+layout.expert_gs:''):config.quantization_bits||'Native':'Unknown'
 const experts=meta.experts||config.num_experts||config.text_config?.num_experts
 const kind=experts>1||/moe/i.test(arch)?'MoE':config.num_hidden_layers||config.text_config?.num_hidden_layers?'Dense':'Unknown'
 const mtp=names.some(n=>/\bmtp\b|[._-]mtp[._-]/i.test(n))?'MTP file':config.mtp_num_hidden_layers?'MTP declared':'Not detected'
 const weights=files.filter(f=>/\.(gguf|safetensors|bin)$/i.test(f.name))
 const bytes=weights.reduce((s,f)=>s+f.size,0)
 const issue=!bytes||weights.some(w=>!w.size)||names.some(n=>/\.(partial|incomplete|part)$/.test(n))?'Incomplete download':
   ggfile&&/-00001-of-/.test(ggfile)&&!await transferSize({file:join(path,ggfile)}).catch(()=>0)?'Missing GGUF shards':''
 return {arch,format,variant,quant,kind,mtp,bytes,issue,parts:weights.map(w=>w.size).sort((a,b)=>a-b)}
}
// Directory metadata only. Never open weight contents in the change detector.
export async function libraryStamp(root){
 const list=[]
 for(const dir of [root,...(await folders(root)).sort()]){
   for(const base of [dir,join(dir,'DFlash2')]){
     if(!(await lstat(base).catch(()=>null))?.isDirectory())continue
     const items=await readdir(base,{withFileTypes:true})
     for(const f of items)if(f.isFile()&&/\.(json|gguf|safetensors|model|bin|partial|part|incomplete)$/i.test(f.name))
       list.push(stamp(join(base,f.name)))
   }
 }
 return digest(list.sort((a,b)=>String(a?.[0]).localeCompare(String(b?.[0]))))
}
export function variants(files){
 const gg=files.filter(f=>/\.gguf$/i.test(f.name)&&!/(?:mmproj|^mtp[-_.]|[-_.]mtp\b|^ggml-vocab)/i.test(f.name))
 const heads=gg.filter(f=>!/-\d{5}-of-/.test(f.name)||/-00001-of-/.test(f.name))
 if(heads.length<2)return [{files}]
 const base=files.filter(f=>!gg.includes(f))
 const group=n=>n.replace(/-\d{5}-of-/,'-of-')
 return heads.map(f=>({file:f.name,files:[...base.filter(v=>!/\.(gguf|safetensors|bin)$/i.test(v.name)),...gg.filter(v=>group(v.name)===group(f.name))]}))
}
export async function scanLibrary(m,force=false,update=false,observed){
 const root=dirs(m.cfg).models
 const snapshot=observed??await libraryStamp(root)
 await m.libraryWrite
 const old=m.libraryIndex??await jsonFile(indexPath(m),16777216)
 const prev=new Map((Array.isArray(old?.rows)?old.rows:[]).map(r=>[r.key||r.path,r]))
 const builds=Object.fromEntries(localKeys.map(k=>[k,build(m,k)]))
 const cards=await cardIndex(m.cfg.exo.exe,nodeHome(dirs(m.cfg).engines,m.cfg.exo))
 const imports=await exoImports(root,m.cfg.exo.exoAliases)
 const rows=[],catalogs={},errors={}
 for(const k of localKeys){
  const activeRoot=k==='colibri'?m.engine.cfg.root:m.cfg[k].root
  if(activeRoot!==root){errors[k]='Using a custom library';continue}
  try{
   if(k==='colibri')catalogs[k]=await m.engine.scan(root,false)
   else {const r=m.runs[k];catalogs[k]=await r.driver.catalog(r)}
  }catch(e){errors[k]=e.message.slice(0,120)}
 }
 const prior=new Map()
 for(const v of prev.values())prior.set(JSON.stringify([v.path,v.sig]),v)
 const installed=Object.fromEntries(localKeys.map(k=>[k,!!stamp(m.cfg[k].exe)]))
 const index={}
 for(const [k,list] of Object.entries(catalogs)){
  const exact=new Map(),group=new Map()
  for(const item of list){
   const f=item.file
   const ref=k==='exo'?item.id:k==='colibri'?item.path:f
   if(ref&&!exact.has(ref))exact.set(ref,item)
   if(f&&typeof f==='string'){
    for(const dir of k==='splash'?[f,dirname(f)]:[dirname(f)])if(!group.has(dir))group.set(dir,item)
   }
  }
  index[k]={exact,group}
 }
 for(const path of await folders(root)){
  const files=[]
  for(const f of await readdir(path,{withFileTypes:true})){
   if(!f.isFile()||!/(\.json|\.gguf|\.safetensors|\.bin|\.model|\.incomplete|\.partial|\.part)$/i.test(f.name))continue
   const s=await lstat(join(path,f.name));files.push({name:f.name,size:s.size,time:s.mtimeMs,ino:s.ino})
  }
  if(!files.length)continue
  files.sort((a,b)=>a.name.localeCompare(b.name))
  const groups=variants(files)
  for(const group of groups){
  const file=group.file,key=file?join(path,file):path
  const sig=digest(group.files),last=prev.get(key)||prior.get(JSON.stringify([path,sig])),name=file?basename(path)+' / '+file:basename(path)
  const data=!force&&last?.sig===sig&&last.data?.variant!==undefined?last.data:await describe(path,group.files)
  const entry=imports.get(path)
  const shareable=data.format==='Safetensors'&&data.variant!=='Colibrì Native'
  if(shareable&&entry&&!cards.has(entry.id)&&m.cfg.exo.shared)
   entry.suggestion=await suggestRepo(path,m.cfg.exo.exe).catch(()=>undefined)
  if(entry){
   entry.card=cards.get(entry.id)?.custom?'Local':cards.has(entry.id)?'Built-in':null
   entry.namespace=m.cfg.exo.namespace
  }
  const row={path,key,file,weights:file?group.files.filter(f=>/\.gguf$/i.test(f.name)).map(f=>f.name):undefined,name,sig,data,builds,ids:{},status:{},reason:{},exo:shareable&&m.cfg.exo.shared?entry:undefined}
  for(const k of localKeys){
   const idx=index[k]
   const item=file?(['splash','llamacpp'].includes(k)&&idx?.exact.get(key)):
    k==='exo'?(shareable&&!entry?.issue&&idx?.exact.get(entry?.id)):
    ['colibri','omlx'].includes(k)?idx?.exact.get(path):idx?.group.get(path)
   if(k==='colibri'&&item?.error&&item.ggufFile&&!data.issue)row.prepareGGUF=true
   let state='Unsupported',why='Different model format'
   if(errors[k]){state='Unverified';why=errors[k]}
   else if(data.issue){state='Preparation required';why=data.issue}
   else if(file&&k==='colibri'){state='Preparation required';why='Use a separate folder for each GGUF model, keeping its shards together. Refresh and check Colibrì support.'}
   else if(k==='exo'&&shareable&&entry?.issue){state='Preparation required';why=entry.issue}
   else if(k==='exo'&&shareable&&!entry?.download&&m.runs.exo.ready&&m.runs.exo.imported?.get(entry.id)!==path&&m.runs.exo.imported){
    state='Unverified';why='Restart EXO to update shared imports'
   }else if(k==='splash'&&item&&!item.splash.ready){state='Preparation required';why='Download DFlash2 in Splash → Service'}else if(item&&!item.error){
    row.ids[k]=item.id
    const sameNode=k!=='exo'||(!last?.exo?.namespace||last.exo.namespace===entry?.namespace)&&(!last?.exo?.card||last.exo.card===entry?.card)
    state=sameNode&&last?.status[k]==='Verified'&&last.sig===sig&&last.builds[k]===builds[k]&&last.ids[k]===item.id?'Verified':'Compatible'
    why=state==='Verified'?'Loaded with this build':'Recognized by the engine catalog'
    if(!installed[k]){state='Unverified';why='Select an installed build'}
   }else if(item?.error){state='Preparation required';why=item.ggufFile?'Prepare GGUF in Colibrì':item.error}
   else if(k==='exo'&&shareable){
    const r=m.runs.exo
    if(entry?.id&&!r.ready)row.ids.exo=entry.id
    state='Unverified'
    why=!r.ready?'Engine offline · Start EXO to check the catalog':r.cfg.role==='worker'?'Compute only · Check the coordinator':
       !r.cluster?.primary||!r.cluster?.stable?'Coordinator catalog unavailable':'Model not recognized in the downloaded text catalog'
   }
   else if(k==='omlx'&&shareable){why=await mlxProblem(path,m.cfg[k])||'Check duplicate folder names';state=/Missing|Incomplete|Empty/.test(why)?'Preparation required':'Unverified'}
   else if(k==='llamacpp'&&data.format==='GGUF'){state='Unverified';why='Check GGUF architecture and selected build'}
   if(k==='exo'&&state==='Compatible'&&!m.runs.exo.ready){
    state='Unverified';why='Saved catalog. Join EXO to confirm current availability.'
   }
   if(k==='exo'&&shareable&&entry?.card&&entry.id&&!entry.download&&!entry.issue&&!errors[k]&&
      !data.issue&&!m.runs.exo.ready&&state==='Unverified'&&installed[k]&&m.cfg[k].role!=='worker'){
    state='Compatible';why='Local model card found. Join EXO to verify loading.'
   }
   if(k==='exo'&&shareable&&entry&&!entry.download&&!entry.card&&!data.issue&&!errors[k]&&state!=='Verified'&&
      (!entry.issue||entry.issue==='Missing repository information')&&m.cfg.exo.exe&&entry.suggestion){
    state='Preparation required';why='Create a local EXO card and connect these weights.'
   }
   const live=k==='colibri'?m.engine:m.runs[k]
   const actual=k==='exo'?live.cluster?.instances?.some(i=>i.ready&&!i.failed&&i.model===live.id)&&
       (entry?.download||live.imported?.get(live.id)===path):k==='omlx'?live.confirmed===live.id:true
   if(m.active===k&&actual&&m.live(k)&&!m.waiting(k)&&!live.unverified&&live.id&&row.ids[k]===live.id&&
      (k==='colibri'||live.ready)&&builds[k]&&item&&!item.error&&!data.issue&&installed[k]){
    state='Verified';why='Loaded with this build'
   }
   row.status[k]=state;row.reason[k]=why
  }
  rows.push(row)
  }
 }
 const similar=new Map()
 for(const row of rows){
  const key=duplicateKey(row)
  const prior=similar.get(key)
  row.duplicate=row.data.bytes>0&&!!prior
  if(row.duplicate)prior.duplicate=true
  similar.set(key,row)
 }
 if(update){
  if(catalogs.colibri&&m.active!=='colibri'){
   m.engine.models=await m.engine.panelCatalog(catalogs.colibri)
   m.scanned=true
  }
  for(const k of ['llamacpp','omlx','splash']){
   if(!catalogs[k]||!m.cfg[k].shared||!m.cfg[k].exe)continue
   const r=m.runs[k]
   const current=k===m.active&&r.models.find(v=>v.id===(r.pendingModel||r.id))
   if(current&&!catalogs[k].some(v=>v.id===current.id))continue
   r.models=current?catalogs[k].map(v=>v.id===current.id?current:v):catalogs[k]
   m.cfg[k].catalog=m.list(k)
   m.cfg[k].checked=true
  }
  if(!m.corrupt)m.save()
 }
 m.libraryIndex={root,rows,snapshot}
 m.libraryRows=rows
 await store(m)
 return rows
}
export async function libraryAction(m,x){
 const c=m.cfg
 check(c.sharedLayout,'Create or select a shared workspace first.')
 const d=dirs(c)
 if(x.action==='libraryPrepare'){
  check(!m.corrupt&&!m.engine.corrupt&&['colibri','exo'].includes(x.engine),'Check installation settings first.')
  check(!m.active&&!localKeys.some(k=>m.live(k)||m.remote[k]),'Stop running engines before preparing a model.')
  m.stage='Checking model files…'
  const previous=m.libraryRows?.find(r=>r.path===x.path)
  const row=(await scanLibrary(m,true)).find(r=>r.path===x.path)
  check(row&&previous&&previous.sig===row.sig&&inTree(await realpath(row.path),await realpath(d.models)),'Folder changed. Refresh the library first.')
  if(x.engine==='exo'){
   check(row.exo&&!row.exo.download&&row.exo.namespace===previous.exo?.namespace,'Refresh this cluster first.')
   const id=await prepareExo(m,row,d.engines)
   m.message='EXO prepared · '+id+'. Start EXO and choose the model in chat.'
  }else{
   check(row.prepareGGUF&&m.engine.cfg.root===d.models,'Refresh the GGUF folder first.')
   const candidates=(await m.engine.scan()).filter(v=>v.path===row.path&&v.ggufFile)
   check(candidates.length===1,'Use a separate folder for each GGUF model.')
   m.stage='Preparing Colibrì metadata…'
   const model=await m.engine.dispatch('importGGUF',{folder:row.path,ggufFile:candidates[0].ggufFile})
   m.message=c.linkPrefs?.colibri?.link===false||c.linkPrefs?.colibri?.sync===false?'Colibrì prepared. Automatic sync is off.':await syncImported(m.bridge(),m.engine,model)
  }
  await scanLibrary(m,true,true)
  return
 }
 if(x.action==='libraryCompare'){
  check(!m.active&&!localKeys.some(k=>m.live(k)),'Stop the active engine before reading full weights.')
  const rows=await scanLibrary(m)
  const matches=await compareWeights(d.models,rows)
  const fresh=await scanLibrary(m)
  check(rows.length===fresh.length&&rows.every(r=>fresh.some(f=>f.sig===r.sig&&f.key===r.key)),'Library changed. Compare again.')
  for(const row of fresh)if(matches.has(row.key))row.matches=matches.get(row.key)
  m.message=matches.size+' candidate folders compared. Results last until refresh.'
  return
 }
 if(x.action==='libraryAlias'){
  check(!m.corrupt&&!m.live('exo')&&m.active!=='exo'&&!m.remote.exo,'Stop EXO before editing imports.')
  const row=m.libraryRows?.find(r=>r.path===x.path)
  check(row?.exo?.editable&&c.exo.root===d.models,'Refresh the shared library first.')
  const aliases={...c.exo.exoAliases}
  if(x.repo==='')delete aliases[x.path]
  else{
   check(validRepo(x.repo),'Enter organization/model without a URL.')
   aliases[x.path]=x.repo
   const entry=(await exoImports(d.models,aliases)).get(x.path)
   check(entry&&!entry.issue&&entry.id===x.repo,entry?.issue||'Check the model folder.')
  }
  const old=c.exo.exoAliases
  c.exo.exoAliases=aliases
  try{m.save()}catch(err){c.exo.exoAliases=old;throw err}
  await scanLibrary(m,true)
  m.message='EXO import updated. Start EXO to check its catalog.'
  return
 }
 if(x.action==='libraryOpen'){
  const path=x.path||d.models
  check(path===d.models||path===d.engines||m.libraryRows?.some(r=>r.path===path)&&inTree(await realpath(path),await realpath(d.models)),'Refresh the library first.')
  check((await lstat(path)).isDirectory(),'Folder unavailable.')
  await promisify(execFile)('/usr/bin/open',[path]);return
 }
 if(x.action==='libraryPaths'){
  check(!m.corrupt&&!m.engine.corrupt,'Verify settings files first.')
  check(!m.active&&!localKeys.some(k=>m.live(k)||m.remote[k]),'Stop local engines first.')
  check(['engines','models'].includes(x.kind),'Invalid library setting.')
  const next={...d,[x.kind]:x.path?await realpath(x.path):join(c.library,x.kind==='models'?'LLMs':'Engines')}
  check(!inTree(next.engines,next.models)&&!inTree(next.models,next.engines)&&!next.models.includes(':'),'Use separate folders without nesting or colons.')
  for(const p of Object.values(next))await ensureDirectory(p)
  await scaffold(c.library,next)
  const before=structuredClone(c),cfg0=m.engine.cfg
  try{
   c.modelsRoot=next.models;c.enginesRoot=next.engines
   if(next.models!==d.models){
    for(const k of localKeys){
     const key=k==='colibri'?'modelRoot':'root',v=c[k]
     for(const rec of [...(c.installs[k]||[]),c.sources?.[k]])if(rec?.root===d.models){rec.root=next.models;if(rec.origin?.root===d.models)rec.origin.root=next.models}
     if(v[key]!==d.models)continue
     v[key]=next.models
     if(k==='colibri'){
      m.engine.save({...cfg0,root:next.models,selected:''})
      m.engine.models=[];m.engine.scanCache={};m.scanned=false
     }else{v.checked=false;v.catalog=[];m.runs[k].models=[]}
    }
   }
   m.save()
  }catch(e){
   Object.assign(c,before)
   for(const k of localKeys)if(k!=='colibri')m.runs[k].cfg=c[k]
   if(m.engine.cfg!==cfg0)m.engine.save(cfg0)
   throw e
  }finally{bindLibrary(m)}
  m.libraryRows=m.libraryIndex=undefined
  m.message='Paths saved. Existing builds stay linked. Refresh the model catalogs.'
  return
 }
 const rows=await scanLibrary(m,x.action==='libraryProbe',true)
 m.message=rows.length+' model entries checked. No inference requested.'
}
