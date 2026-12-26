import {join,basename,resolve} from 'node:path'
import {lstatSync,existsSync,readdirSync,readFileSync,statSync} from 'node:fs'
import {homedir} from 'node:os'
import {available,folder,findExe,Runtime} from '../runtime.js'
import {sourceRoot} from './source.js'

export const localKeys=['colibri','llamacpp','omlx','exo','splash']
export const defaultLibrary=()=>join(homedir(),'LIM')
export const dirs=(cfg,base=cfg.library||defaultLibrary())=>cfg.sharedLayout?
 {engines:cfg.enginesRoot||join(base,'Engines'),models:cfg.modelsRoot||join(base,'LLMs')}:{engines:base}
export const project=(base,k,cfg={})=>join(dirs(cfg,base).engines,k==='llamacpp'?'llama.cpp':k)
const inside=(path,base)=>!!path&&(resolve(path)===base||resolve(path).startsWith(base+'/'))
const defaults={colibri:'c/coli',llamacpp:'build/bin/llama-server',omlx:'.venv/bin/omlx',exo:'.venv/bin/exo',splash:'src/splash'}
function entries(dir){
  try{return readdirSync(dir,{withFileTypes:true})}catch{return []}
}
function validSource(k,path){
  try{return path&&sourceRoot(k,path)}catch{return null}
}
function binary(k,path){
  if(!path)return false
  if(k==='splash')return !new Runtime(k,{exe:path,root:'/'}).detect().issue
  if(k!=='colibri')return !!findExe({exe:k==='llamacpp'?'llama-server':k},path)
  const c=basename(path)==='coli'?resolve(path,'..'):folder(join(path,'c'))?join(path,'c'):path
  return available(join(c,'coli'))&&existsSync(join(c,'family_registry.py'))&&
    entries(c).some(f=>f.isFile()&&f.name!=='coli'&&/^[a-zA-Z0-9_-]+$/.test(f.name)&&available(join(c,f.name)))
}
export function selectedSource(m,k,base){
  const home=project(base,k,m.cfg)
  const primary=join(home,'Sources')
  const known=validSource(k,m.cfg.sources?.[k]?.source)||validSource(k,primary)||validSource(k,home)
  if(known)return known
  for(const version of (m.cfg.installs?.[k]||[]).slice().reverse()){
    const src=validSource(k,version.source)
    if(src)return src
  }
  for(const dir of [join(primary,'Versions'),join(home,'Builds','Sources')]){
    for(const entry of entries(dir).filter(e=>e.isDirectory()).slice(0,100)){
      const src=validSource(k,join(dir,entry.name))
      if(src)return src
    }
  }
  return undefined
}
// Cleanup never traverses an external destination or removes a file. A missing
// executable in a folder that still exists may be a build in progress.
export function pruneDeletedBuilds(cfg,base){
  let count=0
  for(const k of localKeys){
    const list=cfg.installs?.[k]
    if(!Array.isArray(list))continue
    const home=project(base,k,cfg), builds=join(home,'Builds')
    try{
      if(![base,home,builds].every(path=>lstatSync(path).isDirectory()))continue
      const names=new Set(readdirSync(builds))
      cfg.installs[k]=list.filter(v=>{
        if(!v.source||!inside(v.exe,builds))return true
        const part=resolve(v.exe).slice(resolve(builds).length+1).split('/')[0]
        if(!new RegExp('^'+k+'-[A-Za-z0-9]{6}$').test(part)||names.has(part))return true
        try{lstatSync(join(builds,part));return true}
        catch(e){if(e.code!=='ENOENT')return true}
        count++
        return false
      })
    }catch{continue}
  }
  return count
}
export function displayVersion(k,v){
  if(!v)return ''
  const label=v.label||''
  const auto=/^(Metal|Base) [0-9a-f]{9} · [a-z0-9]+$/i.test(label)
  if(!auto&&label)return label.replace(/\s+[a-f0-9]{8,40}$/i,'')
  const type=k==='splash'?'Splash · DFlash2':k==='exo'?'EXO · MLX':k==='omlx'?(v.origin?.basic?'MLX base':'MLX+Metal'):v.origin?.basic?'CPU':'Metal'
  const date=new Date(v.origin?.date)
  return type+(Number.isFinite(date.getTime())?' · '+date.toLocaleString('en-US',{dateStyle:'medium',timeStyle:'short'}):'')
}
// Only read known paths. Never execute a discovered binary during discovery.
export function inventory(m,k,base,a){
  const local=localKeys.includes(k), cfg=m.cfg[k]||{}
  const home=project(base,k,m.cfg), builds=join(home,'Builds')
  const selected=k==='colibri'?m.engine.cfg.root:cfg.root
  const root=folder(selected)?selected:dirs(m.cfg,base).models||join(home,'LLMs')
  const found=[],seen=new Set()
  const source=local&&selectedSource(m,k,base)
  const add=v=>{
    if(!v.exe||seen.has(v.exe)||!binary(k,v.exe))return
    seen.add(v.exe)
    if(v.exe===cfg.exe&&!a.issue)return
    found.push({...v,root:folder(v.root)?v.root:root,port:cfg.port,label:displayVersion(k,v)})
  }
  if(local){
    for(const v of m.cfg.installs[k]||[])add(v)
    for(const d of entries(builds).filter(f=>f.isDirectory()).slice(0,100)){
      const dir=join(builds,d.name),file=join(dir,'lim-build.json')
      try{
        if(statSync(file).size>16384)continue
        const data=JSON.parse(readFileSync(file,'utf8'))
        const exe=join(dir,data.executable)
        if(data.k!==k||!inside(exe,dir))continue
        const label=(k==='splash'?'Splash · DFlash2':k==='exo'?'EXO':k==='omlx'?(/without|senza/i.test(String(data.detail))?'MLX base':'MLX+Metal'):k==='colibri'?'Colibrì':'llama.cpp')+' · '+statSync(file).mtime.toLocaleDateString('en-US')
        add({exe,label,root})
      }catch{}
    }
    add({exe:join(home,defaults[k]),label:'Local version',root})
  }
  const launcherOnly=k==='colibri'&&a.exe&&!binary(k,a.exe)
  const issue=a.issue||launcherOnly
  const choose=(state,label,help)=>({state,label,help,source,found,output:local&&folder(builds)?builds:''})
  if(local&&issue&&found.length)return choose('link','Link required','Version found locally. Check it before using it.')
  if(local&&issue&&(!a.exe||launcherOnly)){
    if(source)return choose('build','Build required','Source available. Build it again without downloading.')
    if(!folder(base))return choose('root','Folder to prepare','Create LIM or select the engine folder.')
    return choose('download','Download required','Download the project or connect a local version.')
  }
  if(!local&&!a.exe){
    const app={strata:'Strata',ollama:'Ollama',lmstudio:'LM Studio',unsloth:'Unsloth'}[k]
    const cli={strata:'strata',ollama:'ollama',lmstudio:'lms',unsloth:'unsloth'}[k]
    if(['/Applications',join(homedir(),'Applications')].some(dir=>folder(join(dir,app+'.app'))))
      return choose('config','CLI to connect',app+' It is present. Configure the command '+cli+' Or select its executable.')
    if(!cfg.exe)return choose('app','Not installed','Install '+app+' To use this engine. If you already have it, indicate the path of '+cli+'.')
  }
  if(issue)return choose(a.exe||cfg.exe?'config':'app',a.exe||cfg.exe?'Setup required':'App or CLI missing',a.issue)
  if(local&&k==='colibri'&&m.engine.models.some(x=>x.error?.includes('Missing engine'))&&!m.list(k).length&&source)
    return choose('build','To be recompiled','Build support for models in LLMs.')
  if(k==='exo')return cfg.role?choose('ready','Ready to start','Start the node to read the cluster models.'):choose('config','Role to choose','Choose the role of this Mac in Service.')
  if(k==='splash'&&m.list(k).length&&!m.list(k).some(t=>t.splash?.ready))return choose('models','Draft required','Open Service to download DFlash2.')
  if(k==='strata'&&!m.list(k).length)return choose('models',cfg.checked?(m.runs.strata?.strataIssues?.length?'Repair model':'No models installed'):'Catalog to read','Prepare a model in Strata Desktop. Quit Desktop and update the catalog in Service.')
  if(k==='unsloth'&&cfg.checked&&!m.list(k).length)return choose('models','No chat models','Download a model in Unsloth Studio and update the catalog.')
  if(local&&!m.list(k).length)return choose('models',k==='colibri'?m.scanned?'No model':'Catalog to read':cfg.checked?'No model':'Catalog to read','Check LLMs and update the catalog.')
  return choose('ready','Ready to start',m.list(k).length?'Engine and catalog available.':'Start the service to read the catalog.')
}
export function scopeLibrary(m,base,reset=false){
  const cfg=m.cfg,e=m.engine
  for(const k of localKeys){
    const c=cfg[k]??={},home=project(base,k,m.cfg),root=dirs(cfg,base).models||join(home,'LLMs')
    if(!reset&&cfg.scopedLibrary===base){
      if(k==='splash'&&!c.root)c.root=root
      if(k==='colibri'){e.cfg.root=c.modelRoot||root;if(!inside(e.cfg.selected,e.cfg.root))e.cfg.selected='';if(e.good?.root!==e.cfg.root)e.good=undefined}
      continue
    }
    const external=reset||!inside(c.exe,home)||!existsSync(c.exe)
    cfg.installs[k]=reset?[]:(cfg.installs[k]||[]).filter(v=>inside(v.exe,home)&&existsSync(v.exe)).map(v=>({...v,root:inside(v.root,home)?v.root:root,metalDir:inside(v.metalDir,home)?v.metalDir:''}))
    if(cfg.sources&&(reset||!inside(cfg.sources[k]?.source,home)||!existsSync(cfg.sources[k].source)))delete cfg.sources[k]
    if(external)c.exe=k==='colibri'?join(home,defaults[k]):home
    if(k==='colibri'){
      if(external)c.python=''
      if(reset||!inside(c.metalDir,home))c.metalDir=''
      c.modelRoot=!reset&&inside(e.cfg.root,home)?e.cfg.root:root
      e.cfg.root=c.modelRoot
      if(reset||!inside(e.cfg.selected,c.modelRoot))e.cfg.selected=''
      e.models=[];e.scanCache={};m.scanned=false;e.good=undefined
      m.paths(c)
    }else{
      if(external||!inside(c.root,home))Object.assign(c,{root,catalog:[],selected:'',checked:false})
      m.runs[k]=new Runtime(k,c)
    }
    delete m.diagnostics[k]
    if(m.requirements)delete m.requirements[k]
    if(m.upstream)delete m.upstream[k]
  }
  cfg.scopedLibrary=base
}
