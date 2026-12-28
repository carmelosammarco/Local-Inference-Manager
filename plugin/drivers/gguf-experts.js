// Read only the metadata directory. Skip tokenizer arrays even if they precede the architecture.
import {open} from 'node:fs/promises'
const widths=[1,1,2,2,4,4,4,1,0,0,8,8,8]
export async function inspectExperts(path){
  const file=await open(path,'r')
  const info={}
  try{
    const limit=Math.min((await file.stat()).size,64*1024*1024)
    let offset=0,base=-1,end=0
    const page=Buffer.allocUnsafe(65536)
    function skip(n){
      if(!Number.isSafeInteger(n)||n<0||offset+n>limit)throw Error('Invalid GGUF field')
      offset+=n
    }
    function need(n){return offset+n>end||base<0}
    async function fill(n){
      if(offset+n>limit||n>page.length)throw Error('Truncated metadata')
      base=offset
      end=base+(await file.read(page,0,Math.min(limit-base,page.length),base)).bytesRead
      if(end<offset+n)throw Error('Incomplete header')
    }
    function u32(){const v=page.readUInt32LE(offset-base);skip(4);return v}
    function size(){const v=Number(page.readBigUInt64LE(offset-base));skip(8);return v}
    async function string(){
      if(need(8))await fill(8)
      const n=size()
      if(n>1024){skip(n);return ''}
      if(need(n))await fill(n)
      const s=page.toString('utf8',offset-base,offset-base+n);skip(n);return s
    }
    await fill(24)
    if(u32()!==0x46554747||![2,3].includes(u32())||!size())return {}
    const count=size()
    if(count>65536)return {}
    const vals=new Map()
    let strings=0
    for(let i=0;i<count;i++){
      const key=await string()
      if(need(4))await fill(4)
      const t=u32()
      if(t===9){
        if(need(12))await fill(12)
        const kind=u32(),len=size()
        if(kind===8){
          strings+=len
          if(strings>2000000)throw Error('Tokenizer too large')
          for(let j=0;j<len;j++){
            if(need(8))await fill(8)
            skip(size())
          }
        }else if(widths[kind])skip(len*widths[kind])
        else throw Error('Unsupported array')
      }else if(t===8){
        if(key==='general.architecture'){
          const name=await string()
          if(/^[a-zA-Z0-9._-]{1,90}$/.test(name))info.arch=name
        }else{if(need(8))await fill(8);skip(size())}
      }else if(t===4){
        if(need(4))await fill(4)
        vals.set(key,u32())
      }else if(widths[t])skip(widths[t])
      else throw Error('Unsupported metadata')
    }
    if(!info.arch)return {}
    for(const [suffix,prop] of Object.entries({expert_count:'experts',expert_used_count:'used',block_count:'layers',context_length:'context'})){
      const n=vals.get(info.arch+'.'+suffix)
      if(n>0)info[prop]=n
    }
    info.type=vals.get('general.file_type')
    return info
  }catch{return info}
  finally{await file.close()}
}
