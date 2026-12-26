import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { load as studio } from '../drivers/unsloth.js'
import { load as lm } from '../drivers/lmstudio.js'

test('4.1.1 global selection RPC is never invoked by the LIM chat', () => {
  const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  assert.doesNotMatch(client, /directory\s*\.\s*select\s*\(/)
})
test('Studio checks exact native snapshot, repository, quant and arbitrary file names', async () => {
  const file = '/cache/hub/models--lab--future/snapshots/123abcdef/odd-Q5.gguf'
  const fake = (model, active_model, gguf_variant = 'Q5') => ({
    models:[{id:'sample',file}],profile:{ctx:4096},
    api:async path=>path.endsWith('/load') ? {model,gguf_variant:'Q5'} : {active_model,gguf_variant}
  })
  await studio(fake(file,'lab/future'),'sample')
  await studio(fake(file,'odd-Q5'),'sample')
  await assert.rejects(studio(fake('/wrong.gguf','lab/future'),'sample'), /file/)
  await assert.rejects(studio(fake(file,'wrong'),'sample'), /different/)
  await assert.rejects(studio(fake(file,'lab/future','Q4'),'sample'), /quantization/)
})
test('LM Studio rejects a different running instance',async()=>{
  let loaded=false
  const r={profile:{ctx:4096},api:async path=>{
    if(path.endsWith('/load')){loaded=true;return {instance_id:'wanted'}}
    return {models:[{type:'llm',key:'model',loaded_instances:loaded?[{id:'other'}]:[]}]}
  }}
  await assert.rejects(lm(r,'model'),/does not confirm/)
})

import { Runtime } from '../runtime.js'
test('stale saved model refreshes the service catalogue and keeps a safe idle service', async () => {
  const r = new Runtime('lmstudio',{catalog:[{id:'gone'}],profiles:{}})
  r.driver = {
    start: async () => {r.daemon=1234},
    catalog: async () => [{id:'new'}],
    load: async () => assert.fail('no replacement without confirmation')
  }
  await assert.rejects(r.activate('gone',true), {code:'LIM_REMOVED'})
  assert.equal(r.ready,true)
  assert.equal(r.id,'')
  assert.deepEqual(r.models,[{id:'new'}])
})
test('real activation phases are finite and deferred service has no synthetic load time', async () => {
  for(const defer of [false,true]){
    const r=new Runtime('unsloth',{catalog:[{id:'new'}],profiles:{}})
    r.driver={start:async()=>{},load:async()=>{}}
    await r.activate('new',true,()=>{},defer)
    assert.ok(r.phases.service>=0)
    assert.equal(Number.isFinite(r.phases.load),!defer)
  }
})
