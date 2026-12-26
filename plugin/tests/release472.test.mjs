import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Engine} from '../engine.js'
import {Manager} from '../manager.js'
import {Runtime} from '../runtime.js'
import {report,silence} from '../health.js'
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'lim472-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 return new Manager(new Engine({file:join(dir,'test.json')}))
}
test('An interrupted switch can restore the exact service once, with no message replay',async t=>{
 const m=fixture(t),calls=[]
 m.active='ollama'
 m.runs.ollama.child={}
 m.runs.ollama.id='old'
 m.startEngine=async(k,id,defer)=>{
   calls.push([k,id,defer])
   if(k==='omlx'){m.active=null;m.runs.ollama.child=null;throw Error('load failed')}
   m.active=k
 }
 await assert.rejects(m.activate('omlx','new'),/load failed/)
 const {recovery}=await m.view()
 assert.equal(recovery.key,'ollama')
 const request={action:'restoreEngine',key:'ollama',ticket:recovery.ticket}
 await assert.rejects(m.command({...request,ticket:'old'}),/expired/)
 m.inflight=true
 await assert.rejects(m.command(request),/Wait/)
 m.inflight=false
 await m.command(request)
 await assert.rejects(m.command(request),/expired/)
 assert.deepEqual(calls,[['omlx','new',false],['ollama','old',false]])
 assert.deepEqual(m.cfg.sessions,{})
})
test('EXO membership is never automatically restored',async t=>{
 const m=fixture(t)
 m.active='exo'
 m.runs.exo.child={}
 m.runs.exo.id='example'
 m.startEngine=async()=>{m.active=null;throw Error('unavailable')}
 await assert.rejects(m.activate('omlx','test'))
 assert.equal((await m.view()).recovery,undefined)
})
test('Diagnostics use a numeric allowlist even with hostile log content',t=>{
 const m=fixture(t)
 m.runs.ollama.last={id:'private',usage:{prompt_tokens:120,content:'private'},cached:121}
 m.engine.lastChat={input:'private',cached:0}
 m.runs.ollama.chatError='private'
 m.cfg.automatic='private'
 m.macCheck={listeners:[{key:'private'}],swap:2,pressure:1}
 const data=report(m)
 assert.equal(JSON.stringify(data).includes('private'),false)
 assert.equal(data.engines.ollama.input,120)
 assert.equal(data.engines.ollama.cached,undefined)
 assert.equal(Object.keys(data.engines).length,9)
})
test('Stall warning observes progress without replaying or killing a slow engine',()=>{
 const m={inflight:true,lastStreamActivity:200}
 assert.equal(silence(m,120199),undefined)
 assert.equal(silence(m,120200),120)
 m.inflight=false
 assert.equal(silence(m,123000),undefined)
 assert.equal(silence({active:'colibri',engine:{liveJob:{progress:1000}}},123000),122)
})
test('Unexpected exit clears readiness and stale model state',async()=>{
 const r=new Runtime('llamacpp',{profiles:{}})
 await r.spawn(['-e','process.exit(1)'],{},process.execPath)
 r.id='old';r.pendingModel='old';r.ready=true
 await r.done
 assert.equal(r.ready,false)
 assert.equal(r.pendingModel,null)
 assert.match(r.issue,/unexpectedly/)
})
import {takeRequest} from '../health.js'
test('Duplicate delivery is bounded to the same binding and request ID',()=>{
 const e={toolReports:new Map()}
 assert.ok(takeRequest(e,'4',50))
 assert.equal(takeRequest(e,'4',52),false)
 assert.ok(takeRequest(e,'5',53))
 assert.ok(takeRequest(e,'4',301000))
 e.toolReports=new Map()
 assert.ok(takeRequest(e,'4',301010))
 assert.ok(takeRequest(e,undefined))
})
