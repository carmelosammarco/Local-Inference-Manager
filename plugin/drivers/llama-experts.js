import {totalmem} from 'node:os'
const MiB=2**20
export const expertFields={
  moeMode:['Expert memory',['auto','standard','custom']],
  moeMiB:['Expert cache · MiB',0,131072],
  moePlacement:['Host experts',['all','partial']],
  moeLayers:['First layers on CPU',1,4096],
  moeShare:['CPU share of misses · %',0,100],
  moeIO:['Direct SSD reads',['auto','on','off']],
  moeLoading:['Weight loading',['mmap','none','dio']],
  moeWarm:['Expert warmup',['auto','on','off']]
}
export function validateExperts(p){
  if(p.moeMode!=='custom')return
  if(p.gpu===0)throw Error('Custom expert cache needs GPU layers. Use Standard for CPU-only inference.')
  if(p.moePlacement==='partial'&&!p.moeLayers)throw Error('Choose a positive number of CPU expert layers.')
  if(p.moeIO==='on'&&['none','dio'].includes(p.moeLoading))throw Error('Direct expert reads require mapped weights. Choose mmap.')
  if(p.moeMiB===0&&(p.moeIO==='on'||p.moeWarm==='on'||p.moeShare>0))throw Error('Enable an expert cache first.')
}
export function capabilities(help){
  const flags=new Set(help.split(/[\s,=]+/))
  const has=(...keys)=>keys.every(k=>flags.has(k))
  return {fit:has('--moe-cache-fit'),cache:has('--cpu-moe','--moe-cache-mib','--load-mode'),
    partial:has('--n-cpu-moe'),share:has('--moe-cache-cpu-share'),verbose:has('-lv'),
    bounded:has('--fit','--no-repack','--no-warmup')}
}
export function budget(ram,ctx,pressure=1){
  // One third of unified memory at normal pressure, less for long contexts.
  const share=pressure>=2?6:3
  const headroom=Math.max(0,ctx-8192)/8
  return Math.max(0,Math.min(8192,Math.floor((ram/MiB/share-headroom)/512)*512))
}
export function planExperts(p,m,c,rpc=false,ram=totalmem(),pressure=1){
  const args=[],env={}
  const result={args,env,requested:p.moeMode||'auto',strategy:'Standard'}
  const skip=reason=>({...result,reason})
  if(rpc)return skip('RPC controls placement')
  if(p.moeMode==='standard')return result
  const manual=p.moeMode==='custom'
  if(!(m.moe?.experts>1)){
    if(manual)throw Error('Cannot confirm MoE metadata. Refresh the catalog or select Standard.')
    return skip('No confirmed expert layers')
  }
  if(p.gpu===0){
    if(manual)throw Error('Set GPU layers to Auto or a positive value for the expert cache.')
    return skip('CPU-only profile')
  }
  if(!manual&&m.bytes>0&&m.bytes<ram*.72&&p.ctx<=16384&&pressure<2){
    if(!c?.fit)return skip('Native planner unavailable')
    args.push('--moe-cache-fit')
    result.strategy='Native planner'
  }else{
    if(!c?.cache||(!c.bounded&&!manual)){
      if(manual)throw Error('This build lacks expert cache support. Update llama.cpp or select Standard.')
      return skip('Bounded expert placement unavailable')
    }
    const ceiling=budget(ram,p.ctx,pressure)
    // Keep headroom for the OS file cache when weights compete with Metal residency.
    const share=m.bytes>=ram?4:6
    const target=Math.min(ceiling,Math.floor(ram/MiB/share/512)*512)
    const size=manual?p.moeMiB??target:target
    if(size>=ram/MiB)throw Error('Expert cache must leave memory for the model and macOS.')
    if(manual&&p.moePlacement==='partial'){
      if(!c.partial||!p.moeLayers||p.moeLayers>(m.moe.layers||4096))throw Error('Check the CPU layer count and build support.')
      args.push('--n-cpu-moe',String(p.moeLayers))
    }else args.push('--cpu-moe')
    if(c.bounded)args.push('--fit','off','--no-repack','--no-warmup')
    if(p.batch==null)args.push('-b',String(Math.max(512,p.ubatch??0)))
    if(p.ubatch==null)args.push('-ub',String(Math.min(256,p.batch??512)))
    if(p.gpu==null)args.push('-ngl','999')
    args.push('--load-mode',manual?p.moeLoading||'mmap':'mmap','--moe-cache-mib',String(size))
    result.strategy=manual?'Custom':'Bounded cache'
    result.target=size
    if(manual){
      if(p.moeShare!=null){
        if(!c.share)throw Error('This build cannot set the CPU share.')
        args.push('--moe-cache-cpu-share',String(p.moeShare/100))
      }
      for(const [key,value] of [['DIRECT_IO',p.moeIO],['WARMUP',p.moeWarm]]){
        if(value==='on'||value==='off')env['LLAMA_MOE_CACHE_'+key]=value==='on'?'1':'0'
      }
    }
  }
  if(c.verbose)args.push('-lv','4')
  return result
}
export function observeExperts(r,text){
  const s=r.expertRun
  if(!s)return
  if(typeof text!=='string')return
  const lines=((r.expertTail||'')+text).split(/[\r\n]/)
  const tail=lines.pop()
  r.expertTail=tail.length<=512&&/^(?:[0-9:. ]+)?(?:[IW] )?(?:[a-zA-Z_]{0,40}$|(?:impl|moe_cache_reader|llama_moe_cache|warmup|common_moe_cache_fit):)/.test(tail)?tail:''
  for(const line of lines){
    let v
    if((v=/MoE cache size =\s*([\d.]+) MiB/.exec(line)))s.actual=+v[1]
    if((v=/reading the uploaded experts with direct I\/O, (\d+) threads/.exec(line))){s.threads=+v[1];s.io='Enabled'}
    if(/direct I\/O off|experts are read through mmap|disabled after a failed read|direct I\/O read failed/.test(line))s.io='Off / fallback'
    if((v=/populated (\d+)\/(\d+) MoE cache slots/.exec(line)))s.slots=v[1]+'/'+v[2]
    if((v=/llama_moe_cache: ubatch <= \d+:.*hit rate = ([\d.]+)%/.exec(line)))s.hits=+v[1]
    if((v=/llama_moe_cache: direct I\/O: ([\d.]+) MiB read/.exec(line)))s.read=+v[1]
    if(/no experts are kept in the CPU/.test(line))s.actual=0
    if(/common_moe_cache_fit: .*nothing is changed/.test(line))s.reason='Planner kept the original placement'
  }
}
