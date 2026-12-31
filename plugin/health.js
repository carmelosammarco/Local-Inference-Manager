import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {totalmem} from 'node:os'
import {readFileSync} from 'node:fs'
const version=JSON.parse(readFileSync(new URL('./package.json',import.meta.url),'utf8')).version
const run=promisify(execFile)
const GiB=2**30
export function parseMemory(text){
  const [level,line]=text.trim().split(/\r?\n/)
  const used=/\bused\s*=\s*([0-9.]+)([KMG])\b/.exec(line||'')
  const swap=used?Number(used[1])*({K:1/1048576,M:1/1024,G:1}[used[2]]):undefined
  return {pressure:[1,2,4].includes(+level)?+level:undefined,swap:Number.isFinite(swap)?swap:undefined}
}
export async function systemMemory(){
  try{
    const {stdout}=await run('/usr/sbin/sysctl',['-n','kern.memorystatus_vm_pressure_level','vm.swapusage'],{timeout:1500,maxBuffer:4096,env:{LC_ALL:'C'}})
    return parseMemory(stdout)
  }catch{return {}}
}
export function estimate(key,model,profile={},ram=totalmem()){
  const bytes=model?.bytes
  if(!Number.isSafeInteger(bytes)||bytes<=0||key==='exo')return {}
  const weights=bytes/GiB
  // Only add budgets with known units and semantics. CPU offload and mapped
  // weights make this a planning scenario, never an admission requirement.
  const hot=key==='omlx'&&profile.hot>0?Number(profile.hot):0
  const draft=key==='splash'&&model.splash?.draftBytes>0?model.splash.draftBytes/GiB:0
  const extra=hot+draft+(key==='llamacpp'&&profile.storage==='persist'?0.5:0)
  return {weights,extra,large:(weights+extra)*GiB>ram*(key==='strata'?.55:.72)}
}
export async function inspectMac(m,read=systemMemory){
  const memory=await read()
  const listeners=[]
  await Promise.all(['colibri',...Object.keys(m.runs)].map(async key=>{
    if(key===m.active)return
    const r=m.runs[key]
    const ports=new Set(r?[r.port,r.d.gateway]:[m.engine.port||8000])
    for(const port of ports)if(Number.isInteger(port)&&await m.portInUse(port))listeners.push({key,port})
  }))
  const previous=m.macCheck
  const at=Date.now()
  const growth=previous&&at-previous.at<300000&&(memory.swap-previous.swap)*1024
  return {...memory,at,listeners,delta:Number.isFinite(growth)?growth:undefined}
}

// Only expose fixed fields. Never serialize process arguments, log lines or model data.
const numeric=n=>Number.isFinite(n)&&n>=0?n:undefined
export function report(m){
 const engines={}
 for(const key of ['colibri','ollama','lmstudio','llamacpp','omlx','unsloth','exo','strata','splash']){
   const r=m.runs[key]
   const last=key==='colibri'?m.engine.lastChat:r?.last
   const {input,cached}=tokenEvidence(last)
   engines[key]={active:m.active===key,managed:!!m.live(key),external:!!m.remote[key],
     fault:!!(m.activationError?.key===key||r?.chatError||r?.issue||(key==='colibri'&&m.engine.error)),
     input,cached}
 }
 const snapshot=m.macCheck
 return {version,automatic:m.cfg.automatic===true,deferred:m.cfg.deferred===true,engines,
   memory:snapshot?{pressure:numeric(snapshot.pressure),swapGiB:numeric(snapshot.swap),unavailablePorts:snapshot.listeners.length}:undefined}
}
export function silence(m,now=Date.now()){
 const stamp=m.active==='colibri'?m.engine.liveJob?.progress:m.inflight?m.lastStreamActivity:null
 if(!Number.isFinite(stamp)||now-stamp<120000)return
 return Math.floor((now-stamp)/1000)
}

// Scope the recent ID window to one Harness binding. Intentionally repeated
// prompts get distinct IDs. No content matching, disk storage or background timer.
const windows=new WeakMap()
export function takeRequest(engine,id,now=Date.now()){
 const scope=engine.toolReports
 if(!(scope instanceof Map)||typeof id!=='string'||!/^\d{1,16}$/.test(id))return true
 let recent=windows.get(scope)
 if(!recent){recent=new Map();windows.set(scope,recent)}
 if(recent.get(id)>now)return false
 recent.delete(id)
 if(recent.size>=128)recent.delete(recent.keys().next().value)
 recent.set(id,now+300000)
 return true
}

// Inspect the first serialized request, without retaining its contents or a conversation ID.
const deliveries = new WeakMap()
export function shape(body, bytes, received) {
  const summary = { messages: 0, user: 0, assistant: 0, tools: 0, results: 0, system: 0, bytes }
  for (const msg of Array.isArray(body.messages) ? body.messages : []) {
    summary.messages++
    switch (msg?.role) {
      case 'user': summary.user++; break
      case 'assistant': summary.assistant++; break
      case 'system': case 'developer': summary.system++; break
      case 'tool': case 'function': summary.results++; break
    }
  }
  if(Number.isSafeInteger(received))summary.received=received
  summary.tools = Array.isArray(body.tools) ? body.tools.length : 0
  return summary
}
// Never infer a hit from latency or turn missing counters into zero.
export function tokenEvidence(last){
  const n=last?.usage?.prompt_tokens??last?.input
  const input=Number.isSafeInteger(n)&&n>=0?n:undefined
  const hit=last?.cached
  const cached=Number.isSafeInteger(hit)&&hit>=0&&hit<=input?hit:undefined
  const disk=last?.fromDisk
  const fromDisk=Number.isSafeInteger(disk)&&disk>0&&disk<=cached&&disk<=(last.initialInput??input)?disk:undefined
  return {input,cached,fromDisk}
}
export function delivered(owner, session, model, shape, last) {
  if (!owner || !/^[a-f0-9]{32}$/.test(session || '') || !shape || !last) return
  const {input,cached,fromDisk}=tokenEvidence(last)
  deliveries.set(owner, {session, model, value: {
    ...shape, input, cached,
    multi: !!(last.calls > 1 || last.resumeAttempts || last.retry),
    ...(last.selectionsRemoved?{selections:last.selectionsRemoved}:{}),
    ...(fromDisk?
       {source:'SSD restore · '+last.fromDisk+' prefix tokens',fromDisk:last.fromDisk}:last.diskRead?{source:last.firstDisk?'SSD read · first request':'SSD read confirmed'}:
       last.pagedRead?{source:'Paged cache · tier unknown'}:cached>0?{source:'Reuse · source unknown'}:{}),
    removed: last.runtimeRemoved || 0
  }})
}
export function delivery(owner, session, model) {
  const entry = deliveries.get(owner)
  if (entry && entry.session === session && entry.model === model) return entry.value
}

// A cold start is the only point at which to refuse an allocation. Recheck
// after shutdown to allow a transient pressure spike to clear.
export async function checkAllocation(read = systemMemory, mode='balanced') {
  if(mode==='monitor')return
  if ((await read()).pressure !== 4) return
  await new Promise(resolve => setTimeout(resolve, 650))
  if ((await read()).pressure === 4)
    throw Error('Critical Mac memory pressure. Load stopped before allocation. Free memory or select a smaller model and retry.')
}
