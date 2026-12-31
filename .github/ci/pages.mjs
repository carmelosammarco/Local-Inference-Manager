import {appendFileSync,readFileSync,writeFileSync} from 'node:fs'
import {api,retry,verified,validTag} from './assets.mjs'
import {github,base} from '../../site/map.mjs'

export function compare(a,b){
  const y=b.split('.').map(Number)
  return a.split('.').map((x,i)=>Number(x)-y[i]).find(Boolean)||0
}
export function selectTag(latest,requested,history){
  if(!validTag(latest)||!validTag(requested))throw Error('Unexpected release tag')
  const known=history.filter(d=>!d.prerelease&&!d.draft&&d.published_at&&validTag(d.tag_name)).map(d=>d.tag_name)
  if(!known.includes(requested))throw Error('Waiting for '+requested+' in stable releases')
  const [kind,v]=requested.split('-v')
  if(known.some(t=>t.startsWith(kind+'-v')&&compare(t.split('-v')[1],v)>0))
    throw Error('Refusing to replace a newer release with '+requested)
  if(latest!==requested)throw Error('GitHub latest is '+latest+', expected '+requested)
  return requested
}
export async function resolveRelease(expected){
  const latest=await api('/releases/latest')
  const requested=expected||latest.tag_name
  const tag=selectTag(latest.tag_name,requested,await api('/releases?per_page=100'))
  const exact=await api('/releases/tags/'+tag)
  if(exact.id!==latest.id||exact.tag_name!==tag)throw Error('Inconsistent release identity')
  const meta=await verified(exact)
  for(const kind of ['plugin','worker']){
    const source=JSON.parse(readFileSync(new URL('../../'+kind+'/package.json',import.meta.url))).version
    if(expected&&meta[kind]!==source)throw Error('Published '+kind+' differs from main. Check versions before deployment.')
  }
  return meta
}
export function checkLive(meta,html,guide){
  const urls=[...html.matchAll(/href=["']([^"']+)["']/g)].map(m=>m[1])
  for(const href of [...meta.downloads,github+'/releases/tag/'+meta.tag])
    if(!urls.includes(href))throw Error('Homepage still missing '+href)
  if(!html.includes('LIM '+meta.plugin)||!guide.includes(meta.downloads[0]))
    throw Error('Version label or installation guide has not updated')
  for(const page of [html,guide]){
    for(const [,url] of page.matchAll(/href=["']([^"']+)["']/g))
      if(url.startsWith(github+'/releases/download/')&&!meta.downloads.includes(url))
        throw Error('Stale download URL '+url)
  }
}
if(import.meta.main){
  const mode=process.argv[2]
  if(mode==='resolve'){
    const meta=await retry(()=>resolveRelease(process.env.EXPECTED_TAG),6,15000)
    writeFileSync('release-target.json',JSON.stringify(meta))
    console.log('Verified',meta.tag,'Worker',meta.worker)
    if(process.env.GITHUB_OUTPUT)appendFileSync(process.env.GITHUB_OUTPUT,'tag='+meta.tag+'\n')
  }else if(mode==='confirm'){
    const target=JSON.parse(readFileSync('release-target.json'))
    const current=await retry(()=>resolveRelease(),3,5000)
    if(JSON.stringify(target)!==JSON.stringify(current))throw Error('Release changed during build')
  }else if(mode==='verify'){
    const meta=JSON.parse(readFileSync('release-target.json'))
    const root=new URL(process.env.PAGE_URL||base,'https://carmelosammarco.github.io')
    if(!root.pathname.endsWith('/'))root.pathname+='/'
    async function page(path){
      const res=await fetch(new URL(path,root),{headers:{'Cache-Control':'no-cache'},signal:AbortSignal.timeout(15000)})
      if(!res.ok)throw Error('Public site HTTP '+res.status)
      return res.text()
    }
    await retry(async()=>checkLive(meta,...await Promise.all([page(''),page('docs/installation/')])),27,30000)
    console.log('Public download links confirmed for '+meta.tag)
  }else throw Error('Use resolve, confirm or verify')
}
