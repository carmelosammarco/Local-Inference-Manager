import {join,dirname,basename,resolve} from 'node:path'
import {homedir} from 'node:os'
import {lstat,readFile,readdir,realpath,mkdir,open,link,unlink} from 'node:fs/promises'
import {constants} from 'node:fs'
import {createHash,randomUUID} from 'node:crypto'
import {jsonFile,mlxProblem} from './model-files.js'
import {validRepo,exoImports} from './shared-models.js'

const check=(ok,message)=>{if(!ok)throw Error(message)}
const regular=async path=>(await lstat(path).catch(()=>null))?.isFile()
const fileName=id=>id.replace('/','--')+'.toml'
export function nodeHome(engines,cfg){
 const ns=cfg.namespace||'LIM-Home'
 check(/^[A-Za-z0-9_-]{1,48}$/.test(ns),'Check the EXO cluster name.')
 return join(engines,'exo','Node',ns)
}
export async function cardIndex(exe,home){
 const cards=new Map()
 async function visit(dir,depth,custom){
  for(const entry of await readdir(dir,{withFileTypes:true}).catch(()=>[])){
   const path=join(dir,entry.name)
   if(entry.isDirectory()&&depth>0){await visit(path,depth-1,custom);continue}
   if(!entry.isFile()||!entry.name.endsWith('.toml'))continue
   const id=entry.name.slice(0,-5).replace('--','/')
   if(validRepo(id))cards.set(id,{path,custom})
  }
 }
 if(exe)await visit(resolve(dirname(exe),'../../resources/inference_model_cards'),2,false)
 await visit(join(home,'custom_model_cards'),0,true)
 return cards
}

// Only the explicit Prepare command may compare weights with another local store.
async function sha(file){
 const f=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK)
 try{
  const a=await f.stat()
  check(a.isFile()&&a.size,'A model file is missing or empty.')
  const hash=createHash('sha256')
  for await(const buf of f.createReadStream({autoClose:false,highWaterMark:1048576}))hash.update(buf)
  const b=await lstat(file)
  check(['dev','ino','size','mtimeMs','ctimeMs'].every(k=>a[k]===b[k]),'Model changed during preparation. Retry.')
  return hash.digest('hex')
 }finally{await f.close()}
}
export async function identify(path,store=join(homedir(),'.lmstudio/models')){
 const names=async dir=>(await readdir(dir,{withFileTypes:true})).filter(f=>f.isFile()&&f.name.endsWith('.safetensors')).map(f=>f.name).sort()
 const weights=await names(path)
 check(weights.length,'Missing Safetensors weights.')
 const files=[...weights,'config.json','tokenizer.json','tokenizer.model','tokenizer_config.json','model.safetensors.index.json']
 const found=[]
 for(const org of await readdir(store,{withFileTypes:true}).catch(()=>[])){
  const id=org.name+'/'+basename(path)
  if(!org.isDirectory()||!validRepo(id))continue
  const candidate=join(store,id)
  if(!(await lstat(candidate).catch(()=>null))?.isDirectory())continue
  if(JSON.stringify(await names(candidate))!==JSON.stringify(weights))continue
  let same=true
  for(const name of files.slice().reverse()){
   const a=join(path,name),b=join(candidate,name)
   const left=await regular(a),right=await regular(b)
   if(!left&&!right)continue
   if(!left||!right||(await lstat(a)).size!==(await lstat(b)).size||await sha(a)!==await sha(b)){same=false;break}
  }
  if(same)found.push(id)
 }
 return found.length===1?found[0]:null
}

export async function makeCard(path,id,template){
 check(validRepo(id)&&template&&!template.custom,'No matching built-in EXO card. Check the exact repository in Technical details.')
 const cfg=await jsonFile(join(path,'config.json')),c=cfg?.text_config||cfg
 const src=await readFile(template.path,'utf8')
 check(src.length<=65536&&!/^trust_remote_code\s*=\s*true/m.test(src),'This template requires manual review in EXO.')
 const value=key=>src.match(new RegExp('^'+key+'\\s*=\\s*"?([\\w./-]+)"?\\s*$','m'))?.[1]
 check(value('model_id')===basename(template.path,'.toml').replace('--','/')&&
   cfg?.model_type&&value('model_type')===cfg.model_type&&value('quantization')===cfg.quantization?.bits+'bit'&&
   +value('n_layers')===c.num_hidden_layers&&+value('hidden_size')===c.hidden_size&&
   +value('num_key_value_heads')===c.num_key_value_heads&&/^tasks\s*=.*"TextGeneration"/m.test(src),
   'No matching text architecture and quantization in this EXO build.')
 let bytes=0
 for(const f of await readdir(path,{withFileTypes:true}))if(f.isFile()&&f.name.endsWith('.safetensors'))bytes+=(await lstat(join(path,f.name))).size
 check(bytes&&/^in_bytes\s*=\s*\d+\s*$/m.test(src),'Invalid EXO storage description.')
 const limit=+value('context_length')
 check(limit>0,'Missing EXO context limit.')
 return src.replace(/^model_id\s*=.*$/m,'model_id = '+JSON.stringify(id))
   .replace(/^in_bytes\s*=.*$/m,'in_bytes = '+bytes)
   .replace(/^context_length\s*=.*$/m,'context_length = '+Math.min(limit,c.max_position_embeddings||limit))
   .replace(/^trust_remote_code\s*=.*\n/gm,'')
   .replace(/^model_id/m,'trust_remote_code = false\nmodel_id')
}

export async function prepareExo(m,row,engines,store){
 const cfg=m.cfg.exo,path=row.path
 check(cfg.shared&&cfg.exe&&row.exo&&!row.data.issue,'Check EXO installation and model files.')
 const problem=await mlxProblem(path)
 check(!problem,problem)
 const home=nodeHome(engines,cfg),cards=await cardIndex(cfg.exe,home)
 m.stage='Identifying model source…'
 const id=row.exo.id||await identify(path,store)
 check(validRepo(id),'Source unknown. Enter the exact publisher/model in Technical details and retry.')
 m.stage='Preparing EXO configuration…'
 const aliases={...cfg.exoAliases}
 if(row.exo.editable)aliases[path]=id
 const entry=(await exoImports(cfg.root,aliases)).get(path)
 check(entry&&!entry.issue&&entry.id===id,entry?.issue||'Refresh the library before preparing EXO.')
 let created,identity
 const prior=cfg.exoAliases
 try{
  if(!cards.has(id)){
   const text=await makeCard(path,id,cards.get(row.exo.suggestion))
   const dir=join(home,'custom_model_cards')
   for(const part of [join(engines,'exo'),join(engines,'exo','Node'),home,dir]){
    await mkdir(part,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST')throw e})
    check((await lstat(part)).isDirectory()&&await realpath(part)===join(await realpath(engines),part.slice(engines.length)),'Invalid EXO node directory.')
   }
   const tmp=join(dir,'.lim-'+randomUUID()),dest=join(dir,fileName(id))
   const f=await open(tmp,'wx',0o600)
   try{
    await f.writeFile(text);identity=await f.stat()
    await link(tmp,dest);created=dest
   }finally{await f.close();await unlink(tmp)}
  }else{
   const content=await readFile(cards.get(id).path,'utf8')
   check(content.match(/^model_id\s*=\s*"([^"]+)"/m)?.[1]===id,'Existing EXO card has a different identity. Check it before continuing.')
  }
  cfg.exoAliases=aliases
  m.save()
  return id
 }catch(err){
  cfg.exoAliases=prior
  if(created){
   const current=await lstat(created).catch(()=>null)
   if(current?.dev===identity.dev&&current.ino===identity.ino)await unlink(created)
  }
  throw err
 }
}
