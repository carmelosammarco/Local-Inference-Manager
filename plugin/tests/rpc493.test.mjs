import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync,mkdirSync,writeFileSync,existsSync,symlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {runInNewContext} from 'node:vm'
import {Cluster,defaults,validate} from '../drivers/rpc.js'
import {inspectLayers,estimate,linkMedian} from '../drivers/rpc-layout.js'
import {Manager} from '../manager.js'

function cluster(t){
 const dir=mkdtempSync(join(tmpdir(),'lim493-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 return new Cluster(dir)
}
test('estimate uses layer sizes, rounding, partial offload and remote-only outputs',()=>{
 const sizes=[120,80,400,200,75]
 assert.equal(estimate(sizes,[1,3],true),200)
 assert.equal(estimate(sizes,[1,2,7],true),200)
 assert.equal(estimate(sizes,[1,3],true,2),200)
 assert.equal(estimate(sizes,[1],false),875)
 assert.equal(estimate(sizes,undefined,true),undefined)
 assert.equal(linkMedian([.1,7,8]),7)
 assert.equal(linkMedian([10,1,1e9]),10)
})
test('GGUF parsing fails safely on unknown or truncated layouts',async t=>{
 const c=cluster(t),f=join(c.dir,'file.gguf')
 writeFileSync(f,'GGUF')
 assert.equal(await inspectLayers(f),undefined)
 assert.equal(await inspectLayers('part-00001-of-00002.gguf'),undefined)
 const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b}
 const u64=n=>Buffer.concat([u32(n),u32(0)])
 const str=s=>Buffer.concat([u64(s.length),Buffer.from(s)])
 const tensor=(s,o)=>Buffer.concat([str(s),u32(1),u64(8),u32(0),u64(o)])
 const head=Buffer.concat([Buffer.from('GGUF'),u32(3),u64(3),u64(1),str('demo.block_count'),u32(4),u32(2),tensor('blk.1.weight',96),tensor('blk.0.weight',0),tensor('output.weight',160)])
 writeFileSync(f,Buffer.concat([head,Buffer.alloc((32-head.length%32)%32+192)]))
 assert.deepEqual(await inspectLayers(f),[96,64,32])
})
test('cache is opt-in and cleanup is scoped, idle only and symlink safe',t=>{
 const c=cluster(t),path=join(c.dir,'tensor-cache/rpc')
 assert.equal(validate(defaults()).cache,false)
 assert.equal(validate({...defaults(),cache:true}).cache,true)
 assert.equal(c.view().cache.count,0)
 assert.ok(!existsSync(path))
 mkdirSync(path,{recursive:true})
 const file=join(path,'aabbccdd00112233'),other=join(path,'notes')
 writeFileSync(file,'weight');writeFileSync(other,'keep')
 c.lease={}
 assert.throws(()=>c.clearCache(),/Stop sharing/)
 c.lease=null
 c.clearCache()
 assert.ok(!existsSync(file)&&existsSync(other))
 symlinkSync(other,file)
 assert.throws(()=>c.clearCache(),/Unsafe/)
 assert.ok(existsSync(other))
})
test('warm cache suppresses misleading ETA and active worker counts follow live links',t=>{
 const c=cluster(t)
 c.links=[{peer:{name:'A',id:'a'},sent:10,cache:'enabled'}]
 c.estimate=100
 assert.equal(c.traffic().percent,10)
 assert.equal(c.traffic().rows[0].id,'a')
 c.links[0].cache='warm'
 assert.equal(c.traffic().percent,null)
 assert.equal(c.traffic().eta,null)
})
test('launch tickets return immediately, isolate chats and never replay starts',async()=>{
 let resolve,calls=0
 const m=Object.create(Manager.prototype)
 m.cfg={rpc:{enabled:true,role:'both'}}
 m.command=async()=>{calls++;return new Promise(r=>resolve=r)}
 const req={key:'llamacpp',action:'start',background:true,sessionId:'a'}
 const {launchTicket:ticket}=await m.panelCommand(req)
 const poll={action:'rpcJob',ticket,sessionId:'a'}
 assert.ok(ticket)
 await assert.rejects(m.panelCommand(req),/running/)
 await assert.rejects(m.panelCommand({...poll,sessionId:'b'}),/expired/)
 assert.equal((await m.panelCommand(poll)).launchTicket,ticket)
 resolve({ok:true});await new Promise(r=>setImmediate(r))
 assert.equal((await m.panelCommand(poll)).ok,true)
 assert.equal(calls,1)
})
test('cancel is restricted to the active load, never an old ticket or a chat command',async()=>{
 const m=Object.create(Manager.prototype)
 const loadControl={id:'current'}
 m.runs={llamacpp:{loadControl}}
 const cancel={action:'cancelRpcLoad',key:'llamacpp',ticket:'current'}
 await assert.rejects(m.command({...cancel,ticket:'old'}))
 await assert.rejects(m.command({...cancel,sessionId:'a'}))
 assert.ok(!loadControl.cancelled)
 await m.command(cancel)
 assert.ok(loadControl.cancelled)
})
test('UI handles transient polling failure and keeps chat progress read-only',async()=>{
 let ui,starts=0,polls=0
 const window={__ModuleLoader__:{load:({factory})=>{
   ui=factory(()=>({createElement:(tag,props,...kids)=>({tag,props,kids}),useState:v=>[v,()=>{}]}))
 }}}
 const src=readFileSync(new URL('../client.js',import.meta.url),'utf8')
 const fetch=async(_,options)=>{
   const q=JSON.parse(options.body)
   if(q.action==='start')starts++
   else if(++polls===1)throw new TypeError('Failed to fetch')
   return {ok:true,json:async()=>polls?{ready:true}:{launchTicket:'test'}}
 }
 runInNewContext(src.replace('apply(ctx) {','rpcTransfer,request,apply(ctx) {'),{window,fetch,TypeError,setTimeout:fn=>fn()})
 assert.ok((await ui.request({op:'lim',key:'llamacpp',action:'start'})).ready)
 assert.equal(starts,1);assert.equal(polls,2)
 const s=JSON.stringify(ui.rpcTransfer({rows:[{}],percent:42,rate:1024,sent:4096,cancelId:'active'}))
 assert.doesNotMatch(s,/cancel load/i)
 const info={key:'llamacpp',rows:[{}],cancelId:'test-ticket'}
 assert.match(JSON.stringify(ui.rpcTransfer(info,()=>{})),/test-ticket/)
 assert.doesNotMatch(JSON.stringify(ui.rpcTransfer(info)),/test-ticket/)
 assert.doesNotMatch(JSON.stringify(ui.rpcTransfer({...info,key:'strata'},()=>{})),/test-ticket/)
 for(const v of ['42%','progress','1 worker connected'])assert.ok(s.includes(v))
})
