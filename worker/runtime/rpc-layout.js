import {open} from 'node:fs/promises'

// Read only bounded GGUF metadata. Unknown layouts fall back to an indeterminate bar.
export async function inspectLayers(file){
  if(!file||/-00001-of-/i.test(file))return
  let f
  try{
    f=await open(file,'r')
    const bytes=(await f.stat()).size
    const buf=Buffer.alloc(Math.min(bytes,32*1024*1024))
    const {bytesRead}=await f.read(buf,0,buf.length,0)
    let pos=0,layers,alignment=32,budget=1500000
    function take(n){
      if(!Number.isSafeInteger(n)||n<0||pos+n>bytesRead||--budget<0)throw Error('Unsupported layout')
      pos+=n
      return pos-n
    }
    const u32=()=>buf.readUInt32LE(take(4))
    const u64=()=>Number(buf.readBigUInt64LE(take(8)))
    function text(){const n=u64();if(n>4096)throw Error('Long name');return buf.toString('utf8',take(n),pos)}
    function skip(type){
      if(type===8)return take(u64())
      const widths=[1,1,2,2,4,4,4,1,0,0,8,8,8]
      if(type===9){
        const kind=u32(),count=u64()
        if(kind===8){for(let i=0;i<count;i++)take(u64());return}
        if(widths[kind])return take(widths[kind]*count)
      }
      if(!widths[type])throw Error('Unsupported type')
      take(widths[type])
    }
    if(u32()!==0x46554747||![2,3].includes(u32()))return
    const total=u64(),meta=u64()
    if(total>200000||meta>100000)return
    for(let i=0;i<meta;i++){
      const key=text(),type=u32()
      if(type===4&&key.endsWith('.block_count'))layers=u32()
      else if(type===4&&key==='general.alignment')alignment=u32()
      else skip(type)
    }
    if(!layers||layers>4096||!alignment||alignment>65536)return
    const tensors=[]
    for(let i=0;i<total;i++){
      const name=text(),dims=u32()
      take(dims*8+4)
      tensors.push({name,offset:u64()})
    }
    tensors.sort((a,b)=>a.offset-b.offset)
    tensors.push({offset:bytes-Math.ceil(pos/alignment)*alignment})
    const sizes=Array(layers+1).fill(0)
    for(let i=0;i<total;i++){
      const {name,offset}=tensors[i],size=tensors[i+1].offset-offset
      if(size<=0)return
      const m=/^blk\.(\d+)\./.exec(name)
      if(m&&Number(m[1])<layers)sizes[Number(m[1])]+=size
      else if(/^output[._]/.test(name))sizes[layers]+=size
    }
    if(sizes.slice(0,layers).every(Boolean))return sizes
  }catch{return}
  finally{await f?.close()}
}
export function estimate(sizes,weights,local,gpu=999){
  if(!sizes||!weights?.length)return
  const n=Math.min(gpu??999,sizes.length)
  const total=weights.reduce((a,b)=>a+b,0)
  const fraction=local?1-weights.at(-1)/total:1
  let bytes=0
  for(let i=0;i<n;i++)if(i/n<fraction-1e-8)bytes+=sizes[sizes.length-n+i]
  return bytes||undefined
}
export function linkMedian(values){
  const valid=values.filter(x=>x>0&&Number.isFinite(x)).sort((a,b)=>a-b)
  return valid[Math.floor(valid.length/2)]
}
