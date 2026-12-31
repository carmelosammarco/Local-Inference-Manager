import {totalmem} from 'node:os'
import {budget,planExperts,expertFields} from './llama-experts.js'
import {systemMemory} from '../health.js'


// Candidates replace expert options only. Never write trial values to the saved profile.
export function candidates(saved,m,c,ram=totalmem()){
  const base=Object.fromEntries(Object.entries(saved).filter(([k])=>!Object.hasOwn(expertFields,k)))
  const ceiling=budget(ram,base.ctx)
  const options=[{moeMode:'auto'}]
  if(m.bytes<ram*.72&&base.ctx<=16384)options.push({moeMode:'standard'})
  for(const size of [2048,4096,6144,8192]){
    if(size<=ceiling)options.push({moeMode:'custom',moeMiB:size})
  }
  const seen=new Set()
  const plans=options.flatMap(choice=>{
    const profile={...base,...choice}
    const {args,target,strategy}=planExperts(profile,m,c,false,ram)
    const key=args.join(' ')
    if(seen.has(key))return []
    seen.add(key)
    return [{profile,choice,target,name:strategy+(target!=null?' · '+target+' MiB':'')}]
  })
  // On smaller hosts Auto can equal the only safe preset. Compare downwards
  // instead of increasing the cap or measuring the same launch twice.
  const limit=trialLimit(m,ram)
  const baseline=plans[0]?.target
  if(baseline>=1024 && plans.filter(x=>x.target<=limit).length===1){
    const moeMiB=baseline>=2048?1024:512
    const choice={moeMode:'custom',moeMiB}
    const profile={...base,...choice}
    const {args,target,strategy}=planExperts(profile,m,c,false,ram)
    if(!seen.has(args.join(' ')))plans.splice(1,0,{profile,choice,target,name:strategy+' · '+target+' MiB'})
  }
  return plans
}
function trialLimit(model,ram){
  return model.bytes>=ram?Math.floor(ram/2**20/4):Infinity
}
async function measure(r,id,signal){
  const {generate}=await import('../local-wire.js')
  const prompts=['Reply with OK.','Write a story about a lighthouse in Sicily. Start directly with the story.',
    'Write a Python class that stores readings and computes a moving average. Output only code.']
  const rows=[]
  for(const [i,prompt] of prompts.entries()){
    signal.throwIfAborted()
    let visible=false
    const sample=await generate(r,{model:id,stream:true,temperature:0,messages:[{role:'user',content:prompt}],max_tokens:i?40:12},
      signal,d=>{if(d.content?.trim())visible=true},true)
    if(!visible)throw Error('No visible answer during calibration.')
    if(i){
      if(!Number.isFinite(sample.ms)||!Number.isFinite(sample.first)||!(sample.usage?.completion_tokens>=16))
        throw Error('Calibration needs comparable token counts and timing.')
      rows.push({ms:sample.ms,first:sample.first,tokens:sample.usage.completion_tokens})
    }
  }
  return rows
}
export async function calibrate(manager,r,id,probe=measure,read=systemMemory,ram=totalmem(),depth='quick'){
  const model=r.models.find(x=>x.id===id)
  if(manager.active!=='llamacpp'||manager.cfg.rpc?.enabled||!model||!(model.moe?.experts>1)||r.profile.gpu===0||
    !r.ready||r.id!==id||r.dirty||manager.inflight||manager.agentBusy?.()||!r.moeCaps?.cache||!r.moeCaps.bounded)
    throw Error('Load a saved local MoE profile with a supported llama.cpp build first. Disable RPC.')
  if(r.profile.thinking)throw Error('Turn off thinking for comparable short generations.')
  const initial=await read()
  if(initial.pressure>=2)throw Error('Free memory before running calibration.')
  if(initial.swap==null)throw Error('Swap readings are unavailable. Try again when macOS reports memory use.')
  const list=candidates(r.profile,model,r.moeCaps,ram).sort((a,b)=>(a.target??0)-(b.target??0))
  if(list.length<2)throw Error('Not enough memory headroom to compare caches at this context.')
  const identity={id,context:r.profile.ctx,exe:r.exe,bytes:model.bytes}
  // Keep the first unsafe size briefly across Quick and Complete. Scope the
  // evidence to the exact build, model, context and non-trial settings.
  const fingerprint=JSON.stringify([identity,ram,r.profile])
  const prior=r.expertPressure
  const previousLimit=prior?.key===fingerprint && prior.until>Date.now()?prior.size:Infinity
  function remember(size){
    if(size>0)r.expertPressure={key:fingerprint,size:Math.min(size,previousLimit),until:Date.now()+600000}
  }
  if(previousLimit<Infinity && list.filter(t=>t.target<previousLimit && t.target<=trialLimit(model,ram)).length<2)
    throw Error('Recent memory pressure leaves fewer than two safe options. Free memory and retry in 10 minutes.')
  delete r.calibration
  const controller=manager.cancel=new AbortController()
  const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(600000)])
  const rows=[], skipped=[]
  let unsafe=false, current, complete=false
  // Leave room for non-expert weights when the GGUF alone exceeds physical RAM.
  const ceiling=trialLimit(model,ram)
  function report(){
    const safe=rows.filter(x=>!x.reason)
    const best=complete&&safe.length>=2?safe.reduce((a,x)=>!a||x.ms<a.ms*.97?x:a,null):null
    r.calibration={...identity,depth,rows,skipped,complete,best}
  }
  try{
    for(const trial of list){
      current=trial
      signal.throwIfAborted()
      if(trial.target>=previousLimit){
        skipped.push({name:trial.name,reason:'Recent memory pressure or swap growth at this size or lower. Retry after 10 minutes.'})
        continue
      }
      if(trial.target>ceiling || rows.some(x=>x.reason)){
        skipped.push({name:trial.name,reason:trial.target>ceiling?'Weights fill or exceed RAM. Automatic trials stop at one quarter of RAM.':'Earlier memory pressure or swap growth.'})
        continue
      }
      manager.expertTrial={id,name:trial.name}
      await manager.release()
      const before=await read()
      if(before.swap==null){unsafe=true;throw Error('Calibration stopped. Swap readings are unavailable.')}
      if(before.pressure>=2||before.swap-initial.swap>1){unsafe=true;throw Error('Calibration stopped under high memory pressure.')}
      signal.throwIfAborted()
      r.moeTrial=trial.profile
      await manager.activate('llamacpp',id,false)
      signal.throwIfAborted()
      manager.expertTrial.measuring=true
      manager.stage='Optimizing · '+trial.name
      const loaded=await read()
      if(loaded.pressure===4||loaded.swap==null||loaded.swap-before.swap>1||loaded.swap-initial.swap>1){unsafe=true;throw Error('Calibration stopped after loading to protect memory.')}
      if(trial.choice.moeMode==='custom'&&r.expertRun?.actual!=null&&trial.choice.moeMiB>0&&r.expertRun.actual===0)
        throw Error('This build did not allocate an expert cache.')
      const rounds=[],samples=[]
      let observedSwap=loaded.swap
      for(let i=0;i<(depth==='complete'?3:1);i++){
        if(i){
          const check=await read()
          observedSwap=Math.max(observedSwap,check.swap)
          if(check.pressure>=2||check.swap==null||check.swap-initial.swap>1){
            unsafe=true
            throw Error('Calibration stopped to protect memory between repeats.')
          }
        }
        signal.throwIfAborted()
        const points=await probe(r,id,signal)
        signal.throwIfAborted()
        if(!points.length||points.some(t=>!(t.tokens>0&&Number.isFinite(t.ms)&&t.ms>0&&Number.isFinite(t.first))))throw Error('Missing calibration sample.')
        samples.push(...points)
        rounds.push(points.reduce((sum,t)=>sum+t.ms*40/t.tokens,0)/points.length)
      }
      signal.throwIfAborted()
      const after=await read()
      const peak=Math.max(observedSwap,after.swap)
      const swap=Number.isFinite(peak-before.swap)?Math.max(0,Math.round((peak-before.swap)*1024)):null
      if(after.pressure===4||swap==null||swap>1024||after.swap-initial.swap>1){unsafe=true;throw Error('Calibration stopped to protect memory. Close unused apps before restarting.')}
      const ms=Math.round(rounds.sort((a,b)=>a-b)[Math.floor(rounds.length/2)])
      const first=Math.round(samples.reduce((sum,t)=>sum+t.first,0)/samples.length)
      const high=loaded.pressure>=2||after.pressure>=2
      const reason=high?'High memory pressure':swap>256?'Swap growth above 256 MiB':null
      if(reason)remember(trial.target)
      rows.push({samples:samples.length,spread:Math.round(rounds.at(-1)-rounds[0]),high,reason,name:trial.name,choice:trial.choice,ms,first,swap,actual:r.expertRun?.actual})
      report()
    }
    complete=true
    report()
  }catch(error){
    if(/memory pressure|memory protection|insufficient memory/i.test(error.message))unsafe=true
    if(unsafe && r.moeTrial && !/unavailable/i.test(error.message))remember(current?.target)
    if(rows.length){
      skipped.push({name:current.name,reason:unsafe?'Stopped to protect memory.':'Interrupted before completion.'})
      report()
    }
    throw error
  }finally{
    manager.expertTrial={id,name:unsafe?'Stopping safely':'Restoring saved profile'}
    try{
      delete r.moeTrial
      manager.cancel=null
      if(!manager.closing){
        await manager.release()
        if(!unsafe)await manager.activate('llamacpp',id,false)
      }
    }finally{delete manager.expertTrial}
  }
}
