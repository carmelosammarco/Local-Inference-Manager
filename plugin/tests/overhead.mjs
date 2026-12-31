// Manual microbenchmark. No sockets, weights, telemetry or user conversations.
import {prefix} from '../cache.js'
import {budget} from '../local-wire.js'
import assert from 'node:assert/strict'
for(const [turns,toolCount,width] of [[10,0,180],[100,16,320],[500,64,320],[12,4,1048576]]){
 const e={modeKey:'fixture',cfg:{cacheAffinity:true}}
 const body={model:'synthetic',messages:Array.from({length:turns},(_,i)=>({role:i===0?'system':i%2?'user':'assistant',content:'x'.repeat(i===0?width:180)})),
 tools:Array.from({length:toolCount},(_,i)=>({type:'function',function:{name:'tool'+i,parameters:{type:'object'}}}))}
 const size=Buffer.byteLength(JSON.stringify([body.messages,body.tools]))
 const times=[]
 for(let i=0;i<65;i++){
  const job={body,sessionKey:'fixture',path:'/v1/chat/completions',marked:true}
  const t=performance.now()
  prefix(e,job)
  budget({profile:{ctx:2000000}},body,job.inputSize)
  if(i>=5)times.push(performance.now()-t)
  assert.equal(job.inputSize,size)
 }
 times.sort((a,b)=>a-b)
 console.log({turns,toolCount,size,medianMs:times[29].toFixed(3),p95Ms:times[56].toFixed(3)})
}
