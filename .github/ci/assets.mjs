import {createHash} from 'node:crypto'
import {setTimeout as wait} from 'node:timers/promises'
import {repo,github} from '../../site/map.mjs'

const semver=/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
export const validTag=t=>/^(lim|worker)-v/.test(t)&&semver.test(t.split('-v')[1])&&t.split('-v').length===2
export const sha=data=>createHash('sha256').update(data).digest('hex')
export function names(plugin,worker){
  if(!semver.test(plugin)||!semver.test(worker))throw Error('Invalid package version')
  return ['local-inference-manager-'+plugin+'.tgz',
    ...['mac-arm64.dmg','linux-amd64.deb','linux-x86_64.AppImage','windows-x64.exe','windows-x64-portable.zip']
      .map(end=>'LIM-Worker-'+worker+'-'+end),'SHA256SUMS']
}
export async function api(path){
  const token=process.env.GITHUB_TOKEN
  const r=await fetch('https://api.github.com/repos/'+repo+path,{
    headers:token?{Authorization:'Bearer '+token}:{},signal:AbortSignal.timeout(20000),redirect:'error'})
  if(!r.ok)throw Error('GitHub API '+path+' returned HTTP '+r.status)
  return r.json()
}
export async function retry(fn,attempts,delay){
  for(let i=1;i<=attempts;i++){
    try{return await fn()}catch(e){
      if(i===attempts)throw e
      console.warn('Attempt '+i+'/'+attempts+' · '+e.message+' · retry in '+delay/1000+'s')
      await wait(delay)
    }
  }
}
export function identify(d){
  const tag=d.tag_name
  if(!validTag(tag)||d.draft||d.prerelease||!d.published_at)throw Error('Expected a published stable LIM release')
  const rows=d.assets
  const plugin=rows.find(a=>a.name.endsWith('.tgz'))?.name.match(/^local-inference-manager-([\d.]+)\.tgz$/)?.[1]
  const worker=rows.find(a=>a.name.endsWith('.dmg'))?.name.match(/^LIM-Worker-([\d.]+)-mac-arm64\.dmg$/)?.[1]
  const files=names(plugin,worker)
  if(tag!=='lim-v'+plugin&&tag!=='worker-v'+worker)throw Error('Package version differs from '+tag)
  const downloads=files.map(name=>{
    const url=github+'/releases/download/'+tag+'/'+name
    const hits=rows.filter(a=>a.name===name)
    const a=hits[0]
    if(hits.length!==1||a.state!=='uploaded'||!(a.size>0)||a.browser_download_url!==url||
       !/^sha256:[a-f0-9]{64}$/.test(a.digest))throw Error('Missing or inconsistent asset '+name)
    return url
  })
  return {tag,plugin,worker,downloads}
}
export async function asset(d,name){
  const file=d.assets.find(a=>a.name===name)
  const url=github+'/releases/download/'+d.tag_name+'/'+name
  if(!validTag(d.tag_name)||file?.browser_download_url!==url||file.size>(name==='SHA256SUMS'?65536:512*1024**2))
    throw Error('Invalid asset metadata for '+name)
  // Never send a repository token to an asset redirect.
  const r=await fetch(url,{signal:AbortSignal.timeout(300000)})
  if(!r.ok)throw Error('HTTP '+r.status+' downloading '+name)
  const data=Buffer.from(await r.arrayBuffer())
  if(file.size!==data.length||file.digest!=='sha256:'+sha(data))throw Error('Digest mismatch for '+name)
  return data
}
export function verifyManifest(d,text){
  const {plugin,worker}=identify(d)
  const pending=new Set(names(plugin,worker).slice(0,6))
  for(const line of text.trim().split(/\r?\n/)){
    const [,digest,name]=line.match(/^([a-f0-9]{64}) [ *](?:\.\/)?([^/\s]+)$/)||[]
    if(!pending.delete(name)||d.assets.find(a=>a.name===name).digest!=='sha256:'+digest)
      throw Error('Unexpected or invalid checksum for '+(name||'entry'))
  }
  if(pending.size)throw Error('Incomplete checksum manifest')
}
export async function verified(d){
  const meta=identify(d)
  verifyManifest(d,(await asset(d,'SHA256SUMS')).toString())
  return meta
}
