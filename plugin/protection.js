import {createHash,randomUUID} from 'node:crypto'
import {readFileSync,writeFileSync,renameSync,unlinkSync} from 'node:fs'
import {systemMemory,estimate} from './health.js'

export const modes=['balanced','conservative','monitor']
export function fingerprint(engine,id,settings={}){
  return createHash('sha256').update(JSON.stringify([engine,id,Object.entries(settings||{}).sort(([a],[b])=>a.localeCompare(b))])).digest('hex')
}
export function risk(state,{pressure,swap},now,mode,large){
  if(Number.isFinite(swap)){
    state.base??=swap
    state.growth=Math.max(state.growth||0,Math.round((swap-state.base)*1024))
  }
  if(now-state.at>5000)state.high=state.critical=undefined
  state.at=now
  state.pressure=pressure
  if([1,2,4].includes(pressure))state.peak=Math.max(state.peak||0,pressure)
  state.high=pressure===4||pressure===2?state.high??now:undefined
  state.critical=pressure===4?state.critical??now:undefined
  if(mode==='monitor')return false
  return now-state.critical>=(mode==='conservative'?2000:4000)||
    (mode==='conservative'&&now-state.high>=4000&&(swap-state.base)*1024>=(large?256:512))
}

export class Protection {
  constructor(file,mode,read=systemMemory){
    this.file=file
    this.mode=mode
    this.read=read
    this.rows=new Map()
    try{
      const data=JSON.parse(readFileSync(file,'utf8'))
      for(const [key,row] of data.slice(-64))
        if(/^[a-f0-9]{64}$/.test(key)&&row&&typeof row==='object')this.rows.set(key,row)
    }catch{}
  }
  save(key,row){
    this.rows.delete(key)
    this.rows.set(key,row)
    while(this.rows.size>64)this.rows.delete(this.rows.keys().next().value)
    const tmp=this.file+'.'+randomUUID()
    try{
      writeFileSync(tmp,JSON.stringify([...this.rows]),{mode:0o600,flag:'wx'})
      renameSync(tmp,this.file)
    }catch{try{unlinkSync(tmp)}catch{}}
  }
  turn(owner,ms){
    const key=owner.resourceKey, row=this.rows.get(key)
    if(!row||!Number.isFinite(ms))return
    this.save(key,{...row,turns:(row.turns||0)+1,lastTurn:Math.round(ms)})
  }
  begin(owner,engine,id,profile,model,cancel){
    const key=fingerprint(engine,id,profile), start=performance.now(), state={}
    const mode=this.mode(), large=estimate(engine,model,profile).large
    const token=owner.loadSample=state
    let closed=false,timer
    const sample=async()=>{
      let m
      try{m=await this.read()}catch{m={}}
      if(closed||owner.loadSample!==token)return
      if(risk(state,m,performance.now(),mode,large)&&cancel){
        state.error=Error('Model load stopped by memory protection. Free memory or select a smaller profile and retry.')
        cancel(state.error)
        return
      }
      timer=setTimeout(sample,2000)
      timer.unref()
    }
    sample()
    return (ok)=>{
      if(closed)return
      closed=true
      clearTimeout(timer)
      if(owner.loadSample!==token)return
      delete owner.loadSample
      const old=this.rows.get(key)
      if(ok)owner.resourceKey=key
      this.save(key,{loads:(old?.loads||0)+1,turns:old?.turns||0,lastTurn:old?.lastTurn,
        critical:(old?.critical||0)+(state.peak===4?1:0),peak:state.peak,growth:state.growth,
        ms:Math.round(performance.now()-start),result:state.error?'Protected':ok?'Ready':'Interrupted'})
    }
  }
}
