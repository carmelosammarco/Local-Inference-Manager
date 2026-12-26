import test from 'node:test'
import assert from 'node:assert/strict'
import {Runtime} from '../runtime.js'
import {Manager} from '../manager.js'
import * as exo from '../drivers/exo.js'

const model='org/test-4bit', path='/deployments/old-1/resume'
function setup(){
 const r=new Runtime('exo',{role:'main',namespace:'test',profiles:{}})
 const s={primary:true,stable:true,me:'a',leader:'a',nodes:[],active:0,instances:[],
   deployments:[{id:'old-1',model,hold:'Restored'}],completed:[model]}
 const calls=[]
 const ready=()=>{s.instances=[{model,ready:true,nodes:['a'],deployment:'old-1'}]}
 r.child={};r.ready=true;r.models=[{id:model}]
 r.api=async(url,body)=>{
   if(url==='/_lim/status')return structuredClone(s)
   if(url==='/v1/models?status=downloaded')return {data:r.models}
   calls.push(url)
   assert.equal(url,path)
   assert.deepEqual(body,{})
   ready()
   return {deployment_id:'old-1'}
 }
 const manager=Object.assign(Object.create(Manager.prototype),{runs:{exo:r},cfg:{exo:r.cfg},active:'exo',save(){},bridge(){return null}})
 return {r,s,calls,ready,manager}
}
test('Resume one restored deployment without claiming or deleting it',async()=>{
 const {r,s,calls}=setup()
 assert.equal(exo.summary(s).saved.label,'Paused')
 await r.activate(model,true)
 assert.equal(r.id,model)
 assert.equal(r.owned,null)
 await r.activate(model,true)
 await exo.leave(r)
 assert.deepEqual(calls,[path])
})
test('Deferred selection does not resume until the first request',async()=>{
 const {r,calls}=setup()
 await r.activate(model,true,()=>{},true)
 assert.equal(r.pendingModel,model)
 assert.equal(r.id,'')
 assert.deepEqual(calls,[])
 await r.activate(model,true)
 assert.equal(r.pendingModel,null)
 assert.deepEqual(calls,[path])
})
for(const [label,change,reason] of [
 ['another model',s=>s.deployments[0].model='other',/shared, external or busy/],
 ['ambiguous',s=>s.deployments.push({...s.deployments[0]}),/saved deployments/],
 ['invalid ID',s=>s.deployments[0].id='../model',/saved deployments/],
 ['crash loop',s=>s.deployments[0].hold='CrashLoop',/repeated failures/],
 ['failed start',s=>s.deployments[0].hold='StartFailed',/repeated failures/],
 ['expired wait',s=>s.deployments[0].hold='WaitedTooLong',/manually/],
 ['insufficient memory',s=>Object.assign(s.deployments[0],{hold:null,waiting:'DoesNotFit'}),/memory/],
 ['missing peer',s=>Object.assign(s.deployments[0],{hold:null,waiting:'DeviceAway'}),/offline/],
 ['busy',s=>s.active=1,/processing/],
 ['unstable',s=>s.stable=false,/reconnecting/],
 ['worker',s=>s.primary=false,/elected/]
])test('No write for '+label,async()=>{
 const {r,s,calls}=setup();change(s)
 await assert.rejects(r.activate(model,true),reason)
 assert.deepEqual(calls,[])
})
for(const concurrent of [true,false])test('409 rechecks state without retrying · '+concurrent,async()=>{
 const {r,ready}=setup(),api=r.api
 let writes=0
 r.api=async(url,...args)=>{
   if(url!==path)return api(url,...args)
   writes++
   if(concurrent)ready()
   throw Error('The engine replied HTTP 409')
 }
 if(concurrent){await r.activate(model,true);assert.equal(r.id,model)}
 else await assert.rejects(r.activate(model,true),/state changed/)
 assert.equal(writes,1)
})
test('Dashboard recovery only clears matching load errors after readiness',async()=>{
 const {manager:m,r,s,ready}=setup()
 m.activationError={key:'exo',model,message:'load'}
 r.exoLoadError={model,message:'load'};r.chatError='load'
 await m.syncCluster(r)
 assert.ok(m.activationError)
 ready();s.active=1
 await m.syncCluster(r);assert.ok(m.activationError)
 s.active=0;await m.syncCluster(r)
 assert.equal(m.activationError,null);assert.equal(r.chatError,null)
 assert.equal(r.id,model)
 m.activationError={key:'exo',model:'other',message:'unrelated'}
 r.chatError='network'
 await m.syncCluster(r)
 assert.equal(m.activationError.message,'unrelated');assert.equal(r.chatError,'network')
})
test('Fresh placement remains available without saved deployments',async()=>{
 const {r,s,ready}=setup(),api=r.api
 s.deployments=[]
 r.api=async url=>{
   if(url.startsWith('/instance/previews?'))return {previews:[{instance:{}}]}
   if(url==='/instance'){ready();return {deployment_id:'old-1'}}
   return api(url)
 }
 await r.activate(model,true)
 assert.equal(r.owned,'old-1')
})
const next='org/next'
function local(){
 const ctx=setup()
 Object.assign(ctx.s,{nodes:[{id:'a',state:'Alive'}],sources:[],downloads:[]})
 ctx.r.models.push({id:next})
 ctx.r.explicitModel=next
 return ctx
}
test('EXO · only a deliberate choice can replace a local resumed model',async()=>{
 const {r,s}=local()
 const phases=[]
 await r.activate(model,true,v=>phases.push(v))
 assert.deepEqual(phases,['Restoring model'])
 s.instances[0].id='running'
 s.deployments[0].hold=null
 assert.equal((await exo.confirmReplacement(r,s,next)).instance,'running')
 for(const patch of [{active:1},{stable:false},{leader:'b'},{sources:['a']},{nodes:[]},{nodes:[{id:'a',state:'Suspect'}]}])
  await assert.rejects(exo.confirmReplacement(r,{...s,...patch},next),e=>!e.exoChallenge)
 delete r.explicitModel
 await assert.rejects(exo.confirmReplacement(r,s,next),/Select/)
 r.resumed=null
 await assert.rejects(exo.confirmReplacement(r,s,next),/external/)
})
for(const kind of ['peer','download'])test('EXO · confirm '+kind+' risk and reject changed or expired consent',async()=>{
 const {r,s}=local()
 if(kind==='peer')s.nodes.push({id:'b',state:'Alive',name:'Other Mac'})
 else s.downloads=['org/large']
 const ask=async()=>{
  let token
  await assert.rejects(exo.confirmReplacement(r,s,next),e=>{
    token=e.exoChallenge?.token
    return !!token&&e.exoChallenge.message.includes(kind==='peer'?'Other Mac':'org/large')
  })
  return token
 }
 r.consent=await ask()
 r.replaceChallenge.until=0
 r.consent=await ask()
 s.downloads.push('org/extra')
 r.consent=await ask()
 await exo.confirmReplacement(r,s,next)
 await ask()
})
test('EXO · explicit deferred switch skips dormant model and avoids prompting on one idle Mac',async t=>{
 const {r,s,calls}=local()
 let removed=0
 t.mock.method(globalThis,'fetch',async(url,init)=>{
   assert.equal(init.method,'DELETE')
   const guard=JSON.parse(decodeURIComponent(init.headers['X-LIM-Switch']))
   assert.deepEqual(guard,{model,instance:'',nodes:['a'],placement:[],downloads:[]})
   assert.equal(new URL(url).pathname,'/instance/old-1')
   s.deployments=[]
   removed++
   return {ok:true}
 })
 r.autoJoinTarget=next
 await assert.rejects(r.activate(next,true,()=>{},true),/changed/)
 delete r.autoJoinTarget
 assert.equal(removed,0)
 await r.activate(next,true,()=>{},true)
 assert.equal(removed,1)
 assert.equal(r.pendingModel,next)
 assert.deepEqual(calls,[])
})
test('EXO · switching an owned instance checks identity and never starts after a refused release',async t=>{
 const {r,s,ready,calls}=local()
 ready()
 s.instances[0].id='running'
 s.deployments[0].hold=null
 r.owned='old-1'
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  assert.equal(JSON.parse(decodeURIComponent(opts.headers['X-LIM-Switch'])).instance,'running')
  return {ok:false,status:409}
 })
 await assert.rejects(r.activate(next,true),/release|changed/)
 assert.deepEqual(calls,[])
 assert.equal(r.owned,'old-1')
})
test('EXO · local click marker expires even on failure',async()=>{
 const {r,manager}=setup()
 manager.activate=async()=>{assert.equal(r.explicitModel,next);throw Error('test')}
 await assert.rejects(manager.selectModel('exo',next),/test/)
 assert.equal(r.explicitModel,undefined)
})
test('EXO · phases follow the operation, independent of startup policy',()=>{
 const {s}=local()
 assert.equal(exo.modelPhase(s,next),'Switching model')
 assert.equal(exo.modelPhase(s,model),'Restoring model')
 s.deployments=[]
 assert.equal(exo.modelPhase(s,next),'Loading model')
 s.instances=[{model}]
 assert.equal(exo.modelPhase(s,next),'Switching model')
})
for(const mode of ['saved','resumed','owned'])test('EXO · one idle Mac switches immediately from '+mode+' and waits for ready',async t=>{
 const {r,s,ready,calls}=local()
 if(mode!=='saved'){
  ready()
  s.deployments[0].hold=null
  s.instances[0].id='running'
  if(mode==='owned')r.owned='old-1'
  else r.resumed={id:'old-1',model}
 }
 const api=r.api,steps=[]
 r.api=async url=>{
   if(url.startsWith('/instance/previews?')){steps.push('plan');return {previews:[{instance:{}}]}}
   if(url==='/instance'){
     steps.push('create')
     s.instances=[{id:'current',deployment:'fresh',model:next,ready:true,nodes:['a']}]
     s.deployments=[{id:'fresh',model:next}]
     return {deployment_id:'fresh'}
   }
   return api(url)
 }
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
   const guard=JSON.parse(decodeURIComponent(opts.headers['X-LIM-Switch']))
   assert.equal(guard.instance,mode==='saved'?'':'running')
   steps.push('release')
   s.instances=[];s.deployments=[]
   return {ok:true}
 })
 await r.activate(next,true,phase=>steps.push(phase))
 assert.deepEqual(steps,['release','Switching model','plan','create'])
 assert.equal(r.id,next)
 assert.equal(r.owned,'fresh')
 assert.deepEqual(calls,[])
})
