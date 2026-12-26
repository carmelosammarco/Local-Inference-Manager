import {createHash} from 'node:crypto'
import {basename,dirname,join,resolve} from 'node:path'
import {lstat,mkdir,readFile,readdir,realpath,rm,stat,utimes,writeFile} from 'node:fs/promises'

const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
async function folder(p,create){
 if(create)await mkdir(p,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST')throw e})
 const s=await lstat(p).catch(e=>{if(e.code!=='ENOENT')throw e})
 if(!s)return false
 if(!s.isDirectory())throw Error('Unsafe cache path. Use a local folder without a link.')
 return true
}
async function location(root,create){
 if(!root)throw Error('Select the oMLX library.')
 const dir=await realpath(root)
 const base=basename(dir)==='Cache'?dir:basename(dir)==='LLMs'?join(dirname(dir),'Cache'):join(dir,'.lim-cache')
 const path=join(base,'LIM-KV')
 if(!await folder(base,create)||!await folder(path,create))return
 const s=await lstat(path)
 if(s.uid!==process.getuid()||(s.mode&0o077))throw Error('Non-private LIM cache. Verify owner and permits.')
 return path
}
async function size(path){
 let n=0
 for(const file of await readdir(path)){
 const p=join(path,file),s=await lstat(p)
 if(s.isDirectory())n+=await size(p)
 else if(s.isFile())n+=s.size
 }
 return n
}
export async function inspectCache(root,id,action='info',days=0){
 if(!id)throw Error('Select a model.')
 const dir=await location(root,false)
 let bytes=0,count=0,removed=0
 if(dir)for(const name of await readdir(dir)){
 if(!/^[a-f0-9]{64}$/.test(name))continue
 const path=join(dir,name),marker=join(path,'.lim-owner')
 if(!(await lstat(path)).isDirectory())continue
 const s=await lstat(marker).catch(()=>null)
 if(!s?.isFile()||s.size!==64||await readFile(marker,'utf8')!==hash([id,name]))continue
 if(action==='purge'||(action==='expire'&&days>0&&Date.now()-s.mtimeMs>=days*86400000)){
 await rm(path,{recursive:true});removed++
 }else if(action==='info'){count++;bytes+=await size(path)}
 }
 return {id,bytes,count,removed}
}
async function fingerprint(file){
 const s=await stat(file)
 return [await realpath(file),s.size,s.mtimeMs,s.ino]
}
export async function persistent(r,m){
 const {cfg,profile:p}=r
 const marks=[]
 for(const file of (await readdir(m.file)).sort()){
 if(/\.(json|safetensors|model|jinja|txt)$/i.test(file))marks.push(await fingerprint(join(m.file,file)))
 }
 const key=hash([m.id,marks,await fingerprint(r.exe),p.ctx,p.compression||'native',p.thinking])
 return ownedPath(r,m,key)
}
async function ownedPath({cfg,profile:p},m,key){
 const dir=await location(cfg.cacheHome||cfg.root,true)
 if(p.expiry)await inspectCache(cfg.cacheHome||cfg.root,m.id,'expire',p.expiry)
 const path=join(dir,key),marker=join(path,'.lim-owner'),owner=hash([m.id,key])
 if(!await folder(path,false)){
 await mkdir(path,{mode:0o700})
 await writeFile(marker,owner,{flag:'wx',mode:0o600})
 }else{
 const parent=await lstat(path)
 if(parent.uid!==process.getuid()||(parent.mode&0o077))throw Error('Non-private cache permissions.')
 const s=await lstat(marker)
 if(!s.isFile()||s.size!==64||await readFile(marker,'utf8')!==owner)throw Error('Cache not recognized.')
 await utimes(marker,new Date(),new Date())
 }
 return path
}
export async function compressionReady(exe){
 const bin=dirname(await realpath(exe)),lib=resolve(bin,'../lib')
 const files=[resolve(bin,'../../src/omlx'),...(await readdir(lib).catch(()=>[])).filter(f=>/^python3\.\d+$/.test(f)).map(f=>join(lib,f,'site-packages/omlx'))]
 for(const dir of files){
 const file=await readFile(join(dir,'model_settings.py'),'utf8').catch(()=>'')
 if(/^SETTINGS_VERSION\s*=\s*4\s*$/m.test(file)&&['turboquant_kv_enabled','turboquant_kv_scheme','affine4','affine8'].every(x=>file.includes(x)))return true
 }
 return false
}
export async function prepare(r,m,args){
 const p=r.profile
 if(p.compression&&p.compression!=='native'){
 const model={turboquant_kv_enabled:true,turboquant_kv_scheme:p.compression,turboquant_kv_bits:Number(p.compression.at(-1))}
 await writeFile(join(r.temp,'model_settings.json'),JSON.stringify({version:4,models:{[m.id]:model}}),{flag:'wx',mode:0o600})
 args.push('--base-path',r.temp)
 }
 if(p.storage==='off')return
 if(p.storage==='persist'||p.ssd)args.push('--paged-ssd-cache-dir',p.storage==='persist'?await persistent(r,m):join(r.temp,'kv'))
}

