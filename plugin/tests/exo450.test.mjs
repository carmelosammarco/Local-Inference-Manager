import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {Runtime} from '../runtime.js'
import {Engine} from '../engine.js'
import {Manager} from '../manager.js'
import * as exo from '../drivers/exo.js'
import {origin} from '../drivers/install.js'
const local=()=>({me:'a',leader:'a',primary:true,stable:true,active:0,nodes:[{id:'a',name:'Node A'},{id:'b',name:'Node B'}],instances:[]})
function fixture(t){
 const base=mkdtempSync(join(tmpdir(),'lim450-'))
 t.after(()=>rmSync(base,{recursive:true,force:true}))
 return new Manager(new Engine({file:join(base,'state.json')}))
}
test('EXO · explicit participation, separate settings and engine revision',async t=>{
 const m=fixture(t),key='exo'
 assert.equal(origin(key).repo,'exo-explore/exo')
 const before=JSON.stringify(m.cfg.omlx)
 await m.command({key,action:'cluster',role:'worker',namespace:'LIM-Desk',online:false})
 assert.equal(JSON.stringify(m.cfg.omlx),before)
 assert.equal(new Manager(m.engine).cfg.exo.role,'worker')
 assert.equal(m.active,null)
 for(const namespace of ['../test','','a b','a'.repeat(49)])
   await assert.rejects(m.command({key,action:'cluster',role:'main',namespace}),/letters/)
 assert.throws(()=>exo.settings({role:'invalid',namespace:'lim'}),/role/)
})
test('EXO · manual paths, model folder and version persist independently',async t=>{
 const m=fixture(t),key='exo',path=join(m.file,'..')
 await m.command({key,action:'workspace',create:true,path})
 const root=join(path,'my models')
 mkdirSync(root)
 for(const label of ['alpha','beta']){
   const bin=join(path,label,'.venv/bin')
   mkdirSync(bin,{recursive:true})
   mkdirSync(join(path,label,'dashboard/build'),{recursive:true})
   writeFileSync(join(path,label,'dashboard/build/index.html'),'dashboard')
   for(const name of ['exo','python3'])writeFileSync(join(bin,name),'fixture',{mode:0o700})
   await m.command({key,action:'install',config:{label,root,exe:join(bin,'exo'),port:52415}})
 }
 const after=new Manager(m.engine)
 assert.equal(after.cfg.exo.root,root)
 assert.notEqual(after.cfg.omlx.root,root)
 assert.ok(after.cfg.exo.exe.includes('beta'))
 assert.ok(after.cfg.installs.exo.some(x=>x.label==='alpha'))
})
test('EXO · consent tied to one snapshot and one stop, refusal keeps the node active',async t=>{
 const m=fixture(t),r=m.runs.exo,s=local()
 m.active='exo'
 r.child={};r.ready=true;r.api=async()=>s
 s.primary=false;s.leader='b'
 s.instances=[{model:'model',nodes:['a','b']}]
 const stop=()=>m.command({key:'exo',action:'stop'})
 const first=(await stop()).exoChallenge
 assert.match(first.message,/Node B/)
 assert.ok(r.alive)
 assert.equal(m.active,'exo')
 s.active=1
 const next=await m.command({key:'exo',action:'stop',exoConsent:first.token})
 assert.notEqual(next.exoChallenge.token,first.token)
 assert.match(next.exoChallenge.message,/not verifiable/)
 r.consent=next.exoChallenge.token
 await exo.guardExit(r)
 assert.equal(r.challenge,undefined)
 r.consent=null
 await assert.rejects(exo.guardExit(r),/confirm/)
 r.api=async()=>{throw Error('offline')}
 assert.match((await stop()).exoChallenge.message,/uncertain/)
 assert.ok(r.alive)
})
test('EXO · confirmed switch leaves before starting the next engine',async t=>{
 const m=fixture(t),r=m.runs.exo,s=local()
 s.active=1
 m.active='exo';r.child={};r.ready=true;r.api=async()=>s
 m.installed=()=>({});m.portInUse=async()=>false;m.open=async()=>({})
 r.stop=async()=>{await exo.guardExit(r);r.child=null}
 const next=m.runs.ollama
 next.preflight=async()=>'';next.activate=async()=>{assert.equal(r.alive,false);next.child={}}
 const args={key:'ollama',action:'start'}
 const {exoChallenge}=await m.command(args)
 assert.equal(m.active,'exo')
 await m.command({...args,exoConsent:exoChallenge.token})
 assert.equal(m.active,'ollama')
 assert.equal(r.consent,undefined)
})
test('EXO · shared model, uncertain state and downloads require attention',()=>{
 assert.equal(exo.risk(local()),'')
 assert.ok(exo.risk({...local(),stable:false}))
 assert.ok(exo.risk({...local(),downloads:['model']}))
 assert.equal(exo.risk({...local(),instances:[{nodes:['a'],model:'local'}]}),'')
})
test('EXO · no concurrent request, worker or minority authorisation',async()=>{
 const s=local(),r={cfg:{role:'main'},api:async()=>s,id:'m'}
 s.instances=[{model:'m',ready:true}]
 await exo.authorize(r)
 for(const change of [{stable:false},{leader:'b'},{primary:false},{active:1},{instances:[]}]){
   await assert.rejects(exo.authorize({...r,api:async()=>({...s,...change})}))
 }
 await assert.rejects(exo.authorize({...r,cfg:{role:'worker'}}))
})
test('EXO · downloaded text models, active instances, deferred load and thinking',async()=>{
 const s=local(),r=new Runtime('exo',{role:'main',namespace:'test',profiles:{a:{ctx:4096,thinking:true}}})
 r.child={};r.ready=true
 r.api=async path=>path==='/_lim/status'?s:{data:[{id:'a',tasks:['TextGeneration']},{id:'b',tasks:['TextToImage']}]}
 r.models=await exo.catalog(r)
 assert.deepEqual(r.models.map(m=>m.id),['a'])
 await r.activate('a',true,()=>{},true)
 assert.equal(r.pendingModel,'a')
 s.instances=[{id:'instance',model:'a',ready:true,nodes:['a']}]
 await r.activate('a',true)
 assert.equal(r.id,'a');assert.equal(r.context,4096)
 assert.equal(exo.chat(r,{}).body.enable_thinking,true)
 r.cfg.role='worker'
 assert.deepEqual(await exo.catalog(r),[])
})
test('EXO · choose a valid distributed placement and refuse failed previews',()=>{
 assert.equal(exo.placement([{instance:'bad',error:'memory'},{instance:'small',memory_delta_by_node:{a:1}},{instance:'wide',memoryDeltaByNode:{a:1,b:1}}]),'wide')
 assert.throws(()=>exo.placement([]),/distribution/)
})


test('EXO · count connected computers only, never publish peer metadata',()=>{
 const s=local()
 s.nodes=[{state:'Alive',name:'private'},{state:'Gone'},{state:'Alive'},{state:'Suspect'}]
 assert.deepEqual(exo.summary(s),{count:2,primary:true,stable:true,active:0})
 assert.equal(exo.summary(null),null)
})
test('EXO · same number of participants prefers RDMA if offered',()=>{
 const models=['MlxRing','MlxJaccl'].map(instance_meta=>({instance:instance_meta,instance_meta,memory_delta_by_node:{a:1,b:1}}))
 assert.equal(exo.placement(models),'MlxJaccl')
})
