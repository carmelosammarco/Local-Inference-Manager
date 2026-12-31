import test from 'node:test'
import assert from 'node:assert/strict'
import {prefix} from '../cache.js'
import {delivered,delivery} from '../health.js'
import {generate} from '../local-wire.js'
const session='f'.repeat(32)
test('a duplicate or ambiguous previous tool set cannot replace the next tool',()=>{
 const e={cfg:{cacheAffinity:true},modeKey:'test'}
 function run(names){
   const body={messages:[],tools:names.map(name=>({function:{name}}))}
   prefix(e,{body,sessionKey:session,marked:true,path:'/v1/chat/completions'})
   return body.tools.map(t=>t.function.name)
 }
 run(['Read','Read'])
 assert.deepEqual(run(['Read','Write']),['Read','Write'])
 assert.deepEqual(run(['Write','Read']),['Read','Write'])
})
test('Splash first-call disk evidence survives the chat boundary without inferring other sources',()=>{
 const e={}
 for(const [a,expected] of [[100,'SSD restore · 100 prefix tokens'],[101,'Reuse · source unknown'],[0,'Reuse · source unknown']]){
   delivered(e,session,'model',{}, {cached:100,input:120,fromDisk:a})
   assert.equal(delivery(e,session,'model').source,expected)
 }
})
test('truncated stream preserves partial text without an extra inference',async t=>{
 let calls=0,text=''
 t.mock.method(globalThis,'fetch',async()=>{calls++;return new Response('data: {"choices":[{"delta":{"content":"partial"}}]}\n\n')})
 await assert.rejects(generate({key:'splash',profile:{ctx:8192,continuation:true},driver:{chat:(_,body)=>({body,path:'/chat'})}},{model:'a',messages:[{role:'user',content:'x'}]},new AbortController().signal,d=>text+=d.content),/interrupted/)
 assert.equal(calls,1)
 assert.equal(text,'partial')
})
import {sampleInput,budget} from '../core/budget.js'
import {updater} from '../updates.js'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
test('input statistics isolate structured turns and ignore media',()=>{
 const r={profile:{ctx:8192}},b={model:'example',messages:[{content:'private'.repeat(250)}]}
 const code={...b,messages:[{content:'{ return x; }'.repeat(140)}]}
 const before=budget(r,code)
 for(let i=0;i<5;i++)sampleInput(r,b,940)
 sampleInput(r,{...b,messages:[{content:[{type:'image_url'}]}]},300,600)
 assert.equal(budget(r,code),before)
 assert.equal(r.estimator.ratios.length,5)
})
test('dashboard acknowledgement applies only to the installed version',t=>{
 for(const version of ['6.3.0','6.2.1']){
  const dir=mkdtempSync(join(tmpdir(),'lim-ready-'))
  const u=updater({dir,version:'6.3.0',busy:()=>false,detect:()=>({})})
  t.after(()=>{u.stop();rmSync(dir,{recursive:true,force:true})})
  writeFileSync(join(dir,'result.json'),JSON.stringify({result:'installed',id:'case',version}))
  u.start()
  assert.equal(u.status().ready,false)
  u.confirmReady()
  assert.equal(u.status().ready,version==='6.3.0')
 }
})
import {tokenEvidence} from '../health.js'
import {pruneHistory} from '../core/recovery-store.js'
import {mkdirSync,existsSync,realpathSync} from 'node:fs'
import {hash} from '../update-install.mjs'
test('a continuation cannot inflate the confirmed disk restore',()=>{
 assert.equal(tokenEvidence({input:200,initialInput:60,cached:120,fromDisk:80}).fromDisk,undefined)
 assert.equal(tokenEvidence({input:200,cached:1.5}).cached,undefined)
 assert.equal(tokenEvidence({input:200,cached:0}).cached,0)
})
test('recovery cleanup requires confirmed identity, exact archives and no profile references',t=>{
 const dir=mkdtempSync(join(realpathSync(tmpdir()),'lim-history-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const profile=join(dir,'profiles','desktop'),name='@local/local-inference-manager',root=join(profile,'node_modules',name)
 mkdirSync(root,{recursive:true})
 writeFileSync(join(root,'package.json'),JSON.stringify({name,version:'6.3.0'}))
 writeFileSync(join(profile,'package.json'),JSON.stringify({dependencies:{[name]:'file:release-locked/test.tgz'},dsh:{profile:{bundles:[name]}}}))
 for(const f of ['pnpm-lock.yaml','pnpm-workspace.yaml','cordis.patch.yml'])writeFileSync(join(profile,f),'')
 for(const id of ['latest','oldest','locked','edited']){
   const folder=join(dir,'release-'+id)
   mkdirSync(folder)
   const files=(id==='latest'?['6.2.1','6.3.0']:['6.2.0','6.2.1']).map(version=>{
     writeFileSync(join(folder,'local-inference-manager-'+version+'.tgz'),id==='edited'?'modified':version)
     return {version,digest:hash(version)}
   })
   writeFileSync(join(folder,'lim-installed.json'),JSON.stringify({profile,id,time:id==='latest'?2:1,files}))
 }
 assert.equal(pruneHistory(dir,root,'6.3.0','unknown'),0)
 assert.equal(pruneHistory(dir,root,'6.3.0','latest'),1)
 for(const id of ['latest','locked','edited'])assert.ok(existsSync(join(dir,'release-'+id)))
 assert.equal(existsSync(join(dir,'release-oldest')),false)
})

test('automatic one-token clamp can recover a short fragment once, preserving manual and structured limits',async t=>{
  const sent=[]
  t.mock.method(globalThis,'fetch',async(_,opts)=>{
    sent.push(JSON.parse(opts.body))
    const first=sent.length===1
    const frame={choices:[{delta:{content:first?'COR':'CORAL-73'},finish_reason:first?'length':'stop'}],
      usage:{prompt_tokens:3021,completion_tokens:first?1:3}}
    return new Response('data: '+JSON.stringify(frame)+'\n\ndata: [DONE]\n\n')
  })
  const r={key:'splash',profile:{ctx:8192,continuation:true},driver:{chat:(_,body)=>({body,path:'/chat'})}}
  const body={model:'local',messages:[{role:'user',content:'x'.repeat(8100)}],max_completion_tokens:1}
  let text=''
  const run=(extra={},policy={auto:true})=>generate(r,{...body,...extra},undefined,d=>text+=d.content,false,policy)
  const result=await run()
  assert.equal(result.calls,2)
  assert.equal(text,'CORAL-73')
  assert.equal(sent[0].max_tokens,budget(r,{...body,max_completion_tokens:undefined}))
  assert.deepEqual(sent[1].messages,sent[0].messages)
  assert.equal(body.max_completion_tokens,1)
  for(const [extra,policy] of [[{},{auto:false}],[{},{auto:true,cap:1}],[{tools:[{}]}],[{response_format:{type:'json_object'}}],[{max_tokens:5}]]){
    await run(extra,policy)
    assert.equal(sent.at(-1).max_tokens,1)
  }
  r.profile.continuation=false
  await run()
  assert.ok(sent.at(-1).max_tokens>32)
  r.profile.max=1
  await run()
  assert.equal(sent.at(-1).max_tokens,1)
  await assert.rejects(run({messages:[{role:'user',content:'x'.repeat(24000)}]}),/almost full/)
})

test('one-token replay never splices a different answer or starts a third request',async t=>{
  let calls=0,text=''
  t.mock.method(globalThis,'fetch',async()=>{
    const frame={choices:[{delta:{content:++calls===1?'COR':'BLUE'},finish_reason:'length'}],
      usage:{prompt_tokens:3021,completion_tokens:1}}
    return new Response('data: '+JSON.stringify(frame)+'\n\ndata: [DONE]\n\n')
  })
  const r={key:'llamacpp',profile:{ctx:8192,continuation:true},driver:{chat:(_,body)=>({body,path:'/chat'})}}
  const result=await generate(r,{messages:[{role:'user',content:'Code?'}],max_tokens:1},undefined,d=>text+=d.content,false,{auto:true})
  assert.equal(calls,2)
  assert.equal(text,'COR')
  assert.equal(result.reason,'length')
})

test('dashboard handoff distinguishes loaded state from the selected next turn',async()=>{
  const {runInNewContext}=await import('node:vm')
  const {readFileSync}=await import('node:fs')
  const ui=readFileSync(new URL('../client.js',import.meta.url),'utf8')
  const code=ui.slice(ui.indexOf('const modelLabel = modelPending'),ui.indexOf('const status = (id) =>'))+'\nmodelLabel'
  const state={modelPending:false,current:{id:'local'},preview:null,awaitingTurn:false,chosenId:null,
    ready:true,mismatch:true,captionModel:'Local',paused:false,fault:null}
  assert.equal(runInNewContext(code,{...state}),'Loaded · Local')
  assert.equal(runInNewContext(code,{...state,ready:false,fault:'failed'}),'Choose model')
  assert.equal(runInNewContext(code,{...state,awaitingTurn:true,chosenId:'local'}),'Next turn · Local')
})
