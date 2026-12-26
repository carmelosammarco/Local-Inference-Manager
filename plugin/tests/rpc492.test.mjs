import test from 'node:test'
import assert from 'node:assert/strict'
import {linuxAvailable,normalize,offered,watchLoad,planWeights,meter} from '../drivers/rpc-metrics.js'
import {Cluster,defaults} from '../drivers/rpc.js'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const GiB=2**30
const entry=(speed=4,free=11,cores=8,id='CPU')=>({device:{id,free:free*1024},link:{stats:{available:free*GiB,total:16*GiB,cores},speed,peer:{name:'example'}}})
const plan=(e,size=5.3)=>planWeights([e],true,size*GiB,24*GiB)
test('Linux reads available, not total, and rejects missing values',()=>{
 assert.equal(linuxAvailable('MemTotal: 9012 kB\nMemFree: 1 kB\nMemAvailable:  440 kB'),450560)
 assert.equal(linuxAvailable('MemTotal: 777 kB'),null)
 assert.equal(normalize({total:120,available:121,cpu:999}).available,null)
 assert.equal(offered([{id:'CPU',free:999}],null)[0].free,null)
 assert.equal(offered([{id:'CPU',free:999}],{available:GiB})[0].free,1024)
})
test('Automatic selects light CPU share and accounts for memory, link and hardware',()=>{
 const slow=plan(entry())
 assert.deepEqual(slow,[476,9524])
 assert.ok(plan(entry(50))[0]>slow[0])
 assert.ok(plan(entry(4,11,4))[0]<slow[0])
 assert.ok(plan(entry(4,11,8,'CUDA0'))[0]>slow[0])
 assert.ok(plan(entry(),20.5)[0]>slow[0])
 assert.throws(()=>plan(entry(4,2)),/Insufficient/)
 assert.throws(()=>plan(entry(),35),/exceeds/)
 assert.throws(()=>plan(entry(4,0)),/Insufficient/)
})
test('Multiple devices share the same host budget once',()=>{
 const a=entry(),b={link:a.link,device:{id:'CPU2'}}
 assert.throws(()=>planWeights([a,b],false,10*GiB),/exceeds/)
 assert.deepEqual(planWeights([a,b],false,4*GiB),[5000,5000])
})
test('Slow transfer can continue beyond three minutes; stalls and hard limit stop it',()=>{
 const check=watchLoad(0)
 for(let i=1;i<=1800;i++)assert.equal(check(i*1000,i*1048576),'')
 assert.match(check(1980000,1800*1048576+50),/stalled/)
 assert.match(check(7200000,4000*1048576),/two hours/)
 assert.match(watchLoad(0)(180001,0),/stalled/)
})
test('Control traffic is excluded, idle rates return to zero and stale stats expire',()=>{
 const l={...entry().link,updated:0}
 meter(l,0);l.sent=4096;l.received=1024
 assert.equal(meter(l,1000).up,4096)
 assert.equal(meter(l,1000).down,1024)
 assert.equal(meter(l,2000).up,0)
 assert.equal(meter(l,17000).stats,null)
})
test('An outdated paired Worker cannot receive model data',async()=>{
 const c=new Cluster(join(tmpdir(),'lim492-test-no-config'))
 c.refresh=async()=>{c.peers=[{state:'Update Worker'}]}
 await assert.rejects(c.connect({...defaults(),enabled:true},'12.0.0',()=>{}),/Update LIM Worker/)
 assert.ok(!c.links)
})
import {macAvailable} from '../drivers/rpc-metrics.js'
import {transferSize} from '../drivers/llamacpp.js'
import {mkdtemp,writeFile,rm} from 'node:fs/promises'
test('Apple worker estimates reclaimable pages without double counting speculative pages',()=>{
 assert.equal(macAvailable('page size of 16384 bytes\nPages free: 20.\nPages inactive: 40.\nPages speculative: 9.'),60*16384)
 assert.equal(macAvailable('unknown'),null)
})
test('Include GGUF shards for capacity planning',async t=>{
 const root=await mkdtemp(join(tmpdir(),'lim-shards-'))
 t.after(()=>rm(root,{recursive:true,force:true}))
 const file=join(root,'part-00001-of-00002.gguf')
 await writeFile(file,'abc')
 await assert.rejects(transferSize({file}))
 await writeFile(file.replace('00001','00002'),'12345')
 assert.equal(await transferSize({file}),8)
})
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
test('RPC panel renders host, process and progress without inventing stale metrics',()=>{
 let ui
 const window={__ModuleLoader__:{load:({factory})=>{
   ui=factory(()=>({createElement:(tag,props,...kids)=>({tag,props,kids}),useState:v=>[v,()=>{}]}))
 }}}
 const src=readFileSync(new URL('../client.js',import.meta.url),'utf8')
 runInNewContext(src.replace('apply(ctx) {','RpcPanel,progressText,apply(ctx) {'),{window})
 const row={name:'Test',sent:GiB,received:4096,down:0,up:0,speed:5,stats:{linux:true,cpu:4,usage:2,total:16*GiB,available:10*GiB,rss:GiB}}
 const traffic={rows:[row],weights:[476,9524],rate:GiB/128,sent:GiB,eta:120}
 const rpc={traffic,build:'12.0.0',settings:{...defaults(),enabled:true},peers:[{id:'one',name:'Test',devices:[{id:'CPU',name:'CPU',total:16384,free:10240}]}]}
 const panel=()=>JSON.stringify(ui.RpcPanel({r:{rpc,live:true}}))
 assert.match(panel(),/RPC process/)
 assert.match(panel(),/RSS/)
 assert.match(ui.progressText({stage:'Loading',rpcProgress:traffic}),/2 min/)
 row.stats=null
 assert.doesNotMatch(panel(),/RPC process|NaN|undefined/)
 assert.match(panel(),/Waiting for resource/)
})
