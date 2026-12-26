import {lstat,mkdir,readdir,rm,statfs,realpath} from 'node:fs/promises'
import {join,dirname,isAbsolute,resolve} from 'node:path'
import {totalmem} from 'node:os'
const GiB=2**30
export function quota(profile,free,ram=totalmem()){
  const mode=profile.prefixMode??(profile.diskGiB==null?'auto':profile.diskGiB?'custom':'off')
  if(mode==='off')return 0
  if(mode==='custom'){
    if(!Number.isInteger(profile.diskGiB)||profile.diskGiB<1||profile.diskGiB>512)throw Error('Choose a prefix quota from 1 to 512 GiB.')
    return profile.diskGiB
  }
  const target=ram>=64*GiB?4:ram>=32*GiB?2:1
  return Math.min(target,Math.max(0,Math.floor((free||0)/GiB)-10))
}
async function directory(r,id,create){
  if(!/^(gguf|mlx)-[\w.-]+-[a-f0-9]{8}$/.test(id)||!r.models.some(m=>m.id===id))throw Error('Select a catalog model first.')
  const base=r.cfg.cacheHome||join(dirname(r.exe),'Cache')
  if(!isAbsolute(base)||resolve(base)==='/')throw Error('Check the Splash cache path.')
  for(const path of [base,join(base,'prefix'),join(base,'prefix',id)]){
    if(create)await mkdir(path,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST')throw e})
    const s=await lstat(path).catch(e=>{if(e.code!=='ENOENT')throw e})
    if(!s)return null
    if(!s.isDirectory())throw Error('The cache path must contain real folders only.')
  }
  return join(base,'prefix',id)
}
async function usage(dir){
  if(!dir)return 0
  let bytes=0
  for(const item of await readdir(dir,{withFileTypes:true})){
    const path=join(dir,item.name)
    if(item.isDirectory())bytes+=await usage(path)
    else if(item.isFile())bytes+=(await lstat(path)).size
  }
  return bytes
}
export async function inspectCache(r,id,profile,start=false){
  const base=r.cfg.cacheHome||join(dirname(r.exe),'Cache')
  const fs=await statfs(base).catch(()=>statfs(dirname(base)).catch(()=>null))
  const limit=quota(profile,fs?.bavail*fs?.bsize)
  if(start&&!limit)return {limit}
  const dir=await directory(r,id,start)
  return {limit,bytes:start?undefined:await usage(dir)}
}
export async function clearCache(r,id){
  if(r.alive||r.child||r.ready)throw Error('Stop Splash first.')
  const dir=await directory(r,id,false)
  if(!dir)return
  if(await realpath(dir)!==join(await realpath(dirname(dirname(dir))),'prefix',id))throw Error('Cache location changed. Check the folder.')
  await rm(dir,{recursive:true})
}
