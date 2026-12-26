import test from 'node:test'
import assert from 'node:assert/strict'
import {Manager} from '../manager.js'
import {Runtime} from '../runtime.js'
import * as exo from '../drivers/exo.js'
const id='group/test'
function make(){
 const cfg={role:'main',namespace:'LIM',profiles:{[id]:{ctx:8192,thinking:true}}}
 const r=new Runtime('exo',cfg),m=Object.create(Manager.prototype)
 const state={me:'mac',leader:'mac',stable:true,primary:true,instances:[],nodes:[],completed:[],active:0}
 Object.assign(m,{cfg:{exo:cfg},active:'exo',runs:{exo:r},save(){this.saved=(this.saved||0)+1},bridge(){return null}})
 r.child={};r.ready=true;r.models=[]
 r.api=async path=>{
   if(path==='/_lim/status')return structuredClone(state)
   m.reads=(m.reads||0)+1
   return {data:state.completed.map(id=>({id,contextLength:4096}))}
 }
 return {r,m,state}
}
test('EXO · online defaults, saved offline preference',()=>{
 const {r}=make()
 assert.equal(exo.settings(r.cfg).online,true)
 assert.equal(exo.settings({...r.cfg,online:false}).online,false)
})
test('EXO · dashboard download, ready, profile, release and idempotent idle polling',async()=>{
 const {m,r,state}=make()
 await m.syncCluster(r)
 state.instances=[{deployment:'a',model:id,ready:false}]
 state.dashboard='a'
 await m.syncCluster(r)
 assert.equal(r.models.length,0)
 state.completed=[id]
 await Promise.all([m.syncCluster(r),m.syncCluster(r)])
 assert.equal(r.models[0].id,id)
 assert.ok(!r.id)
 state.instances[0].ready=true
 state.active=1
 await m.syncCluster(r)
 assert.ok(!r.id)
 state.active=0
 await m.syncCluster(r)
 assert.equal(r.id,id)
 assert.equal(r.owned,'a')
 assert.equal(r.profile.thinking,true)
 assert.equal(r.context,4096)
 const saved=m.saved,reads=m.reads
 await m.syncCluster(r)
 assert.equal(m.saved,saved)
 assert.equal(m.reads,reads)
 state.instances=[]
 await m.syncCluster(r)
 assert.equal(r.id,'')
 assert.equal(r.cfg.selected,'')
 assert.equal(r.models.length,1)
})
test('EXO · ignore worker, unstable and stale results',async()=>{
 const {m,r,state}=make()
 state.completed=[id]
 r.cfg.role='worker'
 await m.syncCluster(r)
 r.cfg.role='main'
 state.stable=false
 await m.syncCluster(r)
 assert.ok(!m.reads)
 state.stable=true
 const p=m.syncCluster(r)
 m.active='ollama'
 await p
 assert.equal(r.models.length,0)
 assert.ok(!m.saved)
})
test('EXO · wait for transient busy state, never bypass another source',async()=>{
 const {r,state}=make()
 r.id=id
 state.instances=[{ready:true,model:id}]
 state.active=1
 const original=r.api
 r.api=async path=>{const s=await original(path);state.active=0;return s}
 await exo.authorize(r,AbortSignal.timeout(1800))
 state.active=1;state.sources=['peer']
 await assert.rejects(exo.authorize(r,AbortSignal.timeout(1800)),/processing/)
})
