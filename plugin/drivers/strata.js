import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {randomBytes,randomUUID} from 'node:crypto'
import {homedir,tmpdir} from 'node:os'
import {join,dirname,basename,isAbsolute} from 'node:path'
import {access,readFile,writeFile,mkdtemp,open,lstat} from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'
import {systemMemory} from '../health.js'

const exec=promisify(execFile)
const home=join(homedir(),'.local/share/strata')
const bins=['/Applications',join(homedir(),'Applications')].map(base=>join(base,'Strata.app/Contents/Resources/control/bin/strata'))
export const definition={
  name:'Strata',exe:'strata',extra:bins,provider:'strata-local',gateway:8018,port:8081,
  note:'Install Strata Desktop or select its control/bin/strata launcher.', offlineCatalog:true,
  fields:{singleChat:['Single-chat cache · one checkpoint','toggle'],expertSlots:['Expert cache · slots',0,65536],prefillChunk:['Prefill · tokens per chunk',['128','256','512','1024','2048','4096','8192']],mtp:['Multi-token prediction (MTP)','toggle']},
}
function environment(){
  return {HOME:homedir(),PATH:'/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin:/usr/local/bin',LANG:'en_US.UTF-8',
    TMPDIR:tmpdir(),PYTHONDONTWRITEBYTECODE:'1',PYTHONNOUSERSITE:'1',STRATA_NO_ACQUIRE:'1',
    STRATA_COMPONENTS_DIR:join(home,'components'),STRATA_SETTINGS_FILE:join(home,'app-settings.json')}
}
export function externalProcess(text){
  return text.split('\n').some(line=>/\/(?:strata-desktop|strata)$/.test(line.trim()))
}
export async function external(){
  if(process.platform!=='darwin')return false
  try{return externalProcess((await exec('/bin/ps',['-axo','comm='],{timeout:2500,maxBuffer:2097152})).stdout)}
  catch{throw Error('Cannot verify Strata processes. Check system permissions before starting.')}
}
async function cli(r,args){
  try{
    return (await exec(r.exe,args,{env:environment(),timeout:15000,maxBuffer:2097152})).stdout
  }catch{throw Error('Strata CLI failed. Select the Desktop control/bin/strata launcher and check its version.')}
}
export async function check(r){
  if(await external())throw Error('Quit Strata Desktop (⌘Q) or stop the external Strata server first.')
  const version=await cli(r,['--version'])
  if(!/^strata \d+\./i.test(version))throw Error('Select the Strata control CLI, not a Metal engine binary.')
}
async function config(file){
  const info=await lstat(file)
  if(!info.isFile()||info.size>1048576)throw Error('Invalid run profile.')
  const c=JSON.parse(await readFile(file,'utf8'))
  if(!Array.isArray(c.args)||!c.args.every(v=>typeof v==='string')||!/^component:[\w.-]+(?:\/[\w.-]+)?$/.test(c.exe)||c.exe.slice(10).split('/').some(x=>x==='.'||x==='..')||c.backend!=='metal')
    throw Error('Use a prepared Metal component profile from Strata Desktop.')
  return c
}
export function features(c){
  const i=c.args.indexOf('--max-context')
  const at=c.args.indexOf('--expert-cache')
  const slots=at>=0&&/^\d+$/.test(c.args[at+1])?Number(c.args[at+1]):undefined
  const pre=c.args.indexOf('--prefill')
  const resources={mmap:c.args.includes('--mmap-experts'),slots,
    prefill:pre>=0&&/^(auto(:\d+)?|\d+)$/.test(c.args[pre+1])?c.args[pre+1]:undefined}
  return {resources,mtp:!!(c.qwen4_mtp||c.args.includes('--mtp')),nativeContext:i>=0&&Number(c.args[i+1])>0}
}
// Count only known local weight files, never follow directories or read weights.
// A memory-mapped file size is not a prediction of resident memory.
export async function weightBytes(c){
  let bytes=0
  const files=new Set()
  for(let i=0;i<c.args.length;i++){
    if(!['--native','--native-dense-gguf','--ple-gguf'].includes(c.args[i]))continue
    const path=c.args[i+1]
    if(!path || !isAbsolute(path) || !/\.gguf$/i.test(path))continue
    const stat=await lstat(path).catch(()=>null)
    if(!stat?.isFile())continue
    const key=stat.dev+':'+stat.ino
    if(!files.has(key)){bytes+=stat.size;files.add(key)}
  }
  return bytes||undefined
}
// Ask the installed control CLI which engine it resolves for this profile.
// Only probe a verified local component. Never run a path from model arguments.
export async function supportsSingle(r,file){
  try{
    const report=JSON.parse(await cli(r,['components','verify','--profile',file,'--json']))
    const component=report.ok&&report.report?.components?.find(x=>x.name==='engine'&&x.status==='ok')
    if(!component?.path)return false
    const {realpath}=await import('node:fs/promises')
    const exe=await realpath(component.path)
    if(!exe.startsWith(await realpath(join(home,'components'))+'/')||basename(exe)!=='strata')return false
    const info=await lstat(exe)
    const stamp=exe+':'+info.size+':'+info.mtimeMs
    if(r.cacheProbe?.stamp===stamp)return r.cacheProbe.supported
    const result=await exec(exe,['--help'],{env:environment(),timeout:5000,maxBuffer:1048576})
    const usage=result.stdout+'\n'+result.stderr
    const supported=['--prompt-cache','--conversation-cache-mib'].every(flag=>
      usage.split('\n').some(line=>line.trimStart().startsWith(flag+' ')))
    r.cacheProbe={stamp,supported}
    return supported
  }catch{return false}
}
export async function verifySingle(r,m,cfg,profile){
  if(!await supportsSingle(r,m.file))
    throw Error('Single-chat cache unavailable for this component. Turn it off or verify the model in Desktop.')
  privateProfile(cfg,profile,'')
}
export async function catalog(r){
  r.detect()
  if(!r.exe)throw Error(definition.note)
  const data=JSON.parse(await cli(r,['models','list','--installed','--json']))
  if(!data.ok||!Array.isArray(data.models))throw Error('Strata returned an invalid catalog.')
  const out=[],issues=[],seen=new Set()
  for(const item of data.models){
    if(!item.id||typeof item.id!=='string'||['constructor','prototype','__proto__'].includes(item.id)||seen.has(item.id))continue
    seen.add(item.id)
    if(item.component_status!=='present'){
      issues.push(item.id+' · Use Download / repair in Strata Desktop.');continue
    }
    try{
      const file=item.source_config
      if(!isAbsolute(file)||!/^strata-.+\.json$/.test(basename(file)))throw Error()
      const c=await config(file)
      if(c.model_name!==item.id)throw Error()
      const cap=Number(item.context_tokens)
      out.push({id:item.id,label:item.name||item.id,file,bytes:await weightBytes(c),format:'Metal',strata:features(c),
        cap:Number.isSafeInteger(cap)&&cap>=512?cap:undefined})
    }catch{issues.push(item.id+' · Check the Metal profile and file permissions in Desktop.')}
  }
  r.strataIssues=issues.slice(0,8)
  return out
}
export function checkResources({slots,prefill}={},p){
  if(p.expertSlots!=null&&(!Number.isSafeInteger(p.expertSlots)||p.expertSlots<0||slots==null||p.expertSlots>slots))
    throw Error('Expert cache exceeds this Desktop profile. Clear the override or reduce the slot count.')
  if(p.prefillChunk&&(!prefill||!definition.fields.prefillChunk[1].includes(p.prefillChunk)||Number(p.prefillChunk)>p.ctx))
    throw Error('Select a supported prefill chunk within the context or use Auto.')
}
function applyResources(c,p){
  checkResources(features(c).resources,p)
  for(const [flag,value] of [['--expert-cache',p.expertSlots],['--prefill',p.prefillChunk]]){
    if(value==null||value==='')continue
    for(const a of [c.args,c.args_written]){
      if(!Array.isArray(a)||!a.includes(flag))continue
      const i=a.indexOf(flag)
      if(i!==a.lastIndexOf(flag)||i+1>=a.length||String(a[i+1]).startsWith('--'))throw Error('Ambiguous Desktop profile. Reset resource overrides.')
      a[i+1]=String(value)
    }
  }
}
export function privateProfile(c,p,log){
  const next=structuredClone(c)
  applyResources(next,p)
  delete next.api_key
  if(p.singleChat){
    for(const args of [next.args,next.args_written]){
      if(!Array.isArray(args))continue
      for(const [flag,value] of [['--prompt-cache','1'],['--conversation-cache-mib','0']]){
        const i=args.indexOf(flag)
        if(args.some(v=>String(v).startsWith(flag+'='))||i!==args.lastIndexOf(flag)||i>=0&&!/^\d+$/.test(args[i+1]))
          throw Error('Ambiguous cache options. Disable Single-chat cache and review the Desktop profile.')
        if(i<0)args.push(flag,value)
        else args[i+1]=value
      }
    }
  }
  next.log=log
  next.mtp=p.mtp===true
  if(next.mtp&&!features(c).mtp)throw Error('No MTP assets declared for this model.')
  if(c.qwen4_mtp)next.qwen4_mtp_mode=next.mtp?'on':'off'
  if(!next.mtp&&next.drafting==='mtp')next.drafting='off'
  next.thinking=p.thinking?'on':'off'
  next.effort=p.thinking?'high':'off'
  if(features(c).nativeContext&&p.ctx!=null)for(const a of [next.args,next.args_written]){
    if(Array.isArray(a)&&a.includes('--max-context'))a[a.indexOf('--max-context')+1]=String(p.ctx)
  }
  return next
}
export async function validateModel(m,p){
  if(!m)throw Error('Download and prepare a model in Strata Desktop, then update the catalog.')
  const c=await config(m.file)
  applyResources(structuredClone(c),p)
  if(c.model_name!==m.id)throw Error('Strata profile changed. Refresh the catalog.')
  for(const flag of ['--native','--native-dense-gguf','--ple-gguf','--pack','--model']){
    const i=c.args.indexOf(flag)
    if(i<0||!isAbsolute(c.args[i+1]||''))continue
    try{await access(c.args[i+1],4)}catch(e){
      throw Error(['EPERM','EACCES'].includes(e.code)?'Allow DeepSeek Harness to read the model folder in macOS Privacy & Security → Files and Folders.':'Missing Strata model files. Repair in Desktop and refresh the catalog.')
    }
  }
  const draft=c.qwen4_mtp||(c.args.includes('--mtp')&&c.args[c.args.indexOf('--mtp')+1])
  if(p.mtp&&!features(c).mtp)throw Error('No MTP assets declared for this model.')
  if(p.mtp&&draft)try{await access(draft,4)}catch{throw Error('MTP files unavailable. Check access or repair the model in Desktop.')}
  return c
}
export function observe(r,text){
  const s=r.strataState
  if(!s)return
  if(/permission denied|operation not permitted/i.test(text))r.issue='Check Harness access to Documents under Privacy & Security → Files and Folders.'
  if(/drafting is not available|missing.*mtp/i.test(text))r.strataState.mtp='Unavailable'
  else if(/MTP draft round|MTP draft layer from/i.test(text))r.strataState.mtp='Active'
  if(/shared --expert-cache is unused by the Metal window/i.test(text))s.unusedSlots=true
  if(/strata metal: .*active on Apple|strata metal: .*GPU-repacked/i.test(text))s.metal=true
  const free=/([\d.]+) MiB of VRAM free with everything loaded/i.exec(text)
  if(free&&Number.isFinite(+free[1]))s.freeMiB=+free[1]
  const rows=/prompt kernels[^\r\n]*for chunks of (\d+) rows/i.exec(text)
  if(rows)s.kernelRows=+rows[1]
  if(/experts via mmap/i.test(text))s.mapped=true
  if(/conversation cache off/i.test(text))s.parking=false
  // Count actual checkpoints separately from the launch limit. Never retain prompt text.
  for(const match of text.matchAll(/strata serve: prompt (\d+) tokens = (\d+) reused \+ (\d+) read[^\r\n]*?, (\d+) checkpoints?\b/gi)){
    const [input,reused,read,count]=match.slice(1).map(Number)
    if([input,reused,read,count].every(Number.isSafeInteger)&&input===reused+read)
      s.lastPrompt={input,reused,read,count}
  }
  if(/prompt kernels.*ready/i.test(text))r.strataState.kernels=true
  if(/metal: decode window/i.test(text))r.strataState.metal=true
  if(r.loadControl){
    const stage=/metal: decode window/i.test(text)?'Preparing Metal kernels':/mapping the experts/i.test(text)?'Mapping expert weights':/reading the model/i.test(text)?'Reading weights':null
    if(stage)r.loadControl.phase=stage
    if(text.trim())r.loadControl.last=Date.now()
  }
}
async function readLog(r){
  if(!r.temp||!r.strataState)return
  const state=r.strataState
  const position=r.logPosition
  let f
  try{
    f=await open(join(r.temp,'engine.log'),'r')
    const buf=Buffer.alloc(65536)
    const {bytesRead}=await f.read(buf,0,buf.length,position)
    if(bytesRead&&state===r.strataState&&position===r.logPosition){
      r.logPosition+=bytesRead
      const chunk=(r.logTail||'')+buf.toString('utf8',0,bytesRead)
      r.logTail=chunk.slice(chunk.lastIndexOf('\n')+1).slice(-512)
      observe(r,chunk)
    }
  }catch{}finally{await f?.close()}
}
export async function enginePid(r){
  const pid=r.child?.pid
  if(!pid)return
  try{
    const {stdout}=await exec('/bin/ps',['-axo','pid=,ppid=,comm='],{timeout:2000})
    for(const line of stdout.split('\n')){
      const m=line.match(/^\s*(\d+)\s+(\d+)\s+(.+\/strata)$/)
      if(m&&Number(m[2])===pid)return Number(m[1])
    }
  }catch{}
}
export async function sample(r){
  await readLog(r)
  return enginePid(r)
}
export async function start(r,loading){
  const m=r.models.find(x=>x.id===r.requested)
  const cfg=await validateModel(m,r.profile)
  if(r.profile.singleChat)await verifySingle(r,m,cfg,r.profile)
  if(await external())throw Error('Another Strata session is open. Quit Desktop or stop that session first.')
  loading()
  const t=Date.now()
  const job=r.loadControl={id:randomUUID(),phase:'Preparing profile',start:t,last:t}
  r.notice=null
  r.strataState={mtp:r.profile.mtp?'Requested':'Off',metal:false}
  r.logPosition=0
  r.logTail=''
  r.strataState.singleChat=!!r.profile.singleChat
  r.strataState.prefill=r.profile.prefillChunk
  r.strataState.slots=r.profile.expertSlots
  r.issue=null
  try{
    r.temp=await mkdtemp(join(tmpdir(),'lim-strata-'))
    const path=join(r.temp,basename(m.file))
    await writeFile(path,JSON.stringify(privateProfile(cfg,r.profile,join(r.temp,'engine.log'))),{mode:0o600,flag:'wx'})
    const key=randomBytes(32).toString('hex')
    await r.spawn(['serve','--profile',path,'--host','127.0.0.1','--port',String(r.port),'--offline','--parallel','1','--shutdown-timeout','4'],{...environment(),STRATA_API_KEY:key})
    job.phase='Starting Metal'
    let next=0
    while(r.alive&&!r.closing){
      r.loadAbort?.throwIfAborted()
      if(job.cancelled||r.cancelSignal?.aborted)throw Object.assign(Error('Strata load cancelled.'),{code:'LIM_CANCELLED'})
      if(Date.now()-t>600000||Date.now()-job.last>180000)throw Error('Strata startup stalled. Check memory and model files.')
      if(Date.now()>next){
        next=Date.now()+3000
        await readLog(r)
        job.pressure=r.loadSample?r.loadSample.pressure:(await systemMemory()).pressure
        if(job.pressure>=2)r.pressureRisk=m.id
      }
      const h=await r.api('/health',null,1200).catch(()=>null)
      if(h?.loaded){
        if(h.service!=='strata'||h.model!==m.id||h.api_key!==true||!r.child)throw Error('Unexpected Strata server or model.')
        const {stdout}=await exec('/usr/sbin/lsof',['-nP','-a','-p',String(r.child.pid),'-iTCP:'+r.port,'-sTCP:LISTEN'],{timeout:3000})
        if(!stdout.includes('127.0.0.1:'+r.port+' (LISTEN)'))throw Error('Cannot verify Strata listener ownership.')
        if(job.cancelled||r.cancelSignal?.aborted)throw Object.assign(Error('Strata load cancelled.'),{code:'LIM_CANCELLED'})
        r.auth={Authorization:'Bearer '+key}
        const models=await r.api('/v1/models')
        if(!models.data?.some(x=>x.id===m.id))throw Error('Strata did not confirm the requested model.')
        if(job.cancelled||r.cancelSignal?.aborted||!r.alive)throw Object.assign(Error('Strata load cancelled.'),{code:'LIM_CANCELLED'})
        r.context=Math.min(r.profile.ctx,Number(h.max_context)||r.profile.ctx)
        r.verified=true
        await readLog(r)
        if(r.strataState.unusedSlots&&r.profile.expertSlots!=null)
          r.notice='Metal ignores the shared expert cache for this run. Leave expert slots on Auto.'
        if(r.profile.mtp&&r.strataState.mtp!=='Active')r.notice='MTP requested but not confirmed. Check the installed draft files.'
        return
      }
      await delay(450)
    }
    throw Error(r.issue||'Strata stopped during loading. Check model files, Metal component and memory.')
  }finally{if(r.loadControl===job)delete r.loadControl}
}
export async function load(){}
export function chat(r,b){
  b.model=r.requested
  b.chat_template_kwargs={enable_thinking:r.profile.thinking===true}
  return {path:'/v1/chat/completions',body:b}
}
