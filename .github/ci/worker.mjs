import {execFileSync} from 'node:child_process'
import {appendFileSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {api,asset,names,verified} from './assets.mjs'
import {repo} from '../../site/map.mjs'

const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim()
export function unchanged(tag){
  const ref='refs/tags/'+tag+'^{commit}'
  const previous=git('rev-parse','--verify',ref)
  git('merge-base','--is-ancestor',previous,'HEAD')
  const files=['worker','.github/workflows/worker.yml','.gitattributes','LICENSE','NOTICE',
    'plugin/drivers/rpc*.js','plugin/drivers/llamacpp.js']
  if(git('diff','--name-only',previous,'HEAD','--',...files))throw Error('Worker, packaging or RPC inputs changed')
  return previous
}
export async function plan(){
  const env=process.env
  if(env.FORCE_BUILD==='true'||env.GITHUB_REPOSITORY!==repo)throw Error('Full build requested or independent fork')
  const release=await api('/releases/latest')
  const {tag,plugin,worker}=await verified(release)
  if(worker!==JSON.parse(readFileSync('worker/package.json')).version)throw Error('Worker version changed')
  const commit=unchanged(tag)
  const runs=await api('/actions/workflows/release.yml/runs?event=push&head_sha='+commit+'&status=success&per_page=100')
  if(!runs.workflow_runs.some(r=>r.head_branch===tag&&r.head_sha===commit&&r.conclusion==='success'&&r.event==='push'))
    throw Error('Cannot confirm a successful release workflow for '+tag)
  const dir='reuse-worker'
  mkdirSync(dir)
  for(const name of names(plugin,worker).slice(1,6)){
    const bytes=await asset(release,name)
    writeFileSync(dir+'/'+name,bytes,{flag:'wx'})
    console.log('Verified',name,bytes.length,'bytes')
  }
  return tag
}
if(import.meta.main){
  let source='',reason=''
  try{source=await plan()}catch(e){reason=e.message.split('\n')[0];console.log('Full Worker build:',reason)}
  const message=source?'Reuse all five verified Worker packages from '+source:'Rebuild Worker on all three platforms. '+reason
  console.log(message)
  appendFileSync(process.env.GITHUB_OUTPUT,'reuse='+Boolean(source)+'\n')
  appendFileSync(process.env.GITHUB_STEP_SUMMARY,'### Worker selection\n'+message+'\n')
}
