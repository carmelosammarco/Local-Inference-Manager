import {join} from 'node:path'
import {mkdirSync,lstatSync,readdirSync,unlinkSync,statfsSync,existsSync} from 'node:fs'
import {spawnSync} from 'node:child_process'

// Each Worker controls its own local storage. No path or delete command is accepted over RPC.
function location(host,create=false){
  let path=host.dir
  for(const name of ['tensor-cache','rpc']){
    path=join(path,name)
    if(!existsSync(path)){
      if(!create)return
      mkdirSync(path,{mode:0o700})
    }
    if(!lstatSync(path).isDirectory())throw Error('Use a regular folder for the Worker cache.')
  }
  return path
}
function files(path){
  return readdirSync(path).filter(x=>/^[a-f0-9]{16}$/.test(x)).map(x=>{
    const file=join(path,x),s=lstatSync(file)
    if(!s.isFile()||s.nlink!==1)throw Error('Unsafe entry in Worker cache. Check the directory.')
    return {file,size:s.size}
  })
}
export function cacheInfo(host){
  if(host.diskReport&&Date.now()-host.diskReport.time<5000)return host.diskReport.info
  try{
    const path=location(host),list=path?files(path):[]
    const info={bytes:list.reduce((n,x)=>n+x.size,0),count:list.length}
    host.diskReport={time:Date.now(),info}
    return info
  }catch{return {error:'Cannot read the tensor cache.'}}
}
export function clearCache(host){
  if(host.server||host.child||host.lease||host.links)throw Error('Stop sharing and inference first.')
  const dir=location(host)
  if(dir)for(const {file} of files(dir))unlinkSync(file)
  host.diskReport=null
}
export function enableCache(host,exe){
  const res=spawnSync(exe,['--help'],{windowsHide:true,encoding:'utf8',timeout:6000})
  const help=(res.stdout||'')+(res.stderr||'')
  if(!help.includes('--cache'))throw Error('This RPC runtime does not advertise --cache. Disable the weight cache or change runtime.')
  const path=location(host,true)
  files(path)
  const fs=statfsSync(path)
  if(fs.bavail*fs.bsize<2*1024**3)throw Error('Free at least 2 GiB or disable the weight cache.')
  host.diskReport=null
  return {LLAMA_CACHE:join(host.dir,'tensor-cache')}
}
