import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {Runtime} from '../runtime.js'
import {Engine} from '../engine.js'
import {Manager} from '../manager.js'
import * as exo from '../drivers/exo.js'
import {origin} from '../drivers/install.js'
const local=()=>({me:'a',leader:'a',primary:true,stable:true,active:0,nodes:[{id:'a',name:'Node A'},{id:'b',name:'Node B'}],instances:[]})
function fixture(t){
 const base=mkdtempSync(join(tmpdir(),'lim502-'))
 t.after(()=>rmSync(base,{recursive:true,force:true}))
 return new Manager(new Engine({file:join(base,'state.json')}))
}
const models=[{id:'one',label:'First'},{id:'two',label:'Second'}]
const saved={id:'d-1',hold:'Restored',model:'two'}
const state=()=>({...local(),deployments:[]})
const request={key:'exo',action:'joinLocal',sessionId:'chat',light:true,expectedOwner:null,expectedActive:null,role:'main',namespace:'LIM-Home',online:true}
test('EXO chat · only unambiguous coordinator choices',()=>{
 const pick=(overrides={},previous='one',catalog=models)=>exo.chatTarget({...state(),...overrides},catalog,previous)
 assert.equal(pick(),'one')
 assert.equal(pick({},'unknown',[models[1]]),'two')
 assert.equal(pick({},'unknown'),'')
 assert.equal(pick({},'one',[]),'')
 assert.equal(pick({deployments:[saved]}),'two')
 assert.equal(pick({instances:[{ready:true,model:'two'}]}),'two')
 for(const change of [{stable:false},{primary:false},{leader:'b'},{active:1},{deployments:undefined},
  {deployments:[saved,saved]},{deployments:[{...saved,model:'missing'}]},
  {instances:[{model:'two',ready:false}]},{instances:[{model:'one',ready:true,failed:true}]},
  {instances:[{},{}]},...['Manual','CrashLoop','StartFailed',null].map(hold=>({deployments:[{...saved,hold}]}))])
  assert.equal(pick(change),'',JSON.stringify(change))
})
function setup(t,role='main'){
 const m=fixture(t),r=m.runs.exo,s=state(),calls=[]
 assert.deepEqual(exo.settings(r.cfg),{role:'main',namespace:'LIM-Home',online:true})
 r.cfg.role=role
 m.activate=async(k,id)=>{calls.push([k,id]);m.active=k;r.ready=true;r.models=models;r.id=id}
 r.api=async()=>structuredClone(s)
 return {m,r,s,calls}
}
test('EXO chat · stale settings, session and owner rejected before starting',async t=>{
 const {m,calls}=setup(t)
 for(const change of [{namespace:'Other'},{online:false},{role:'worker'},{sessionId:''},{id:'two'},{expectedOwner:'omlx'},{expectedActive:'strata'}])
  await assert.rejects(m.command({...request,...change}),/changed|Invalid session/)
 m.agentBusy=()=>true
 await assert.rejects(m.command(request),/Session changed/)
 assert.deepEqual(calls,[])
})
for(const role of ['main','control','worker'])test('EXO chat · background launch in '+role,async t=>{
 const {m,s,calls}=setup(t,role)
 m.runs.exo.cfg.startup='resume'
 s.deployments=[saved]
 const {launchTicket:ticket}=await m.panelCommand({...request,role,background:true})
 assert.ok(ticket)
 await assert.rejects(m.panelCommand({...request,action:'rpcJob',ticket,sessionId:'other'}),/expired/)
 let result
 for(let i=0;i<100;i++){
  result=await m.panelCommand({...request,action:'rpcJob',ticket})
  if(!result.launchTicket)break
  await new Promise(resolve=>setTimeout(resolve,5))
 }
 assert.equal(result.pinned,'exo')
 assert.equal(result.choice?.model||'',role==='worker'?'':'two')
 assert.deepEqual(calls,role==='worker'?[['exo','']]:[['exo',''],['exo','two']])
})
test('EXO chat · no automatic retry after a crash',async t=>{
 const {m,s,calls}=setup(t)
 s.deployments=[{...saved,hold:'CrashLoop'}]
 const v=await m.command(request)
 assert.match(v.message,/repeated failures/)
 assert.deepEqual(calls,[['exo','']])
})

for(const via of ['join','joinLocal'])for(const policy of ['ask','resume','preferred'])test('Startup model · '+via+' · '+policy,async t=>{
 const {m,r,s,calls}=setup(t)
 assert.equal(r.cfg.startup,'ask')
 r.cfg.startup=policy
 r.cfg.preferred='one'
 r.cfg.selected='two'
 if(policy!=='preferred')s.deployments=[saved]
 await m.command(via==='join'?{key:'exo',action:via}:request)
 const expect=[['exo','']]
 if(policy!=='ask')expect.push(['exo',policy==='preferred'?'one':'two'])
 assert.deepEqual(calls,expect)
})
test('Preferred model never falls back to another deployment or catalog entry',async t=>{
 const {m,r,s,calls}=setup(t)
 r.cfg.startup='preferred'
 r.cfg.preferred='one'
 s.deployments=[saved]
 await m.command(request)
 assert.deepEqual(calls,[['exo','']])
 assert.equal(exo.startupTarget(state(),models,'two',{startup:'preferred',preferred:'missing'}),'')
 assert.equal(exo.startupTarget(state(),[models[0]],'one',{startup:'ask'}),'')
 assert.equal(exo.startupTarget(state(),models,'one',{role:'worker',startup:'preferred',preferred:'one'}),'')
})
test('Node settings reject stale menus and clear preferences on namespace change',async t=>{
 const {m,r,calls}=setup(t)
 r.models=models
 const save={key:'exo',role:'main',namespace:'LIM-Home',online:true,action:'cluster',startup:'preferred',preferred:'one'}
 await m.command(save)
 assert.equal(r.cfg.preferred,'one')
 await assert.rejects(m.command({...request,startup:'ask',preferred:''}),/settings changed/)
 await assert.rejects(m.command({...save,preferred:'missing'}),/available EXO model/)
 await m.command({...save,namespace:'Other'})
 assert.equal(r.cfg.startup,'ask')
 assert.equal(r.cfg.preferred,'')
 assert.deepEqual(calls,[])
})

for(const policy of ['preferred','resume','ask','standalone','other','worker','missing'])test('EXO dashboard chat · '+policy,async t=>{
 const {m,r,s}=setup(t,policy==='worker'?'worker':'main')
 r.cfg.startup=['ask','resume'].includes(policy)?policy:'preferred'
 r.cfg.preferred=policy==='missing'?'absent':'one'
 if(policy==='resume')s.deployments=[{...saved,model:'one'}]
 const {createHash}=await import('node:crypto')
 const pin=(sid,key)=>m.bindChoice(createHash('sha256').update(sid).digest('hex'),key,'two',key+'-local')
 pin('other','exo')
 pin('chat',policy==='other'?'omlx':'exo')
 await m.command({key:'exo',action:'join',dashboardChat:policy==='standalone'?undefined:'chat'})
 const expected=['preferred','resume'].includes(policy)?'one':'two'
 assert.equal(m.choice('chat').model,expected)
 if(policy==='other'){
   assert.equal(m.destination({id:'chat'}),undefined)
   assert.equal(m.choice('chat').provider,'omlx-local')
 }else assert.equal(m.destination({id:'chat'}).model,expected)
 assert.equal(m.choice('other').model,'two')
})
