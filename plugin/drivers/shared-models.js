import {join,basename,dirname} from 'node:path'
import {readFile,readdir,realpath,lstat,open} from 'node:fs/promises'
import {constants} from 'node:fs'
import {createHash} from 'node:crypto'
import {folders,jsonFile,mlxProblem,digest} from './model-files.js'

export function validRepo(id){
 return typeof id==='string' && id.length<=96 && id.split('/').length===2 &&
  id.split('/').every(s=>/^[\w][\w.-]*$/.test(s)&&!s.endsWith('.')&&!s.includes('..')&&!s.includes('--')&&!s.endsWith('.git'))
}

// Both the index and the launch view must agree on which folder owns each ID.
export async function exoImports(root,aliases={}){
 const entries=new Map(),claimed=new Map()
 for(const path of await folders(root)){
  const name=basename(path),download=dirname(path)!==root
  const fixed=name.replace('--','/')
  const manual=aliases?.[path]
  const manifest=await jsonFile(join(path,'.exo-download.json'))
  const config=await jsonFile(join(path,'config.json'))
  const declared=[manifest?.repo,config?.repo_id,config?.model_id,config?._name_or_path].filter(validRepo)
  const explicit=validRepo(fixed)?fixed:''
  const id=explicit||(!download&&(validRepo(manual)?manual:declared[0]))||''
  const row={id,manual,download,editable:!download&&!explicit}
  entries.set(path,row)
  if(!id){row.issue='Missing repository information';continue}
  if(!explicit&&!manual&&new Set(declared).size>1){row.issue='Conflicting repository information';continue}
  if(manifest?.repo&&manifest.repo!==id){row.issue='Repository conflicts with EXO manifest';continue}
  if(!download){
   const problem=await mlxProblem(path,{})
   if(problem){row.issue=problem;continue}
  }
  const key=id.toLowerCase()
  const prior=claimed.get(key)
  if(prior){
   row.issue=prior.issue='Multiple folders claim this repository'
  }else claimed.set(key,row)
 }
 return entries
}

export const weightFile=name=>/\.(gguf|safetensors|bin)$/i.test(name)
export const duplicateKey=row=>digest([row.data.format,row.data.parts])
async function fingerprint(path,root,expected,weights){
 if(await realpath(path)!==join(await realpath(root),...(dirname(path)===root?[]:['EXO']),basename(path)))throw Error('Library folder changed. Refresh first.')
 const names=(await readdir(path,{withFileTypes:true})).filter(f=>f.isFile()&&weightFile(f.name)&&(!weights||weights.includes(f.name)))
 const hashes=[],sizes=[]
 for(const {name} of names){
  const file=join(path,name)
  const handle=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK)
  try{
   const before=await handle.stat()
   if(!before.isFile()||!before.size)throw Error('Incomplete weights.')
   const hash=createHash('sha256')
   for await (const chunk of handle.createReadStream({autoClose:false,highWaterMark:1024*1024}))hash.update(chunk)
   const after=await lstat(file)
   if(['ino','dev','size','mtimeMs','ctimeMs'].some(k=>before[k]!==after[k]))throw Error('Weights changed during verification. Retry.')
   sizes.push(before.size)
   hashes.push(hash.digest('hex'))
  }finally{await handle.close()}
 }
 if(!hashes.length||digest(sizes.sort((a,b)=>a-b))!==digest(expected))throw Error('Weight set changed. Refresh first.')
 return digest(hashes.sort())
}
export async function compareWeights(root,rows){
 const result=new Map(),groups=new Map()
 for(const row of rows.filter(r=>r.duplicate)){
  const key=duplicateKey(row)
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(row)
 }
 for(const group of groups.values()){
  const byHash=new Map()
  for(const row of group){
   const key=await fingerprint(row.path,root,row.data.parts,row.weights)
   if(!byHash.has(key))byHash.set(key,[])
   byHash.get(key).push(row)
  }
  for(const same of byHash.values())for(const row of same)
   result.set(row.key||row.path,same.filter(r=>r!==row).map(r=>r.key||r.path))
 }
 return result
}

// Suggest only. Matching dimensions do not establish provenance.
export async function suggestRepo(path,exe){
 if(!exe)return
 const config=await jsonFile(join(path,'config.json'))
 const c=config?.text_config||config
 if(!c?.hidden_size||!c.num_hidden_layers||!config.quantization?.bits)return
 const root=join(dirname(exe),'../../resources/inference_model_cards')
 const key=s=>s.replace(/[-_.]mlx(?=[-_.]|$)/ig,'').replace(/[-_.]/g,'').toLowerCase()
 const target=key(basename(path)),matches=new Set()
 const inspect=async(dir,depth)=>{
  for(const entry of await readdir(dir,{withFileTypes:true}).catch(()=>[])){
   const file=join(dir,entry.name)
   if(entry.isDirectory()&&depth<2){await inspect(file,depth+1);continue}
   if(!entry.isFile()||!entry.name.endsWith('.toml'))continue
   const id=entry.name.slice(0,-5).replace('--','/')
   if(!validRepo(id)||key(id.split('/')[1])!==target)continue
   if((await lstat(file)).size>65536)continue
   const raw=await readFile(file,'utf8')
   const fields=Object.fromEntries([...raw.matchAll(/^(\w+)\s*=\s*"?([\w./-]+)"?\s*$/gm)].map(m=>[m[1],m[2]]))
   if(fields.model_id===id&&fields.model_type===config.model_type&&fields.quantization===config.quantization.bits+'bit'&&
      +fields.n_layers===c.num_hidden_layers&&+fields.hidden_size===c.hidden_size&&
      +fields.num_key_value_heads===c.num_key_value_heads)matches.add(id)
  }
 }
 await inspect(root,0)
 if(matches.size===1)return [...matches][0]
}
