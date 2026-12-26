import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {runInNewContext} from 'node:vm'
import {Manager} from '../manager.js'
import {Engine} from '../engine.js'
import {observe} from '../drivers/strata.js'

const ui=readFileSync(new URL('../client.js',import.meta.url),'utf8')
const extract=(name,next,env={})=>runInNewContext('('+ui.slice(ui.indexOf('function '+name+'('),ui.indexOf('function '+next+'(')).trim()+')',env)
const transition=extract('transitionState','worker492')
const text=(...xs)=>xs.filter(Boolean).join(' ')
const facts=extract('strataFacts','transitionState',{strong:text,el:text,stat4:text,hint:text,fmt:String})
const keys=['colibri','ollama','lmstudio','llamacpp','omlx','unsloth','exo','strata']
for(const from of keys)test(from+' · switch status stays on the correct engine',()=>{
 for(const to of keys){
  const changing={key:to}
  const stop=transition({stage:'Stopping · '+from,phaseKey:from,active:from,rpcProgress:{key:to,managed:true}},changing)
  assert.equal(stop.key,from)
  assert.equal(stop.waiting,from===to?null:to)
  assert.equal(stop.managed,null)
  for(const phase of ['Starting','Loading']){
   const state={stage:phase+' · '+to,phaseKey:to,active:to,rpcProgress:{key:to,managed:true}}
   const chat=transition(state,changing)
   assert.equal(chat.phase,phase)
   assert.equal(chat.key,to)
   assert.equal(chat.waiting,null)
   assert.deepEqual(chat,transition(state))
   assert.equal(chat.managed.key,to)
  }
 }
})
test('Switch during slow memory read cannot mix two phases',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'lim506-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const m=new Manager(new Engine({file:join(dir,'manager.json')}))
 m.active='llamacpp'
 m.stage='Stopping · llama.cpp'
 m.busy=true
 m.chatPressure=async()=>{await Promise.resolve();m.active='omlx';m.stage='Starting · oMLX';return 4}
 const view=await m.view(true,'test')
 assert.equal(view.stage,'Starting · oMLX')
 assert.equal(view.active,'omlx')
 assert.equal(view.phaseKey,'omlx')
 assert.equal(view.memoryPressure,undefined)
 m.chatPressure=async()=>2
 assert.equal((await m.view(true,'test')).memoryPressure,2)
})
test('Strata · a requested limit alone is never reported as a measured checkpoint',()=>{
 const r={strataState:{singleChat:true,slots:0}}
 assert.match(facts(r.strataState),/1 requested.*Off requested.*0 requested.*Reported by Strata.*Inactive chat cache Not reported.*No prompt checkpoint count/)
 observe(r,'strata serve: prompt 439 tokens = 406 reused + 33 read in 5845 ms, 9 generated, 1 checkpoints')
 assert.deepEqual(r.strataState.lastPrompt,{input:439,reused:406,read:33,count:1})
 assert.match(facts(r.strataState),/406 of 439 tokens reused · 33 processed · 1 checkpoint/)
 observe(r,'strata serve: prompt 12 tokens = 55 reused + 0 read, 8 checkpoints')
 assert.equal(r.strataState.lastPrompt.input,439)
 observe(r,'strata serve: prompt 12 tokens = 0 reused + 12 read, 0 checkpoints')
 assert.match(facts(r.strataState),/0 of 12 tokens reused · 12 processed · 0 checkpoints/)
})
test('Strata · engine can disable parking independently of Desktop defaults',()=>{
 const r={strataState:{singleChat:false}}
 observe(r,'conversation cache off: not enough free RAM\nshared --expert-cache is unused by the Metal window\n0 MiB of VRAM free with everything loaded')
 assert.match(facts(r.strataState),/Desktop default.*Reported by Strata.*Bypassed.*Inactive chat cache Off.*0 MiB/)
 assert.doesNotMatch(ui,/uncommunified|a missing data|Deactivation request/)
})
