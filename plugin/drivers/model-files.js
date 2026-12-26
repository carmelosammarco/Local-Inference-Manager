import {open,readFile,readdir,lstat,stat} from 'node:fs/promises'
import {join,dirname,resolve} from 'node:path'
import {createHash} from 'node:crypto'
export const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
export async function jsonFile(path,limit=4194304){
 try{const s=await lstat(path);if(s.isFile()&&s.size<=limit)return JSON.parse(await readFile(path,'utf8'))}catch{}
}
export async function ggufInfo(file){
 const f=await open(file,'r')
 try{
  const b=Buffer.alloc(262144),{bytesRead:n}=await f.read(b,0,b.length,0)
  if(n<24||b.toString('ascii',0,4)!=='GGUF'||![2,3].includes(b.readUInt32LE(4))||!b.readBigUInt64LE(8))return {}
  let i=24,info={}
  const take=k=>{if(!Number.isSafeInteger(k)||k<0||i+k>n)throw Error();i+=k;return i-k}
  const size=()=>Number(b.readBigUInt64LE(take(8)))
  const str=()=>{const l=size();return b.toString('utf8',take(l),i)}
  try{
   for(let left=Math.min(512,Number(b.readBigUInt64LE(16)));left>0;left--){
    const key=str(),t=b.readUInt32LE(take(4))
    if(t===8){const v=str();if(key==='general.architecture'&&/^[\w.-]{1,90}$/.test(v))info.arch=v}
    else if(t===4){const v=b.readUInt32LE(take(4));if(key==='general.file_type')info.type=v;if(key.endsWith('.expert_count'))info.experts=v}
    else if(t===9)break
    else take([1,1,2,2,4,4,4,1,0,0,8,8,8][t])
   }
  }catch{}
  return info
 }finally{await f.close()}
}
export async function supportsGGUF(cfg,arch){
 if(!arch)return false
 if(!cfg.archSource)return true
 const src=await readFile(cfg.archSource,'utf8').catch(()=>null)
 return !src||!src.includes('LLM_ARCH_')||src.includes('"'+arch+'"')
}
export async function mlxProblem(path,cfg={}){
 const c=await jsonFile(join(path,'config.json'))
 if(!c||!c.model_type||!/^[a-zA-Z0-9_-]+$/.test(c.model_type))return 'Missing or invalid architecture'
 const names=new Set((await readdir(path,{withFileTypes:true})).filter(f=>f.isFile()).map(f=>f.name))
 if([...names].some(n=>/\.(incomplete|partial|part)$/.test(n)))return 'Incomplete download'
 if(names.has('.colibri-download.json')||names.has('gguf.json'))return 'Colibrì package'
 if(!['tokenizer.json','tokenizer.model','tekken.json','vocab.json'].some(f=>names.has(f)))return 'Missing tokenizer'
 if(![...names].some(f=>f.endsWith('.safetensors')))return 'Missing weights'
 if(names.has('model.safetensors.index.json')){
  const index=await jsonFile(join(path,'model.safetensors.index.json'),16777216)
  if(!index?.weight_map||Object.values(index.weight_map).some(f=>!names.has(f)))return 'Incomplete weight index'
 }
 for(const f of names)if(f.endsWith('.safetensors')&&!(await stat(join(path,f))).size)return 'Empty weights'
 if(cfg.exe){
  const lib=resolve(dirname(cfg.exe),'../lib')
  for(const entry of await readdir(lib).catch(()=>[])){
   if(!/^python3\.\d+$/.test(entry))continue
   const dir=join(lib,entry,'site-packages')
   const mods=await readdir(join(dir,'mlx_lm','models')).catch(()=>[])
   const vision=await readdir(join(dir,'mlx_vlm','models')).catch(()=>[])
   if(mods.length&&!mods.includes(c.model_type+'.py')&&!vision.includes(c.model_type)){
    const utils=await readFile(join(dir,'mlx_lm','utils.py'),'utf8').catch(()=>'')
    if(!utils.includes('"'+c.model_type+'"'))return 'Architecture not identified in this MLX build'
   }
  }
 }
 return ''
}
export async function folders(root){
 const list=[]
 for(const dir of [root,join(root,'EXO')]){
  if(dir!==root&&!(await lstat(dir).catch(()=>null))?.isDirectory())continue
  for(const f of await readdir(dir,{withFileTypes:true}))
   if(f.isDirectory()&&!f.name.startsWith('.')&&f.name!=='EXO')list.push(join(dir,f.name))
 }
 return list
}
