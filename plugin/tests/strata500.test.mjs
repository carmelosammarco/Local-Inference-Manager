import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {Engine} from '../engine.js'
import {Manager} from '../manager.js'
import {fields} from '../runtime.js'
import * as d from '../drivers/strata.js'

const base={model_name:'demo',backend:'metal',exe:'component:test',args:['--max-context','8192'],qwen4_mtp:'/demo/mtp',api_key:'unused'}
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'lim-strata-test-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const m=new Manager(new Engine({file:join(dir,'engine.json')}))
 const r=m.runs.strata
 r.models=[{id:'demo',strata:d.features(base)},{id:'other',strata:{mtp:false}}]
 return {dir,m,r}
}
test('Strata · native launch profile isolated, MTP opt-in and explicit context',()=>{
 const p=fields(d.definition,{ctx:2048})
 assert.equal(p.mtp,false)
 const clone=d.privateProfile(base,p,'private.log')
 assert.equal(clone.api_key,undefined)
 assert.equal(clone.qwen4_mtp_mode,'off')
 assert.equal(clone.thinking,'off')
 assert.equal(clone.args[1],'2048')
 assert.equal(base.args[1],'8192')
 assert.equal(base.api_key,'unused')
 assert.equal(d.privateProfile(base,{...p,mtp:true},'x').qwen4_mtp_mode,'on')
 assert.throws(()=>d.privateProfile({...base,qwen4_mtp:null},{...p,mtp:true},'x'),/No MTP/)
 assert.throws(()=>fields(d.definition,{mtp:'true'}))
})
test('Strata · official launcher layout and catalog validation',async t=>{
 const {dir,r,m}=fixture(t)
 const path=join(dir,'strata-demo.json')
 writeFileSync(path,JSON.stringify(base))
 const row={source_config:path,id:'demo',component_status:'present',context_tokens:8192}
 const rows=[row,row,{...row,id:'other'},{id:'missing'},{...row,id:'__proto__'}]
 const exe=join(dir,'strata')
 writeFileSync(exe,"#!/bin/sh\ncat <<'EOF2'\n"+JSON.stringify({ok:true,models:rows})+"\nEOF2\n",{mode:0o700})
 r.cfg.exe=exe
 await m.scan('strata')
 assert.equal(r.strataIssues.length,2)
 assert.equal(r.models.length,1)
 assert.equal(m.list('strata')[0].file,undefined)
 assert.equal(m.list('strata')[0].strata.mtp,true)
 await assert.rejects(d.validateModel(r.models[0],{mtp:true}),/MTP files/)
 writeFileSync(path,JSON.stringify({...base,exe:'component:../bad'}))
 await assert.rejects(d.validateModel(r.models[0],{}),/Metal component/)
})
test('Strata · independent saved profiles and safe provider identification',async t=>{
 const {m,r}=fixture(t)
 assert.equal(m.key('strata-local'),'strata')
 assert.equal(m.key('strata-other'),null)
 await m.command({key:'strata',action:'profile',id:'demo',profile:{mtp:true}})
 assert.equal(r.strataProfile('demo').mtp,true)
 assert.equal(r.strataProfile('other').mtp,false)
 await assert.rejects(m.command({key:'strata',action:'profile',id:'other',profile:{mtp:true}}),/draft layer/)
 assert.equal(r.strataProfile('other').mtp,false)
})
test('Strata · background session detection excludes unrelated names',()=>{
 assert(d.externalProcess('/Applications/Strata.app/Contents/MacOS/strata-desktop'))
 assert(d.externalProcess('/tmp/a b/bin/strata'))
 assert(!d.externalProcess('/tmp/strata-helper\n/usr/bin/node'))
})
test('Strata · observed activation, caching and permission states',()=>{
 const r={strataState:{mtp:'Requested'},loadControl:{}}
 d.observe(r,'Mapping the experts')
 assert.equal(r.loadControl.phase,'Mapping expert weights')
 d.observe(r,'metal: decode window\nconversation cache off\nMTP draft round')
 assert.deepEqual(r.strataState,{mtp:'Active',parking:false,metal:true})
 d.observe(r,'drafting is not available\npermission denied')
 assert.equal(r.strataState.mtp,'Unavailable')
 assert.match(r.issue,/Documents/)
})
test('Strata · cancellation is scoped to a current load',async t=>{
 const {m,r}=fixture(t)
 m.active='strata'
 r.loadControl={id:'current',start:Date.now(),phase:'Loading'}
 const req={key:'strata',action:'cancelRpcLoad'}
 await assert.rejects(m.command({...req,ticket:'old'}))
 assert(!r.loadControl.cancelled)
 await m.command({...req,ticket:m.loadProgress().cancelId})
 assert(r.loadControl.cancelled)
})
for(const failed of [false,true])test('Strata · restores original MTP preference after '+(failed?'interruption':'comparison'),async t=>{
 const {m,r}=fixture(t)
 m.active='strata'
 r.ready=true
 r.id='demo'
 r.cfg.profiles.demo={mtp:true}
 const sequence=[]
 m.release=async()=>{}
 m.activate=async()=>sequence.push(r.strataProfile('demo').mtp)
 m.test=async()=>{
   const value=r.strataProfile('demo').mtp
   sequence.push(value)
   if(failed&&value)throw Error('interrupted')
   r.strataState={mtp:value?'Active':'Off'}
   return [{name:'Short'}]
 }
 const job=m.command({key:'strata',action:'compareMtpStrata',id:'demo'})
 if(failed)await assert.rejects(job,/interrupted/)
 else await job
 assert.deepEqual(sequence,[false,true,true])
 assert.equal(r.strataOverride,undefined)
 assert.equal(r.cancelSignal,undefined)
 assert.equal(m.benchmarks.strata?.length,failed?undefined:2)
})
