import { mkdir, mkdtemp, writeFile, rm, rename, realpath, readdir, lstat, statfs } from 'node:fs/promises'
import { join, basename, isAbsolute } from 'node:path'
import { existsSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { exoTools, sourceRoot, run, pythonFor } from './source.js'
import { findExe, folder } from '../runtime.js'

export const repos = Object.freeze({ colibri:'JustVugg/colibri', llamacpp:'ggml-org/llama.cpp', omlx:'jundot/omlx', exo:'exo-explore/exo', splash:'incoai/splash' })
const requireValue = (ok,msg)=>{if(!ok) throw Error(msg)}
export function origin(k, repo, ref='HEAD'){
  requireValue(Object.hasOwn(repos,k),'Engine not installable from sources.')
  const name=(repo||repos[k]).trim().replace(/^https:\/\/github\.com\//,'').replace(/\/$/,'').replace(/\.git$/,'')
  requireValue(/^[A-Za-z0-9][\w.-]{0,99}\/[A-Za-z0-9][\w.-]{0,99}$/.test(name),'Use owner/project on GitHub.')
  requireValue(/^[\w][\w.\/-]{0,180}$/.test(ref)&&!ref.includes('..')&&!ref.includes('//'),'Invalid branch, tag or commit.')
  return {repo:name,ref}
}
export async function workspace(path,create){
  requireValue(typeof path==='string' && isAbsolute(path)&&folder(path),'Select an existing folder.')
  const parent=await realpath(path)
  if(!create||basename(parent)==='LIM')return parent
  const root=join(parent,'LIM')
  await mkdir(root,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST')throw e})
  requireValue((await lstat(root)).isDirectory(),'LIM must be a real folder.')
  return root
}
export async function scaffold(base,paths){
  if(paths?.models){await workspace(paths.models,false);base=await workspace(paths.engines,false)}
  for(const name of ['colibri','llama.cpp','omlx','exo','splash']){
    const home=await sub(base,name)
    await prepareHome(home,paths?.models)
    await sub(home,'Sources')
  }
}
export async function prepareHome(home,models){
  requireValue((await lstat(home)).isDirectory(),'Invalid engine folder or link.')
  const root=models||await sub(home,'LLMs'),output=await sub(home,'Builds')
  await sub(home,'Cache')
  return {root,output}
}
async function sub(parent,name){
  const dir=join(parent,name)
  await mkdir(dir,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST')throw e})
  requireValue((await lstat(dir)).isDirectory(),'Invalid folder or link: '+name)
  return dir
}
async function get(url,signal){
  const res=await fetch(url,{headers:{'User-Agent':'Local-Inference-Manager'},redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(120000)])})
  if(!res.ok)throw Error('GitHub HTTP '+res.status+' · verification of version, network or required limit.')
  return res
}
export async function revision(k,x,signal,details){
  const {repo,ref}=origin(k,x.repo,x.ref||'HEAD')
  if(!details&&/^[a-f0-9]{40}$/i.test(ref))return ref.toLowerCase()
  const {sha,commit}=await (await get('https://api.github.com/repos/'+repo+'/commits/'+encodeURIComponent(ref),signal)).json()
  if(details){
    details.published=Date.parse(commit?.committer?.date)||null
    details.summary=String(commit?.message||'').split('\n')[0].slice(0,120)
  }
  requireValue(/^[a-f0-9]{40}$/.test(sha),'Commit not verified.')
  return sha
}
export async function prerequisites(k,dir,x,signal){
  const checks=[]
  const probe=async(label,fn)=>{
    try{await fn();checks.push('✓ '+label)}catch(e){signal.throwIfAborted();checks.push('× '+label+' · '+e.message.slice(0,115))}
  }
  await probe('Apple Silicon',()=>requireValue(process.platform==='darwin'&&process.arch==='arm64','Required macOS arm64'))
  await probe('Xcode Command Line Tools',()=>run('/usr/bin/xcrun',['--find','clang'],dir,signal,{},7000))
  if(k!=='llamacpp'||!findExe({exe:'cmake'})||x.method!=='git')
    await probe('Python',()=>pythonFor(k,{},signal))
  if(k==='exo')await probe('EXO · uv and Node.js with npm',async()=>{
    const available=await exoTools(dir,signal,join(dir,'exo'),false,x.privateRust===true)
    checks.push(available?'✓ Rust available':'Rust will be prepared in Tools for build.')
  })
  if(k==='exo'||k==='omlx'||x.method==='git')
    await probe('Git',()=>run('/usr/bin/git',['--version'],dir,signal,{},7000))
  if(k==='splash'||k==='omlx'&&!x.basic)
    await probe('Metal Toolchain',()=>run('/usr/bin/xcrun',['metal','--version'],dir,signal,{},10000))
  const fs=await statfs(dir)
  checks.push('Available space · '+Math.floor(fs.bavail*fs.bsize/2**30)+' GiB')
  return checks
}
// Never extract over an existing checkout, model library or build.
const unzip=String.raw`import sys,zipfile,stat,pathlib,shutil,hashlib
file,root=sys.argv[1:]
h=hashlib.sha256()
with open(file,'rb') as src:
 for b in iter(lambda:src.read(1048576),b''): h.update(b)
with zipfile.ZipFile(file) as z:
 rows=z.infolist()
 if len(rows)>80000 or sum(x.file_size for x in rows)>2147483648:raise ValueError("Archive too large")
 bases=set(x.filename.split('/')[0] for x in rows if '/' in x.filename)
 strip=len(bases)==1 and bases!={'c'} and all('/' in x.filename for x in rows)
 for f in rows:
  parts=f.filename.rstrip('/').split('/')
  if any(s in ('','.','..') or '\\' in s or s.lower()=='.git' for s in parts):raise ValueError("Invalid ZIP path")
  if strip:parts=parts[1:]
  if not parts or parts[0].lower() in ('llms','builds','__macosx','.lim-source.json'):continue
  mode=f.external_attr>>16
  if stat.S_ISLNK(mode):continue
  dest=pathlib.Path(root,*parts)
  if f.is_dir():dest.mkdir(parents=True,exist_ok=True);continue
  dest.parent.mkdir(parents=True,exist_ok=True)
  with z.open(f) as src,dest.open('xb') as out:shutil.copyfileobj(src,out)
  dest.chmod(0o700 if mode&0o111 else 0o600)
print(h.hexdigest())`
export async function acquire(k,x,parent,signal,stage,paths){
  const {repo,ref}=origin(k,x.repo,x.ref||'HEAD')
  const base=await workspace(paths?.engines||parent,false)
  const home=join(base,k==='llamacpp'?'llama.cpp':k)
  // The downloaded tree is never the engine home. Validate before creating anything.
  const current=await lstat(home).catch(e=>{if(e.code!=='ENOENT')throw e})
  requireValue(!current||current.isDirectory(),'Invalid project folder.')
  const tmp=await mkdtemp(join(base,'.lim-'))
  let sha='',hash='',method=x.method||'auto'
  const tree=join(tmp,'source')
  try{
    if(method==='local'){
      requireValue(isAbsolute(x.archive||'')&&(await lstat(x.archive)).isFile(),'Choose a local ZIP archive.')
      requireValue((await lstat(x.archive)).size<=512*1024**2,'ZIP too big.')
    }else{
      requireValue(['auto','git','zip'].includes(method),'Invalid method.')
      stage('Version resolution · '+repo)
      try{sha=await revision(k,x,signal)}catch(e){
        signal.throwIfAborted()
        if(method==='zip')throw e
        method='git'
      }
    }
    const archive=method==='local'?x.archive:join(tmp,'source.zip')
    if(method!=='git'&&method!=='local'){
      try{
        stage('ZIP download · '+repo)
        const res=await get('https://codeload.github.com/'+repo+'/zip/'+sha,signal)
        let bytes=0
        async function* chunks(){
          for await(const buf of res.body){
            bytes+=buf.length
            requireValue(bytes<=512*1024**2,'ZIP too big.')
            stage('Download · '+Math.ceil(bytes/1048576)+' MiB')
            yield buf
          }
        }
        await writeFile(archive,chunks(),{flag:'wx',signal})
        method='zip'
      }catch(e){signal.throwIfAborted();if(method!=='auto')throw e;method='git'}
    }
    if(method==='git'){
      stage('Git · '+repo)
      const git=(args)=>run('/usr/bin/git',['-c','core.hooksPath=/dev/null','-c','http.followRedirects=false',...args],tree,signal,{GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1'})
      await mkdir(tree)
      await git(['init','-q'])
      await git(['remote','add','origin','https://github.com/'+repo+'.git'])
      await git(['fetch','--depth=1','origin',sha||ref])
      await git(['checkout','--detach','FETCH_HEAD'])
      const actual=await git(['rev-parse','HEAD'])
      requireValue(/^[a-f0-9]{40}$/.test(actual)&&(!sha||actual===sha),'Commit Git different from the one requested.')
      sha=actual
    }else{
      stage('ZIP verification and extraction')
      await mkdir(tree)
      hash=await run(await pythonFor(k==='splash'?'splash':'colibri',{},signal),['-IB','-c',unzip,archive,tree],tmp,signal)
    }
    signal.throwIfAborted()
    sourceRoot(k,tree)
    const meta={repo:method==='local'?'Local ZIP':repo,ref,sha,hash,method,date:new Date().toISOString()}
    await writeFile(join(tree,'.lim-source.json'),JSON.stringify(meta),{flag:'wx'})
    for(const n of ['Builds','LLMs'])requireValue(!existsSync(join(tree,n)),'Reserved directory in the project.')
    signal.throwIfAborted()
    await sub(base,basename(home))
    const primary=join(home,'Sources')
    const info=await lstat(primary).catch(e=>{if(e.code!=='ENOENT')throw e})
    requireValue(!info||info.isDirectory(),'Sources must be a real folder.')
    const {root,output}=await prepareHome(home,paths?.models)
    let source=primary
    const entries=info?await readdir(primary):[]
    // An empty directory can be replaced atomically by rename on macOS.
    // Finder may leave only its own metadata after the user emptied Sources.
    if(entries.length===1&&entries[0]==='.DS_Store'&&(await lstat(join(primary,'.DS_Store'))).isFile()){
      signal.throwIfAborted()
      const metadata=join(primary,'.DS_Store')
      if(!existsSync(join(tree,'.DS_Store'))){
        await rename(metadata,join(tree,'.DS_Store'))
        try{await rename(tree,primary)}catch(error){
          if(!existsSync(metadata))await rename(join(tree,'.DS_Store'),metadata)
          throw error
        }
        return {source,root,output,...meta}
      }
    }
    if(entries.length){
      // Never overwrite an existing revision.
      const versions=await sub(primary,'Versions')
      source=join(versions,(sha||hash).slice(0,12)+'-'+randomUUID().slice(0,6))
    }
    signal.throwIfAborted()
    if(source!==primary)requireValue(!existsSync(source),'Destination already present.')
    await rename(tree,source)
    return {source,root,output,...meta}
  }finally{await rm(tmp,{recursive:true,force:true})}
}
