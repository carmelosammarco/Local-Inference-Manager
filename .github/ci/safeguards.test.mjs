import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {github} from '../../site/map.mjs'
import {names,sha,identify,verifyManifest,retry} from './assets.mjs'
import {selectTag,checkLive} from './pages.mjs'
import {unchanged} from './worker.mjs'
import {validate} from './validate.mjs'

const tag='lim-v1.2.3',files=names('1.2.3','1.0.0')
const release={tag_name:tag,published_at:'2026-01-01',assets:files.map(name=>({
  name,state:'uploaded',size:1,digest:'sha256:'+sha(name),
  browser_download_url:github+'/releases/download/'+tag+'/'+name
}))}
const manifest=files.slice(0,6).map(n=>sha(n)+'  ./'+n).join('\n')
test('allow stable releases with all six digests',()=>verifyManifest(release,manifest))
test('reject incomplete or altered manifests',()=>{
  assert.throws(()=>verifyManifest(release,manifest.split('\n')[0]))
  assert.throws(()=>verifyManifest(release,manifest.replace(/^./,'x')))
})
test('reject unpublished and incomplete releases',()=>{
  for(const delta of [{draft:true},{prerelease:true},{assets:release.assets.slice(1)},{tag_name:'lim-v2.0.0'}])
    assert.throws(()=>identify({...release,...delta}))
})
test('reject stale latest and superseded releases',()=>{
  assert.equal(selectTag(tag,tag,[release]),tag)
  assert.throws(()=>selectTag('lim-v1.2.2',tag,[release]))
  assert.throws(()=>selectTag(tag,tag,[release,{...release,tag_name:'lim-v1.2.10'}]))
})
test('catch stale homepage or guide',()=>{
  const meta=identify(release)
  const html='LIM 1.2.3 '+[...meta.downloads,github+'/releases/tag/'+tag].map(url=>'<a href="'+url+'">').join('')
  checkLive(meta,html,html)
  assert.throws(()=>checkLive(meta,html,''))
  assert.throws(()=>checkLive(meta,html.replace(tag,'lim-v1.2.2'),html))
})
test('retry transient failures with a hard limit',async()=>{
  let n=0
  const attempt=()=>{if(++n<2)throw Error('fixture');return n}
  assert.equal(await retry(attempt,2,1),2)
  n=0
  await assert.rejects(retry(attempt,1,1))
  assert.equal(n,1)
})
function temp(t){
  const dir=mkdtempSync(join(tmpdir(),'lim-ci-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}
test('require an ancestor with unchanged Worker and RPC files',t=>{
  const dir=temp(t)
  const git=(...args)=>execFileSync('git',['-c','user.name=Fixture','-c','user.email=test@example.invalid','-c','commit.gpgsign=false',...args],{cwd:dir})
  git('init','-q')
  mkdirSync(join(dir,'plugin/drivers'),{recursive:true})
  const commit=file=>{
    writeFileSync(join(dir,file),'sample')
    git('add','.')
    git('commit','-qm',file)
  }
  commit('README.md')
  git('tag',tag)
  commit('plugin/other.js')
  const cwd=process.cwd()
  try{
    process.chdir(dir)
    assert.ok(unchanged(tag))
    commit('plugin/drivers/rpc.js')
    assert.throws(()=>unchanged(tag),/inputs changed/)
    git('tag','lim-v1.2.4')
    mkdirSync('worker')
    commit('worker/Cargo.lock')
    assert.throws(()=>unchanged('lim-v1.2.4'),/inputs changed/)
  }finally{process.chdir(cwd)}
})
test('reject missing, duplicate or mislabeled artifacts',t=>{
  const root=temp(t),dir=join(root,'artifacts')
  mkdirSync(dir)
  assert.throws(()=>validate(dir,join(root,'empty'),'1.2.3','1.0.0'),/Missing/)
  mkdirSync(join(dir,'more'))
  for(const p of [dir,join(dir,'more')])writeFileSync(join(p,files[1]),'bytes')
  assert.throws(()=>validate(dir,join(root,'dup'),'1.2.3','1.0.0'),/Duplicate/)
  mkdirSync(join(root,'package'))
  writeFileSync(join(root,'package/package.json'),'{}')
  execFileSync('tar',['-czf',join(dir,files[0]),'package/package.json'],{cwd:root})
  assert.throws(()=>validate(dir,join(root,'invalid'),'1.2.3','1.0.0'),/manifest/)
})

test('reuse the entire Worker set only after provenance and byte checks',async t=>{
  const {plan}=await import('./worker.mjs')
  const {repo}=await import('../../site/map.mjs')
  const dir=temp(t),cwd=process.cwd()
  const run=(...args)=>execFileSync('git',['-c','user.name=Fixture','-c','user.email=test@example.invalid','-c','commit.gpgsign=false',...args],{cwd:dir,encoding:'utf8'}).trim()
  mkdirSync(join(dir,'worker'))
  writeFileSync(join(dir,'worker/package.json'),'{"version":"1.0.0"}')
  run('init','-q')
  run('add','worker')
  run('commit','-qm','worker')
  run('tag',tag)
  const commit=run('rev-parse','HEAD')
  const data={...release,assets:release.assets.map(a=>{
    const value=a.name==='SHA256SUMS'?manifest:a.name
    return {...a,size:value.length,digest:'sha256:'+sha(value)}
  })}
  let corrupt=true
  t.mock.method(globalThis,'fetch',async url=>{
    if(url.endsWith('/releases/latest'))return Response.json(data)
    if(url.includes('/actions/workflows/'))return Response.json({workflow_runs:[
      {head_sha:commit,head_branch:tag,event:'push',conclusion:'success'}
    ]})
    const name=url.split('/').pop()
    return new Response(name==='SHA256SUMS'?manifest:corrupt?'wrong':name)
  })
  const oldEnv=process.env
  try{
    process.chdir(dir)
    process.env={...oldEnv,GITHUB_REPOSITORY:repo,FORCE_BUILD:'true'}
    await assert.rejects(plan(),/Full build/)
    process.env.FORCE_BUILD='false'
    await assert.rejects(plan(),/Digest mismatch/)
    rmSync('reuse-worker',{recursive:true})
    corrupt=false
    assert.equal(await plan(),tag)
    const {readdirSync}=await import('node:fs')
    assert.deepEqual(readdirSync('reuse-worker').sort(),files.slice(1,6).sort())
  }finally{process.chdir(cwd);process.env=oldEnv}
})
