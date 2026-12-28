import {mkdtempSync,rmSync,mkdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'
import {createConnection} from 'node:net'
import {once} from 'node:events'

// Wire-level smoke test for the pinned GGML protocol. No network exposure.
async function verifyHello(server) {
 const socket=createConnection(server.raw,'127.0.0.1')
 const timer=setTimeout(()=>socket.destroy(Error('RPC HELLO timed out')),5000)
 try {
  await once(socket,'connect')
  const request=Buffer.alloc(1+8+24)
  request[0]=14 // HELLO, 24 bytes of TCP-only transport capabilities
  request.writeBigUInt64LE(24n,1)
  socket.write(request)
  let frame=Buffer.alloc(0)
  for await (const chunk of socket) {
   frame=Buffer.concat([frame,chunk])
   if(frame.length<8)continue
   assert.equal(frame.readBigUInt64LE(),28n)
   if(frame.length<36)continue
   assert.equal([...frame.subarray(8,11)].join('.'),server.version)
   console.log('RPC HELLO OK',server.version)
   return
  }
  throw Error('RPC closed before HELLO response')
 } finally {clearTimeout(timer);socket.destroy()}
}
const runtime=resolve(process.argv[2]||'runtime')
const {Cluster}=await import(pathToFileURL(join(runtime,'rpc.js')))
const {Cluster:Coordinator}=await import(pathToFileURL(resolve(process.argv[3]||join(runtime,'rpc.js'))))
const device=process.env.LIM_TEST_RPC_DEVICE || ''
console.log('Testing RPC pairing with device:',device || 'automatic')
const home=mkdtempSync(join(tmpdir(),'lim-pair-'))
const dir=name=>{const d=join(home,name);mkdirSync(d);return d}
const server=new Cluster(dir('worker')),client=new Coordinator(dir('coordinator'))
try {
 await server.start(join(runtime,process.platform==='win32'?'ggml-rpc-server.exe':'ggml-rpc-server'),device,'127.0.0.1',0)
 if(device)assert.deepEqual(server.devices.map(d=>d.id),device.split(','))
 console.log('RPC ready',server.devices.map(({id,total,free})=>({id,totalMiB:total,freeMiB:free})))
 await verifyHello(server)
 server.open()
 await client.pair('127.0.0.1',server.server.address().port)
 const code=server.pending.code
 assert.equal(client.pending.code,code)
 server.resolve(code,true)
 for(let i=0;i<100&&!client.confirm;i++)await delay(30)
 client.confirmPair(code)
 await client.refresh(server.version)
 assert.equal(client.peers[0].state,'Ready')
 assert.ok(client.peers[0].devices.length)
 const lease=await client.dial(client.peers[0],{op:'lease',telemetry:1,version:server.version})
 assert.ok(lease.data.token)
 try {
  await assert.rejects(server.stop(),/in use/)
  const duplicate=await client.dial(client.peers[0],{op:'lease',telemetry:1,version:server.version})
  duplicate.s.destroy()
  assert.ok(duplicate.data.busy && !duplicate.data.token)
 } finally {lease.s.destroy()}
 for(let i=0;i<100&&server.lease;i++)await delay(30)
 assert.ok(!server.lease)
 console.log('Exclusive lease, stop protection and release OK')
 console.log('RPC pairing OK',server.version,client.peers[0].devices.map(d=>d.id))
}finally{
 await client.stop(true)
 await server.stop(true)
 rmSync(home,{recursive:true,force:true})
}
