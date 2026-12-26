import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Manager} from '../manager.js'
import {fields} from '../runtime.js'
import * as strata from '../drivers/strata.js'

const engines=['colibri','ollama','lmstudio','llamacpp','omlx','unsloth','exo','strata']
for(const key of engines)test(key+' · read-only launch, single invocation and isolated status',async()=>{
 const m=Object.create(Manager.prototype)
 const r={loadSample:{pressure:2}}
 const req={key,action:key==='exo'?'joinLocal':'switchLocal',sessionId:'chat',background:true}
 Object.assign(m,{cfg:{},runs:{[key]:r},engine:r,active:key,stage:'Loading',rpc:{traffic:()=>({rows:[{sent:20}]})}})
 if(key==='strata')r.loadControl={phase:'Preparing profile'}
 let done,calls=0
 m.command=async()=>{calls++; m.launch.started=performance.now();return new Promise(f=>{done=f})}
 const {launchTicket:ticket}=await m.panelCommand(req)
 const poll={key,action:'rpcJob',ticket,sessionId:'chat'}
 assert.ok(ticket)
 assert.equal((await m.panelCommand(poll)).launchTicket,ticket)
 await assert.rejects(m.panelCommand({...poll,sessionId:'other'}))
 const p=m.loadProgress()
 assert.equal(p.managed,true)
 assert.equal(p.pressure,2)
 assert.equal(p.key,key)
 assert.equal(p.cancelId,undefined)
 assert.equal(p.rows.length,key==='llamacpp'?1:0)
 assert.equal(p.phase,key==='strata'?'Strata · Preparing profile':'Loading')
 done({ready:true})
 await new Promise(f=>setImmediate(f))
 assert.equal((await m.panelCommand(poll)).ready,true)
 assert.equal(calls,1)
 assert(!m.loadProgress()?.managed)
})
test('Only RPC dashboard has a load cancellation control',()=>{
 const ui=readFileSync(new URL('../client.js',import.meta.url),'utf8')
 assert.doesNotMatch(ui,/Cancel (?:startup|wait)|cancelChatLoad/i)
 assert.equal(ui.match(/'Cancel load'/g)?.length,1)
 assert.match(ui,/key:'llamacpp',action:'cancelRpcLoad'/)
 assert.match(ui,/fail&&t.key==='llamacpp'&&t.cancelId/)
 assert.match(ui,/Waiting for a fresh status update/)
 assert.match(ui,/btn\('Stop'/)
 assert.match(ui,/Interrupt test/)
})
test('Single-chat override is opt-in and leaves the original intact',()=>{
 const args=['--max-context','8192','--prompt-cache','6']
 const cfg={args,args_written:[...args]}
 const copy=strata.privateProfile(cfg,fields(strata.definition,{singleChat:true}))
 assert.equal(copy.args.filter(x=>x==='--prompt-cache').length,1)
 assert.deepEqual(copy.args.slice(-4),['--prompt-cache','1','--conversation-cache-mib','0'])
 assert.deepEqual(copy.args_written,copy.args)
 assert.deepEqual(strata.privateProfile(cfg,{}).args,args)
 assert.equal(args.at(-1),'6')
 assert.throws(()=>strata.privateProfile({args:['--prompt-cache','--bad']},{singleChat:true}))
 assert.throws(()=>fields(strata.definition,{singleChat:'true'}))
})
test('Unverified components cannot receive extra arguments',async()=>{
 await assert.rejects(strata.verifySingle({exe:'/missing'},{file:'no-file'},{args:[]},{singleChat:true}),/unavailable/)
})
test('Strata · distinguish kernel rows, shared slots and memory evidence',()=>{
 const r={strataState:{prefill:'128',slots:64}}
 strata.observe(r,'strata metal: fragment-order Q8_0 GPU-repacked\nexperts via mmap\nshared --expert-cache is unused by the Metal window\n454 MiB of VRAM free with everything loaded\nprompt kernels for chunks of 397 rows ready\nconversation cache off')
 assert.deepEqual(r.strataState,{prefill:'128',slots:64,metal:true,mapped:true,unusedSlots:true,freeMiB:454,kernelRows:397,kernels:true,parking:false})
 const other={strataState:{}}
 strata.observe(other,'Requested Metal. 4 GB disk free.')
 assert.deepEqual(other.strataState,{})
})
test('RPC control exists only for a current distributed attempt',async()=>{
 const m=Object.create(Manager.prototype)
 const r={loadControl:{id:'ticket'},rpcTopology:{},cfg:{}}
 Object.assign(m,{cfg:{llamacpp:r.cfg},runs:{llamacpp:r},active:'llamacpp',launch:{key:'llamacpp',started:1},rpc:{traffic:()=>({rows:[{sent:20}]})}})
 assert.equal(m.loadProgress().cancelId,'ticket')
 await m.command({key:'llamacpp',action:'cancelRpcLoad',ticket:'ticket'})
 assert.equal(m.loadProgress().cancelling,true)
 r.loadControl={id:'next'}
 await assert.rejects(m.command({key:'llamacpp',action:'cancelRpcLoad',ticket:'ticket'}))
 assert(!r.loadControl.cancelled)
 delete r.rpcTopology
 assert.equal(m.loadProgress().cancelId,undefined)
})
