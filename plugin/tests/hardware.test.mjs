// Run each simulated host in a fresh Node process. Never change OS bindings in
// the plugin, in the test runner or in other tests sharing its module cache.
import { test } from 'node:test'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const probe = `
import os from 'node:os'
import { syncBuiltinESMExports } from 'node:module'
import assert from 'node:assert/strict'
const [gb, limit, presets] = JSON.parse(process.argv[1])
os.totalmem = () => gb * 2 ** 30
syncBuiltinESMExports()
delete process.env.COLI_METAL
delete process.env.QWEN_EXPERT_CACHE_BYTES
const { expertMax, budget, compareExperts } = await import('./experts.js')
const { candidates } = await import('./tune.js')
const { candidates: llama } = await import('./drivers/llama-calibration.js')
const { capabilities } = await import('./drivers/llama-experts.js')
assert.equal(expertMax, limit)
assert.throws(() => budget({metalCache:1,metalMiB:limit+1}))
const model = {arch:'qwen36',canSelectMetal:true,id:'demo',path:'/demo'}
const options = candidates(model, {compute:2}, true, false)
assert.deepEqual(options.filter(x=>x.p.compute===2).map(x=>budget(x.p)), presets)
const cfg = {selected:model.path,profiles:{[model.path]:{compute:2}}}
const engine = {cfg,running:cfg,models:[model],child:{},id:model.id,
  backend:'Metal · active graph',expertAllocation:{},stop:async()=>{},start:async()=>{}}
const row = {hash:'ok',ms:20,input:10}
await compareExperts(engine,{confirm:true,modelId:model.id},new AbortController().signal,
  async (e,s,r,mib)=>({mib,short:row,long:row,pressure:1}))
assert.deepEqual(engine.expertReport.options,presets.length===1?[0,1024]:presets)
const caps = capabilities('--cpu-moe --moe-cache-mib --load-mode --moe-cache-fit --fit --no-repack --no-warmup')
const gguf = {bytes:32*2**30,moe:{experts:64}}
const simulated = llama({ctx:8192},gguf,caps,24*2**30)
assert.deepEqual(simulated.map(x=>x.target), [6144,2048,4096,8192])
const actual = llama({ctx:8192},gguf,caps)
assert.deepEqual(actual,llama({ctx:8192},gguf,caps,gb*2**30))
`
for (const spec of [
  [7,1792,[0]], [8,2048,[0,2048]], [12,3072,[0,2048,3072]],
  [16,4096,[0,2048,3072,4096]], [24,6144,[0,2048,3072,4096]],
  [64,16384,[0,2048,3072,4096]], [128,16384,[0,2048,3072,4096]],
]) {
  test('Colibri and llama.cpp memory planning on a simulated '+spec[0]+' GiB host',()=>{
    execFileSync(process.execPath,['--input-type=module','-e',probe,JSON.stringify(spec)],{
      cwd:fileURLToPath(new URL('../',import.meta.url)),timeout:15000
    })
  })
}
