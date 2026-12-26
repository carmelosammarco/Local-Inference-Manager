import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync,statSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Engine} from '../engine.js'
import {Manager} from '../manager.js'
import {Protection,risk,fingerprint} from '../protection.js'
import {delivered,delivery,checkAllocation} from '../health.js'
import {features,privateProfile} from '../drivers/strata.js'

function setup(t){
 const dir=mkdtempSync(join(tmpdir(),'lim504-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 return new Manager(new Engine({file:join(dir,'engine.json')}))
}
for(const mode of ['balanced','conservative','monitor']){
 test(mode+' · samples, recovery and duration',()=>{
  const state={}
  const read=(pressure,at)=>risk(state,{pressure,swap:1},at,mode,false)
  assert.equal(read(4,0),false)
  assert.equal(read(4,2000),mode==='conservative')
  assert.equal(read(4,4000),mode!=='monitor')
  assert.equal(read(4,10000),false)
  assert.equal(read(undefined,12000),false)
  assert.equal(read(4,14000),false)
  assert.equal(read(1,16000),false)
 })
}
test('Swap growth alone cannot trigger a stop',async()=>{
 for(const large of [true,false]){
  const state={}
  for(const [time,pressure,swap,expected] of [[0,1,1,false],[2000,1,3,false],[4000,2,1,false],[6000,2,1.25,false],[8000,2,1.25,large],[10000,2,1.5,true]])
   assert.equal(risk(state,{pressure,swap},time,'conservative',large),expected)
 }
 await checkAllocation(async()=>({pressure:4}),'monitor')
})
test('Late readings cannot stop generation, history bounded and private',async t=>{
 const p=setup(t).protection,owner={}
 let read,stops=0
 p.read=()=>new Promise(resolve=>{read=resolve})
 const done=p.begin(owner,'strata','secret-name',{a:'private-path'},null,()=>stops++)
 done(true)
 read({pressure:4})
 await Promise.resolve()
 assert.equal(stops,0)
 p.turn(owner,424)
 const copy=new Protection(p.file,p.mode)
 assert.equal(copy.rows.get(owner.resourceKey).lastTurn,424)
 assert.doesNotMatch(readFileSync(p.file,'utf8'),/secret-name|private-path/)
 assert.equal(statSync(p.file).mode&511,384)
 for(let i=0;i<66;i++)p.save(fingerprint('exo',String(i)),{loads:i})
 assert.equal(p.rows.size,64)
 assert.equal(p.rows.has(owner.resourceKey),false)
})
test('Catalog upgrade coalesces, never reselects or imports new models',async t=>{
 const m=setup(t),r=m.runs.strata
 r.models=r.cfg.catalog=[{id:'one'},{id:'missing'}]
 r.cfg.selected='missing'
 let calls=0
 r.driver={...r.driver,catalog:async()=>{calls++;return [{id:'one',bytes:876,strata:{resources:{slots:12}},file:'private'},{id:'added'}]}}
 await Promise.all([m.upgradeStrata(),m.upgradeStrata()])
 await m.upgradeStrata()
 assert.equal(calls,1)
 assert.equal(r.cfg.selected,'missing')
 assert.deepEqual(r.cfg.catalog,[{id:'one',bytes:876,strata:{resources:{slots:12}}},{id:'missing'}])
})
test('Private overrides, upper bounds and unsupported settings',()=>{
 const args=['--expert-cache','64','--prefill','auto','--mmap-experts']
 const c={args,args_written:[...args]}
 assert.equal(features(c).resources.mmap,true)
 const copy=privateProfile(c,{expertSlots:0,prefillChunk:'512',ctx:4096})
 assert.deepEqual(copy.args,['--expert-cache','0','--prefill','512','--mmap-experts'])
 assert.deepEqual(copy.args,copy.args_written)
 assert.equal(c.args[1],'64')
 assert.deepEqual(privateProfile(c,{}).args,args)
 assert.throws(()=>privateProfile(c,{expertSlots:65}))
 assert.throws(()=>privateProfile({args:[]},{expertSlots:1}))
 assert.throws(()=>privateProfile(c,{ctx:512,prefillChunk:'1024'}))
})
test('Cache evidence is independent of hit counts',()=>{
 const owner={},s='a'.repeat(32)
 for(const [data,source] of [[{},undefined],[{cached:30},'Reuse · source unknown'],[{pagedRead:true},'Paged cache · tier unknown'],[{diskRead:true,firstDisk:true},'SSD read · first request']]){
  delivered(owner,s,'m',{}, {...data,input:100,selectionsRemoved:2})
  assert.equal(delivery(owner,s,'m').source,source)
  assert.equal(delivery(owner,s,'m').selections,2)
 }
})
test('Dashboard mode survives restart and rejects unknown values',async t=>{
 const m=setup(t)
 assert.equal(m.protection.mode(),'balanced')
 await m.panelCommand({action:'protection',key:'colibri',value:'monitor'})
 assert.equal(new Manager(new Engine({file:m.engine.file})).protection.mode(),'monitor')
 await assert.rejects(m.panelCommand({action:'protection',key:'colibri',value:'other'}))
})
