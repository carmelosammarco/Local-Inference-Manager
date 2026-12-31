// Only ratios from successful, comparable turns. Never retain message text.
export const inputBytes=b=>Buffer.byteLength(JSON.stringify([b.messages,b.tools]))
export function sampleInput(r,b,count,bytes){
  if(!Number.isSafeInteger(count)||count<256||!b.model)return
  if(b.messages.some(m=>Array.isArray(m?.content)&&m.content.some(v=>v?.type!=="text")))return
  const size=bytes??inputBytes(b)
  const ratio=count/size
  if(!Number.isFinite(ratio)||ratio<0.08||ratio>1.3)return
  const key=sampleKey(r,b)
  if(r.estimator?.key!==key)r.estimator={key,ratios:[]}
  const a=r.estimator.ratios
  a.push(ratio)
  if(a.length>6)a.shift()
}
export function sampleKey(r,b){
  const tail=b.messages.at(-1)?.content
  const structured=typeof tail==='string'&&/[{};<>][^\n]{0,80}[{};<>]|[`]{3}/.test(tail.slice(-512))
  return JSON.stringify([structured,b.model,r.context,r.profile.ctx,r.profile.thinking,!!b.tools?.length])
}
export function budget(r, b, bytes) {
  const size=bytes??inputBytes(b)
  const samples=r.estimator?.key===sampleKey(r,b)?r.estimator.ratios:[]
  // A single atypical prompt must not exhaust the next request's budget.
  const typical=samples.length>=3?[...samples].sort((a,b)=>a-b)[Math.floor(samples.length/2)]:0
  const factor=Math.max(1/2.6,Math.min(0.65,typical*(samples.length>=4&&Math.max(...samples)-Math.min(...samples)>.15?1.15:1.08)))
  const used=Math.ceil(size*factor)+b.messages.length*5+48
  const free = Math.min(r.context || r.profile.ctx, r.profile.ctx) - used
  if (free < 32) throw Error('Context almost full. Compact the chat or increase the profile context.')
  const explicit = b.max_completion_tokens ?? b.max_tokens
  return Math.floor(Math.min(r.profile.max || 8192, explicit > 0 ? explicit : Infinity, free))
}
