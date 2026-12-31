import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,writeFile,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {fields} from '../runtime.js'
import {definition,catalog} from '../drivers/llamacpp.js'
import {inspectExperts} from '../drivers/gguf-experts.js'
import {planExperts,capabilities,budget,observeExperts} from '../drivers/llama-experts.js'
import {calibrate,candidates} from '../drivers/llama-calibration.js'

const GiB=2**30,ram=24*GiB,model={id:'demo',bytes:32*GiB,moe:{experts:64,layers:42}}
const caps=capabilities('--cpu-moe --moe-cache-mib --load-mode --moe-cache-fit --fit --no-repack --no-warmup -lv --n-cpu-moe --moe-cache-cpu-share')
const plan=(p,m=model,c=caps,rpc=false)=>planExperts(fields(definition,p),m,c,rpc,ram)
test('GGUF skips large numeric arrays, strings and later shards and counts all bytes',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'lim-meta-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const u=n=>Buffer.from([n&255,n>>8&255,n>>16&255,n>>>24])
  const z=n=>Buffer.concat([u(n),u(0)])
  const str=s=>Buffer.concat([z(s.length),Buffer.from(s)])
  const data=Buffer.concat([Buffer.from('GGUF'),u(3),z(1),z(8),
    str('general.architecture'),u(8),str('other'),
    str('tokens'),u(9),u(8),z(2),str('a'.repeat(100000)),str('example'),
    str('scores'),u(9),u(6),z(18000),Buffer.alloc(72000),
    str('other.expert_count'),u(4),u(64),str('other.expert_used_count'),u(4),u(8),
    str('other.block_count'),u(4),u(42),str('other.context_length'),u(4),u(16384),str('general.file_type'),u(4),u(7)])
  const file=join(dir,'a-00001-of-00002.gguf')
  await writeFile(file,data)
  const r={cfg:{root:dir}}
  assert.deepEqual(await catalog(r),[])
  await writeFile(join(dir,'a-00002-of-00002.gguf'),data)
  const list=await catalog(r)
  assert.equal(list.length,1)
  assert.equal(list[0].bytes,data.length*2)
  assert.equal(list[0].cap,16384)
  assert.deepEqual(list[0].moe,{arch:'other',type:7,experts:64,used:8,layers:42,context:16384})
  await writeFile(file,data.subarray(0,200))
  assert.equal((await inspectExperts(file)).experts,undefined)
})
test('new MoE strategy stays isolated from RPC, dense models and CPU-only profiles',()=>{
  assert.deepEqual(plan({moeMode:'custom'},model,caps,true).args,[])
  assert.deepEqual(plan({},{}).args,[])
  assert.deepEqual(plan({gpu:0}).args,[])
  assert.deepEqual(plan({moeMode:'standard'}).args,[])
  assert.equal(fields(definition,{}).kv,'f16')
})
test('Automatic leaves headroom as file size and pressure change',()=>{
  assert.equal(plan({}).target,6144)
  assert.equal(plan({},{...model,bytes:21*GiB}).target,4096)
  assert.equal(planExperts({ctx:8192},model,caps,false,ram,2).target,4096)
  assert.ok(budget(ram,65536)<budget(ram,8192))
})
test('native planner only for smaller local models',()=>{
  assert.ok(plan({},{...model,bytes:12*GiB}).args.includes('--moe-cache-fit'))
  assert.ok(!plan({}).args.includes('--moe-cache-fit'))
  assert.ok(plan({}).args.includes('--cpu-moe'))
  assert.ok(budget(ram,16384)<budget(ram,8192))
  assert.ok(budget(128*GiB,8192)<=8192)
})
test('absent features degrade automatically and fail closed for explicit overrides',()=>{
  assert.deepEqual(plan({},model,{}).args,[])
  assert.throws(()=>plan({moeMode:'custom'},model,{}),/support/)
  assert.equal(capabilities('--moe-cache-fit-extra').fit,false)
})
test('manual cache and loading flags stay scoped to the child',()=>{
  const p=plan({moeMode:'custom',moePlacement:'partial',moeLayers:7,moeMiB:4096,moeShare:12,moeIO:'on',moeWarm:'off',gpu:11,batch:64,ubatch:32})
  assert.deepEqual(p.env,{LLAMA_MOE_CACHE_DIRECT_IO:'1',LLAMA_MOE_CACHE_WARMUP:'0'})
  assert.match(p.args.join(' '),/--n-cpu-moe 7 .*--moe-cache-mib 4096 --moe-cache-cpu-share 0.12/)
  for(const a of ['-ngl','-b','-ub'])assert.ok(!p.args.includes(a))
  assert.equal(plan({moeMode:'custom',moeMiB:0}).target,0)
})
for(const data of [{moePlacement:'partial'},{moePlacement:'partial',moeLayers:43},{moeMiB:24576},{moeIO:'on',moeLoading:'none'},{moeMiB:0,moeWarm:'on'},{moeShare:200},{moeShare:-1},{moeIO:';echo bad'}]){
  test('invalid custom profile '+JSON.stringify(data),()=>assert.throws(()=>plan({moeMode:'custom',...data})))
}
test('expert counters survive chunk boundaries, no raw prompts stored in results',()=>{
  const r={expertRun:{}}
  for(const s of ['0.11 I impl: MTL0 MoE ca','che size = 4095.94 MiB\n','moe_cache_reader: reading the uploaded experts with direct I/O, 8 threads\n',
    'warmup: populated 12/24 MoE cache slots\nllama_moe_cache: ubatch <= 8: hit rate = 55.02%\n',
    'llama_moe_cache: direct I/O: 120.00 MiB read\nprivate prompt'])observeExperts(r,s)
  assert.deepEqual(r.expertRun,{actual:4095.94,threads:8,io:'Enabled',slots:'12/24',hits:55.02,read:120})
  assert.equal(r.expertTail,'')
})
function fixture(){
  const profile=fields(definition,{ctx:8192,kv:'q8_0',batch:256})
  const r={models:[model],moeCaps:caps,profile,ready:true,id:'demo',cfg:{profiles:{demo:profile}}}
  const manager={active:'llamacpp',cfg:{},async release(){r.ready=false},async activate(){r.ready=true;r.profile=r.moeTrial||profile}}
  return {r,manager}
}
const memory=async()=>({pressure:1,swap:.1})
test('calibration restores saved state, ranks normalized turns and does not change KV',async()=>{
  const {manager,r}=fixture()
  const original=r.profile
  await calibrate(manager,r,'demo',async run=>{
    assert.equal(run.profile.kv,'q8_0')
    assert.equal(run.profile.batch,256)
    return [{tokens:40,ms:run.profile.moeMiB===2048?80:150,first:12}]
  },memory,ram)
  assert.equal(r.calibration.best.choice.moeMiB,2048)
  assert.equal(r.profile,original)
  assert.equal(r.moeTrial,undefined)
  const choices=candidates(original,model,caps,ram)
  assert.equal(new Set(choices.map(c=>plan(c.profile).target)).size,choices.length)
})
test('interruption restores the previous model without recommending partial results',async()=>{
  const {manager,r}=fixture()
  await assert.rejects(calibrate(manager,r,'demo',async()=>{manager.cancel.abort();return []},memory,ram))
  assert.equal(r.ready,true)
  assert.equal(r.calibration,undefined)
  assert.equal(manager.cancel,null)
})
test('pressure stops calibration without restarting the service',async()=>{
  const {manager,r}=fixture()
  await assert.rejects(calibrate(manager,r,'demo',null,async()=>({pressure:4}),ram),/Free memory/)
  assert.equal(r.ready,true)
  assert.equal(r.moeTrial,undefined)
})
test('RPC blocks local calibration before any release',async()=>{
  const {manager,r}=fixture()
  manager.cfg.rpc={enabled:true}
  await assert.rejects(calibrate(manager,r,'demo'),/RPC/)
  assert.equal(r.ready,true)
})
test('model UI allows staging a recommendation without saving it',()=>{
  let ui,change,sent=false
  const react={createElement:(tag,props,...kids)=>({tag,props,kids})}
  const window={__ModuleLoader__:{load:({factory})=>factory(()=>react)}}
  const source=readFileSync(new URL('../client.js',import.meta.url),'utf8').replace('    const stat4 =','    window.expose(expertPanel,action);const stat4 =')
  window.expose=(view,act)=>ui=(r,p,perf=false,trial)=>view(r,model,p,false,next=>change=next,()=>{sent=true},act,perf,trial)
  runInNewContext(source,{window})
  const r={fields:definition.fields,moeCaps:caps,id:'demo',expertRun:{id:'demo',strategy:'Bounded cache'},calibration:{id:'demo',rows:[],context:8192,best:{name:'Smaller',choice:{moeMode:'custom',moeMiB:2048}}}}
  const p={moeMode:'custom',moePlacement:'partial',moeLayers:7,kv:'q8_0'}
  const progress=JSON.stringify(ui(r,p,false,{id:'demo',name:'Custom · 2048 MiB',actual:2047.8}))
  assert.match(progress,/2,048 MiB reported/)
  assert.doesNotMatch(progress,/Running · Bounded cache/)
  const partial=JSON.stringify(ui({...r,calibration:{...r.calibration,best:null,complete:false,skipped:[{name:'8192',reason:'Stopped to protect memory.'}]}},p))
  assert.match(partial,/Partial comparison/)
  assert.match(partial,/Stopped to protect memory/)
  assert.doesNotMatch(partial,/Use recommendation/)
  const tree=ui(r,p)
  const nodes=[]
  function visit(v){if(v?.tag){nodes.push(v);v.kids.flat(Infinity).forEach(visit)}}
  visit(tree)
  const use=nodes.find(x=>x.kids[0]==='Use recommendation · Smaller')
  assert.equal(use.props.disabled,false)
  use.props.onClick()
  assert.equal(sent,false)
  assert.equal(change.moeMiB,2048)
  assert.equal(change.moeLayers,undefined)
  assert.equal(change.kv,p.kv)
  assert.match(JSON.stringify(ui(r,p,true)),/Reported/)
  assert.doesNotMatch(JSON.stringify(ui({...r,rpc:{settings:{enabled:true}}},p)),/Optimize for this Mac/)
})
test('swap guard ends a trial and leaves the saved profile unchanged',async()=>{
  const {manager,r}=fixture()
  const original=r.profile
  let count=0
  await assert.rejects(calibrate(manager,r,'demo',null,async()=>({pressure:1,swap:++count>=3?2:0}),ram),/protect memory/)
  assert.equal(r.ready,false)
  assert.equal(r.moeTrial,undefined)
  assert.equal(r.cfg.profiles.demo,original)
})
test('high swap or missing samples cannot win a recommendation',async()=>{
  const {manager,r}=fixture()
  let count=0
  await calibrate(manager,r,'demo',async()=>[{ms:100,first:12,tokens:40}],async()=>({pressure:1,swap:(count++%3===0)?.4:0}),ram)
  assert.equal(r.calibration.best,null)
})
test('oversized GGUF skips 8 GiB on 24 GiB and keeps the safe measurements',async()=>{
 const {manager,r}=fixture()
 const tried=[]
 await calibrate(manager,r,'demo',async()=>{
   tried.push(manager.expertTrial.name)
   return [{tokens:40,ms:150,first:12}]
 },memory,ram)
 assert.equal(manager.expertTrial,undefined)
 assert.equal(tried.length,3)
 assert.match(r.calibration.skipped[0].name,/8192/)
 assert.ok(r.calibration.complete)
})
test('a later swap spike preserves earlier rows without recommending an incomplete run',async()=>{
 const {manager,r}=fixture()
 let i=0
 await assert.rejects(calibrate(manager,r,'demo',async()=>[{tokens:40,ms:150,first:12}],
  async()=>({pressure:1,swap:++i===6?2:0}),ram),/protect memory/)
 assert.equal(r.calibration.rows.length,1)
 assert.equal(r.calibration.best,null)
 assert.equal(r.calibration.complete,false)
 assert.equal(r.ready,false)
 assert.equal(manager.expertTrial,undefined)
 assert.match(r.calibration.skipped[0].reason,/protect memory/)
})
test('summary budget accounts for Harness margin across context sizes',async()=>{
 const {threshold,localPolicies}=await import('../context.js')
 const service={config:{maxTokens:1024,thresholdRatio:.875,headroomTokens:0,modelPolicies:[]}}
 const registry={presetForSession:()=> 'colibri-mode',serviceFor:()=>service}
 const rules=localPolicies()
 for(const capacity of [512,1024,2048,4096,8192,12288,16384,131072]){
   rules.update(registry,{},[{id:'test',capacity,declared:capacity,reserve:0}])
   const p=service.config.modelPolicies[0]
   assert.equal(Math.floor(capacity*p.thresholdRatio),threshold(capacity))
   assert.ok(Math.floor((capacity-threshold(capacity))*.75)>=p.minSummaryTokens)
   assert.ok(p.maxTokens>=p.minSummaryTokens)
 }
 assert.equal(threshold(8192),6826)
 assert.equal(threshold(32768),28672)
 rules.release()
})
test('a progress poll never attributes the previous allocation to the next load',async()=>{
 const {Manager}=await import('../manager.js')
 const state={loadProgress:()=>undefined,runs:{llamacpp:{ready:true,moeTrial:{},expertRun:{id:'demo',actual:6141}}},expertTrial:{id:'demo',name:'Custom · 2048 MiB'}}
 const poll=()=>Manager.prototype.progressSnapshot.call(state).expertTrial
 assert.equal(poll().actual,undefined)
 state.expertTrial.measuring=true
 state.runs.llamacpp.expertRun.actual=2047
 assert.equal(poll().actual,2047)
 delete state.expertTrial
 assert.equal(poll(),undefined)
})
test('one memory snapshot drives Auto, trial selection and validation across Macs',()=>{
  const weights={...model,bytes:28*GiB}
  for(const [gb,target] of [[4,1024],[7,1536],[8,2048],[12,3072],[16,4096],[24,6144],[32,5120],[48,undefined],[64,undefined],[128,undefined]]){
    const plans=candidates({ctx:8192},weights,caps,gb*GiB)
    assert.equal(plans[0].target,target,gb+' GiB')
    if(target==null)assert.match(plans[0].name,/Native planner/)
    const eligible=plans.filter(x=>gb>28||x.target<=gb*256)
    assert.ok(eligible.length>=2)
    const launches=plans.map(x=>planExperts(x.profile,weights,caps,false,gb*GiB).args.join(' '))
    assert.equal(new Set(launches).size,plans.length)
    for(const x of plans)if(x.target!=null)assert.ok(x.target<=budget(gb*GiB,8192))
  }
})
test('Complete uses three independent rounds and keeps the original profile',async()=>{
 const {manager,r}=fixture(),saved=r.profile
 let n=0
 await calibrate(manager,r,'demo',async()=>[{ms:[101,950,99][n++%3],tokens:40,first:12}],memory,ram,'complete')
 assert.ok(r.calibration.rows.length>=2)
 for(const x of r.calibration.rows)assert.deepEqual([x.samples,x.ms,x.spread],[3,101,851])
 assert.equal(r.profile,saved)
})
test('Complete checks pressure between rounds and never resumes an unsafe load',async()=>{
 const {manager,r}=fixture()
 let n=0
 await assert.rejects(calibrate(manager,r,'demo',async()=>{n++;return [{ms:100,tokens:40,first:10}]},
 async()=>({pressure:n?2:1,swap:.1}),ram,'complete'),/protect memory/)
 assert.equal(n,1)
 assert.equal(r.ready,false)
 assert.equal(r.calibration,undefined)
})

test('Quick memory exclusions protect Complete with the same profile until expiry',async()=>{
  const {manager,r}=fixture()
  const probe=async()=>[{tokens:40,ms:100,first:12}]
  let reads=0
  await calibrate(manager,r,'demo',probe,async()=>({pressure:1,swap:++reads>=10?.4:0}),ram)
  assert.equal(r.expertPressure.size,6144)
  await calibrate(manager,r,'demo',probe,memory,ram,'complete')
  assert.ok(r.calibration.skipped.some(x=>x.reason.includes('Recent memory')))
  assert.equal(r.calibration.rows.length,2)
  r.expertPressure.until=0
  await calibrate(manager,r,'demo',probe,memory,ram)
  assert.equal(r.calibration.rows.length,3)
})
