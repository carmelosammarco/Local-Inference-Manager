import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {cpus,totalmem,freemem} from 'node:os'
const MiB=1048576
export const probeSize=512*1024
export function linuxAvailable(info){
  const n=Number(/^MemAvailable:\s+(\d+)\s+kB/m.exec(info)?.[1])
  return Number.isFinite(n)?n*1024:null
}
function proc(path){try{return readFileSync('/proc/'+path,'utf8')}catch{return ''}}
export function macAvailable(report){
  const page=Number(/page size of (\d+) bytes/.exec(report)?.[1])
  const free=Number(/Pages free:\s+(\d+)/.exec(report)?.[1])
  const inactive=Number(/Pages inactive:\s+(\d+)/.exec(report)?.[1])
  const n=page*(free+inactive)
  return Number.isSafeInteger(n)?n:null
}
function availableMemory(host){
  if(process.platform==='linux')return linuxAvailable(proc('meminfo'))
  if(process.platform==='darwin'){
    if(host.mac&&performance.now()-host.mac.time<5500)return host.mac.value
    let value
    try{value=macAvailable(execFileSync('/usr/bin/vm_stat',[],{encoding:'utf8',timeout:500}))}catch{}
    host.mac={time:performance.now(),value:value??freemem()}
    return host.mac.value
  }
  return freemem()
}
export function sample(host){
  const now=performance.now()
  if(host.lastSample&&now-host.lastSample.time<800)return host.lastSample.stats
  const linux=process.platform==='linux'
  const available=availableMemory(host)
  const cores=cpus()
  let idle=0,total=0
  for(const {times} of cores){
    idle+=times.idle
    total+=times.idle+times.user+times.sys+times.nice+times.irq
  }
  const pid=host.child?.pid
  const rss=linux&&pid?Number(/^VmRSS:\s+(\d+)/m.exec(proc(pid+'/status'))?.[1])*1024:null
  const procTimes=linux&&pid?proc(pid+'/stat').split(') ').at(-1).split(' '):[]
  const ticks=Number(procTimes[11])+Number(procTimes[12])
  const machine=linux?proc('stat').split('\n')[0].trim().split(/\s+/).slice(1,9).reduce((a,b)=>a+Number(b),0):0
  const prev=host.lastSample
  const usage=prev&&pid===prev.pid&&machine>prev.machine?Math.round(100*(ticks-prev.ticks)/(machine-prev.machine)):null
  const cpu=prev&&total>prev.total?Math.round(100*(1-(idle-prev.idle)/(total-prev.total))):null
  const stats={usage:Number.isFinite(usage)?usage:null,available,total:totalmem(),cores:cores.length,cpu,rss:Number.isFinite(rss)?rss:null,linux}
  host.lastSample={time:now,total,idle,stats,machine,pid,ticks}
  return stats
}
export function normalize(x){
  if(!x||!Number.isSafeInteger(x.total)||x.total<=0)return null
  const clamp=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max?n:null
  return {usage:clamp(x.usage,100),total:x.total,available:clamp(x.available,x.total),cpu:clamp(x.cpu,100),rss:clamp(x.rss,x.total),cores:clamp(x.cores,4096),linux:x.linux===true}
}
export function offered(devices,stats){
  return devices?.map(d=>/^CPU/i.test(d.id)?{...d,free:stats?.available==null?null:Math.floor(stats.available/MiB)}:d)
}
// Relative layer costs, not a reservation. One memory budget per host.
export function planWeights(entries,local,bytes,hostRAM=totalmem()){
  const counts=new Map()
  for(const {link} of entries)counts.set(link,(counts.get(link)||0)+1)
  const pool=entries.map(({link,device})=>{
    const s=link.stats,cpu=/^CPU/i.test(device.id)
    if(s?.available==null)throw Error('Available memory not reported. Check '+link.peer.name+' and refresh Cluster.')
    const budget=Math.max(0,(s.available-Math.max(s.total*.15,1024*MiB))/MiB)
    const capacity=cpu||/^MTL|^Metal/i.test(device.id)?budget/counts.get(link):Math.min(budget/counts.get(link),device.free??0)
    if(capacity<128)throw Error('Insufficient memory on '+link.peer.name+'. Free memory or select another worker.')
    const net=link.speed
    const power=cpu?Math.max(.5,Math.min(2,(s?.cores||8)/8)):5
    const score=power*(net<8?1:net<35?1.5:2)*(s.cpu>85?.5:1)
    return {capacity,score:Math.min(score,Math.max(.1,capacity/1024))}
  })
  const localBudget=local?hostRAM/MiB*.70:0
  const required=bytes/MiB
  const capacity=pool.reduce((a,x)=>a+x.capacity,0)
  if(required>capacity+localBudget&&entries.every(x=>x.link.stats?.available!=null))
    throw Error('Model exceeds estimated memory budget. Free RAM, add a worker or choose a smaller GGUF.')
  const sum=pool.reduce((a,x)=>a+x.score,0)
  const share=local?Math.max(sum/(20+sum),required?1-localBudget/required:0):1
  const remote=pool.map(x=>Math.min(x.capacity/Math.max(1,required),share*x.score/sum))
  let missing=share-remote.reduce((a,b)=>a+b,0)
  for(let i=0;i<pool.length&&missing>0;i++){
    const add=Math.min(missing,Math.max(0,pool[i].capacity/Math.max(1,required)-remote[i]))
    remote[i]+=add;missing-=add
  }
  const result=local?[...remote,1-remote.reduce((a,b)=>a+b,0)]:remote
  return result.map(n=>Math.max(1,Math.round(n*10000)))
}
export function watchLoad(start){
  let mark=0,progress=start
  return (time,bytes)=>{
    if(time-start>=7200000)return 'RPC loading exceeded two hours. Check the network and split.'
    if(bytes-mark>=65536){mark=bytes;progress=time}
    if(time-progress>=180000)return 'RPC loading stalled for 3 minutes. Check the worker, memory and network or reduce remote weights.'
    return ''
  }
}
export function meter(link,time=performance.now()){
  const sent=link.sent||0,received=link.received||0
  const prev=link.tick
  if(!prev||time-prev.time>=900){
    const sec=prev?(time-prev.time)/1000:0
    link.tick={time,sent,received,up:sec?(sent-prev.sent)/sec:0,down:sec?(received-prev.received)/sec:0}
  }
  const {up,down}=link.tick
  const stats=time-link.updated<16000?link.stats:null
  return {name:link.peer.name,stats,sent,received,up,down,speed:link.speed,probe:!!link.modern}
}
