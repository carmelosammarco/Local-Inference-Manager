import {test} from 'node:test'
import assert from 'node:assert/strict'
import {estimate,inspectMac,parseMemory} from '../health.js'
test('Mac values remain unknown when unavailable, pressure and swap are independent',()=>{
 assert.deepEqual(parseMemory('1\ntotal = 1024.00M  used = 165.50M  free = 858.50M  (encrypted)'),{pressure:1,swap:165.5/1024})
 assert.equal(parseMemory('').swap,undefined)
 assert.equal(parseMemory('9').pressure,undefined)
})
test('Disk cache size is never reported as RAM',()=>{
 const model={bytes:8*2**30}
 assert.equal(estimate('omlx',model,{ssd:64,hot:2}).extra,2)
 assert.equal(estimate('llamacpp',model,{storage:'persist'}).extra,.5)
 assert.equal(estimate('exo',model).weights,undefined)
})
test('Only inactive ports checked, stale samples excluded',async()=>{
 const m={engine:{port:8000},runs:{ollama:{port:11434,d:{gateway:8012}}},active:'colibri',portInUse:async p=>{assert.notEqual(p,8000);return p===8012},macCheck:{at:Date.now()-400000,swap:0}}
 const x=await inspectMac(m,async()=>({swap:1}))
 assert.equal(x.delta,undefined)
 assert.deepEqual(x.listeners,[{key:'ollama',port:8012}])
})
