import test from 'node:test'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,writeFileSync,rmSync,linkSync} from 'node:fs'
import {Engine} from '../engine.js'
import {Manager} from '../manager.js'
import {sessionKey} from '../cache.js'
import {filter} from '../local-wire.js'
import {runtimeTracker} from '../compact.js'
import {shape,delivered,delivery,checkAllocation} from '../health.js'
import {weightBytes} from '../drivers/strata.js'

function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'lim503-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 return {dir,m:new Manager(new Engine({file:join(dir,'manager.json')}))}
}
const secret='test-mode'
const question='Remember the code ORBIT-73. Keep /my/explicit/path.'
const line='Current working directory: "/private/test-folder".'
const note='<system-reminder>\nThe following information describes your current session:\n\n'+line+'\n</system-reminder>'
const user=content=>({role:'user',content})
function proof(){
 const tracker=runtimeTracker(secret),session={}
 tracker.accept(session,{content:question,source:{kind:'user'}})
 tracker.accept(session,{content:note,source:{kind:'runtime-context',form:'snapshot',sections:[{name:'working-directory:current',text:line}]}})
 return tracker.header(session)
}
for(const key of ['exo','ollama','lmstudio','llamacpp','omlx','strata','unsloth']){
 test(key+' · keep all turns, omit only authenticated pure-chat metadata',()=>{
  const past=Array.from({length:32},(_,i)=>({role:i%2?'user':'assistant',content:'turn '+i}))
  const history=[user(question),user(note),...past,user('What was it?')]
  for(const enabled of [false,true]){
   const b={model:'future',messages:structuredClone(history)}
   const r={key,cfg:{tools:{read:enabled,write:false,edit:false}}}
   const counts=filter(r,b,{'x-colibri-runtime':proof()},{modeKey:secret})
   assert.equal(b.messages[0].content,(enabled?'[cwd: "/private/test-folder"]\n\n':'')+question)
   assert.deepEqual(b.messages.slice(1),history.slice(2))
   assert.equal(counts.runtimeRemoved,enabled?undefined:1)
  }
  for(const messages of [history,[...history,user(question),user(note)]]){
   const b={model:'future',messages:structuredClone(messages)}
   filter({key,cfg:{tools:{read:false,write:false,edit:false}}},b,{'x-colibri-runtime':messages===history?'':proof()},{modeKey:secret})
   assert.deepEqual(b.messages,messages)
  }
 })
}
test('Only aggregate counts in the last delivery for the matching model and session',async t=>{
 const {m}=fixture(t),r=m.runs.ollama
 m.active='ollama'
 Object.assign(r,{id:'alpha',ready:true,child:{pid:2},profile:{},models:[{id:'alpha',label:'Friendly model'}]})
 const s=sessionKey(m.engine.modeKey,'A')
 const data=shape({messages:[user(question),{role:'assistant'},{role:'system'},{role:'tool'}],tools:[{name:'private'}]},234)
 for(const hit of [0,20,undefined,-1,50]){
  delivered(r,s,'alpha',data,{input:30,cached:hit})
  const get=async sid=>(await m.view(true,sid)).rows.find(row=>row.key==='ollama')
  const row=await get('A')
  assert.equal(row.audit.cached,[0,20].includes(hit)?hit:undefined)
  assert.equal(row.audit.messages,4)
  assert.equal(row.audit.results,1)
  assert.equal(row.names.alpha,'Friendly model')
  assert.doesNotMatch(JSON.stringify(row.audit),/ORBIT|private/)
  assert.equal((await get('B')).audit,undefined)
  assert.equal(delivery(r,s,'other'),undefined)
 }
})
test('Pressure check tolerates unknown or transient readings, refuses sustained critical pressure',async()=>{
 for(const level of [undefined,1,2])await checkAllocation(async()=>({pressure:level}))
 const transient=[4,1]
 await Promise.all([checkAllocation(async()=>({pressure:transient.shift()})),
   assert.rejects(checkAllocation(async()=>({pressure:4})),/Critical Mac/)])
 assert.equal(transient.length,0)
})
test('Strata · unique local weights, including hard links, without reading payloads',async t=>{
 const {dir}=fixture(t),p=join(dir,'one.gguf'),q=join(dir,'two.gguf')
 writeFileSync(p,'test')
 linkSync(p,q)
 assert.equal(await weightBytes({args:['--native',p,'--native-dense-gguf',p,'--ple-gguf',q]}),4)
 assert.equal(await weightBytes({args:['--other',p]}),undefined)
})
test('Cancellation is bound to the active chat and current load',async t=>{
 const {m}=fixture(t),r=m.runs.strata
 m.active='strata'
 m.launch={sid:'A'}
 r.loadControl={id:'valid'}
 const req={key:'strata',action:'cancelChatLoad',ticket:'valid',sessionId:'A'}
 for(const diff of [{sessionId:'B'},{ticket:'old'},{key:'ollama'}])await assert.rejects(m.panelCommand({...req,...diff}))
 assert(!r.loadControl.cancelled)
 await m.panelCommand(req)
 assert(r.loadControl.cancelled)
})
test('A stale resident check cannot overwrite a newer selection',async t=>{
 const {m}=fixture(t)
 const r={key:'ollama',ready:true,id:'before',driver:{resident:async()=>{throw Error('offline')}}}
 m.active=r.key
 await m.refreshResident(r)
 assert.equal(r.unverified,true)
 r.driver.resident=async()=>{r.id='new';return 'old'}
 await m.refreshResident(r)
 assert.equal(r.id,'new')
 r.driver.resident=async()=>'confirmed'
 await m.refreshResident(r)
 assert.equal(r.id,'confirmed')
 assert.equal(r.unverified,false)
})
