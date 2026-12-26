import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,writeFile,rename,readFile,rm,symlink} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {Socket} from 'node:net'
import {join} from 'node:path'
import {verifyRemoval,leave} from '../drivers/exo.js'
import {Runtime} from '../runtime.js'
import {Manager} from '../manager.js'

const id='owned-1', marker='2026-01-01T10:00:00Z'
const stopped={format:1,deployments:[],removed:{[id]:marker}}
const stale={format:1,deployments:[{deploymentId:id}],removed:{other:marker}}
async function setup(t){
 const dir=await mkdtemp(join(tmpdir(),'lim605-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 const file=join(dir,'deployments.json')
 const store=async data=>{
   await writeFile(file+'.tmp',JSON.stringify(data))
   await rename(file+'.tmp',file)
 }
 const s={primary:true,stable:true,active:0,me:'a',leader:'a',sources:[],nodes:[{id:'a',state:'Alive'}],
   instances:[{id:'live',deployment:id,model:'org/test',ready:true,nodes:['a']}],deployments:[{id,model:'org/test'}]}
 const r=new Runtime('exo',{role:'main',namespace:'private-test',profiles:{}})
 Object.assign(r,{privateDir:dir,owned:id,child:{pid:2147483647},ready:true,api:async()=>structuredClone(s)})
 return {dir,file,store,r,s}
}
// The process is a fixture. Never probe a user's real EXO port.
function simulateClosedPort(t,r){
 const original=Socket.prototype.connect
 t.mock.method(Socket.prototype,'connect',function(...args){
   const endpoint=Array.isArray(args[0])?args[0][0]:{port:args[0],host:args[1]}
   if(endpoint.port!==r.port||endpoint.host!=='127.0.0.1')return original.apply(this,args)
   queueMicrotask(()=>this.emit('error',Object.assign(Error('closed'),{code:'ECONNREFUSED'})))
   return this
 })
}
function release(t,s,after){
 return t.mock.method(globalThis,'fetch',async(url,options)=>{
   assert.equal(options.method,'DELETE')
   assert.equal(new URL(url).pathname,'/instance/'+id)
   s.deployments=[];s.instances=[]
   await after?.()
   return {ok:true}
 })
}
test('EXO stop · confirmed record completes on first read and preserves unrelated launches',async t=>{
 const {dir,file,store,r,s}=await setup(t)
 await store({...stopped,deployments:[{deploymentId:'other'}]})
 const before=await readFile(file)
 release(t,s)
 const stages=[]
 assert.equal(await leave(r,x=>stages.push(x)),undefined)
 assert.deepEqual(stages,[])
 assert.deepEqual(await readFile(file),before)
 assert.equal(await verifyRemoval(dir,id),'confirmed')
})
test('EXO stop · wait for atomic replacement before notifying the process',async t=>{
 const {r,store,s}=await setup(t)
 await store(stale)
 release(t,s)
 let saved=false,write
 const steps=[]
 r.child.kill=signal=>{assert.ok(saved);steps.push(signal);r.child=null}
 simulateClosedPort(t,r)
 r.done=Promise.resolve()
 await r.stop(phase=>{
   steps.push(phase)
   if(phase==='Checking saved state')write=store(stopped).then(()=>{saved=true})
 })
 await write
 assert.deepEqual(steps,['Checking saved state','SIGINT','Stopping'])
 assert.equal(r.stopWarning,undefined)
 assert.equal(r.pendingRemoval,undefined)
})
test('EXO stop · stale record times out even with a conflicting marker',async t=>{
 const {r,store,s}=await setup(t)
 await store({...stale,removed:stopped.removed})
 release(t,s)
 const start=performance.now()
 assert.match(await leave(r),/still listed/)
 const elapsed=performance.now()-start
 assert.ok(elapsed>=2900&&elapsed<4300,elapsed)
})
test('EXO stop · missing file, old ID and malformed JSON do not confirm a deferred release',async t=>{
 const {r,file,store,s}=await setup(t)
 r.owned=null;r.pendingRemoval=id;s.instances=[];s.deployments=[]
 let change,finished=false
 const phases=[]
 const warning=await leave(r,phase=>{
   phases.push(phase)
   change=(async()=>{
    await writeFile(file,'{')
    await new Promise(resolve=>setTimeout(resolve,150))
    await store({format:1,deployments:[],removed:{other:marker}})
    await new Promise(resolve=>setTimeout(resolve,150))
    await store(stopped)
    finished=true
   })()
 })
 assert.ok(finished)
 await change
 assert.equal(warning,undefined)
 assert.deepEqual(phases,['Checking saved state'])
})
test('EXO stop · unknown format is left intact',async t=>{
 const {dir,store,file}=await setup(t)
 await store({...stopped,format:2})
 assert.equal(await verifyRemoval(dir,id),'unknown format')
 assert.equal(JSON.parse(await readFile(file)).format,2)
})
test('EXO stop · never remove restored or external launches',async t=>{
 const {r,s,file}=await setup(t)
 const fetch=t.mock.method(globalThis,'fetch',()=>{throw Error('unexpected DELETE')})
 r.owned=null;r.resumed={id}
 await symlink('missing',file)
 assert.equal(await leave(r),undefined)
 r.owned='unrelated';s.instances[0].deployment='external'
 assert.equal(await leave(r),undefined)
 assert.equal(fetch.mock.callCount(),0)
})
test('EXO stop · HTTP 409 keeps the process alive for a new activity check',async t=>{
 const {r}=await setup(t)
 t.mock.method(globalThis,'fetch',async()=>({ok:false,status:409}))
 await assert.rejects(r.stop(),/activity or placement changed/)
 assert.equal(r.alive,true)
 assert.equal(r.stopping,false)
})
test('EXO stop · non-conflict failure is reported through last shutdown and logged',async t=>{
 const {r}=await setup(t)
 t.mock.method(globalThis,'fetch',async()=>({ok:false,status:503}))
 const log=t.mock.method(console,'warn',()=>{})
 r.child.kill=()=>{r.child=null};simulateClosedPort(t,r);r.done=Promise.resolve()
 const m=Object.assign(Object.create(Manager.prototype),{runs:{exo:r},active:'exo',sessions:{},remote:{}})
 await m.release()
 assert.match(m.lastStop.warning,/HTTP 503/)
 assert.equal(log.mock.calls[0].arguments[0],m.lastStop.warning)
 assert.equal(m.active,null)
})
test('EXO stop · network error remains visible without leaking raw diagnostics',async t=>{
 const {r}=await setup(t)
 r.closing=true
 t.mock.method(globalThis,'fetch',async()=>{throw Error('private data')})
 const message=await leave(r)
 assert.match(message,/Could not confirm/)
 assert.doesNotMatch(message,/private data/)
})

test('EXO stop · new work during persistence requires fresh consent',async t=>{
 const {r,store,s}=await setup(t)
 await store(stale)
 release(t,s)
 let write
 await assert.rejects(leave(r,()=>{
   s.active=1
   write=store(stopped)
 }),e=>!!e.exoChallenge)
 await write
 assert.ok(r.alive)
})

for(const condition of ['drain','request','peer','download','persistent'])test('EXO final activity check · '+condition,async t=>{
 const {r,store,s}=await setup(t)
 await store(stopped)
 release(t,s,()=>{
   s.runnerOnly=true
   s.active=1
   if(condition==='request')s.sources=['a']
   if(condition==='peer')s.nodes.push({id:'b',state:'Alive'})
   if(condition==='download')s.downloads=['model']
 })
 let reads=0
 r.api=async()=>{
   if(s.active&&++reads===3&&condition!=='persistent')s.active=0
   return structuredClone(s)
 }
 if(condition==='drain'){
   assert.equal(await leave(r),undefined)
   assert.equal(reads,3)
 }else await assert.rejects(leave(r),e=>!!e.exoChallenge)
})
