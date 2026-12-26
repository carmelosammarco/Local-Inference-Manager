import test from 'node:test'
import assert from 'node:assert/strict'
import {manifest,summary} from '../drivers/exo.js'
import {check,definition} from '../drivers/llamacpp.js'
import {fields} from '../runtime.js'
test('EXO manifest excludes private node data and arbitrary source paths',()=>{
 const data={build:'exo test',wire:7,commit:'a'.repeat(40),lock:'f'.repeat(64)}
 assert.deepEqual(manifest({...data,namespace:'private',repo:'bad',source:'private',other:4}),{...data,format:'lim/exo-1'})
 assert.equal(manifest({...data,commit:'HEAD'}).commit,undefined)
 assert.equal(manifest({wire:1}),null)
})
test('EXO separates incompatible devices from members and unknown from zero',()=>{
 const s={nodes:[{state:'Alive'}]}
 assert.equal(summary(s).other,undefined)
 for(const other of [0,2]){
 const c=summary({...s,compatibility:{wire:7,build:'test',other}})
 assert.equal(c.count,1)
 assert.equal(c.other,other)
 }
})
test('llama.cpp validates optional controls against the actual build',async()=>{
 const r={cli:async()=>'--host --port --api-key-file'}
 assert.equal(fields(definition).kv,'f16')
 assert.throws(()=>fields(definition,{kv:'q8_0',flash:false}))
 await check(r,fields(definition))
 await assert.rejects(check(r,{spacing:10}),/checkpoint-min-step/)
 await assert.rejects(check(r,{kv:'q4_0'}),/KV compression/)
})
import {observe,chat,load} from '../drivers/ollama.js'
test('Ollama records explicit native announcements only during model load',()=>{
 const r={}
 const lines='warmup: flash attention is enabled\nllama_kv_cache: size = 128 MiB K (f16): 64 MiB, V (f16): 64 MiB'
 observe(r,lines)
 assert.deepEqual(r,{})
 r.observing='m'
 observe(r,lines)
 assert.deepEqual(r.attentionReport,{id:'m',flash:true})
 assert.deepEqual(r.precisionReport,{id:'m',kv:'f16'})
})
test('Ollama honors retention on preload and resolves multiple tool results',async()=>{
 let keep
 const r={profile:{keep:0},api:async(path,b)=>{
 if(path==='/api/generate')keep=b.keep_alive
 return {models:[{name:'m'}]}
 }}
 await load(r,'m')
 assert.equal(keep,-1)
 const b=chat(r,{model:'m',messages:[{role:'assistant',tool_calls:['a','b'].map(id=>({id,function:{name:id,arguments:'{}'}}))},{role:'tool',tool_call_id:'b',content:'1'},{role:'tool',tool_call_id:'a',content:'2'}]}).body
 assert.equal(b.keep_alive,-1)
 assert.deepEqual(b.messages.slice(1).map(m=>m.tool_name),['b','a'])
})
