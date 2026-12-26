import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,readFileSync,writeFileSync,existsSync,symlinkSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {execFileSync} from 'node:child_process'
import {Engine} from '../engine.js'
import {Manager,profileFlags} from '../manager.js'
import {connect,prune} from '../drivers/control.js'
import {acquire,origin,workspace} from '../drivers/install.js'
import {budget,sampleInput} from '../local-wire.js'
function dir(t){
 const base=mkdtempSync(join(tmpdir(),'lim440-'))
 t.after(()=>rmSync(base,{recursive:true,force:true}))
 return base
}
function fixture(t){
 const file=join(dir(t),'config.json')
 const providers={},records=new Map()
 const section={ns:'llm-pi-ai',value:{providers},revision:1}
 const ctx={
  llm:{listConfigurableProviders:()=>Object.keys(providers).map(provider=>({provider,settingsPath:['providers',provider],settingsNs:section.ns}))},
  settings:{describe:()=>[section],mutate(ns,ops,rev){
   assert.equal(ns,section.ns);assert.equal(rev,section.revision++)
   for(const {path,value} of ops)path.slice(0,-1).reduce((a,k)=>a[k],section.value)[path.at(-1)]=value
  }},
  get:()=>({readRecord:k=>records.get(k),modifyRecord:async(k,f)=>records.set(k,await f(records.get(k)))})
 }
 const m=new Manager(new Engine({file}),()=>ctx)
 return {m,providers,records,section,file}
}
const keys=['colibri','llamacpp','omlx','ollama','unsloth','lmstudio']
for(const key of keys){
 test('4.4.0 · '+key+' link, idempotency, opt-out, repair and stale revision',async t=>{
  const {m,providers,records,section}=fixture(t)
  const r=m.runs[key]||m.engine, p=key+'-local'
  r.models=[]
  await connect(m,key)
  assert.deepEqual(providers,{})
  r.models=[{id:'one'}]
  m.startEngine=async()=>{}
  await m.activate(key,'one')
  assert.equal(providers[p]?.models[0].id,'one',m.linkErrors?.[key])
  assert.equal(records.get('llm-pi-ai/'+p).key,'local-only')
  await connect(m,key)
  assert.equal(section.revision,2)
  await m.command({key,action:'connection',link:true,sync:false})
  r.models.push({id:'two'})
  await connect(m,key)
  assert.equal(providers[p].models.length,1)
  await m.command({key,action:'connection',link:true,sync:true})
  records.clear()
  await connect(m,key)
  assert.equal(records.size,1)
  assert.equal(providers[p].models.length,2)
  m.readCatalog=async()=>{}
  if(m.runs[key])Object.defineProperties(r,{alive:{value:true},ready:{value:true}})
  r.models.shift()
  const plan={revision:section.revision,confirm:true,ids:['one']}
  await assert.rejects(prune(m,key,{...plan,revision:0}),/Modified/)
  await assert.rejects(prune(m,key,{...plan,ids:['two']}),/changed/)
  await prune(m,key,plan)
  assert.deepEqual(providers[p].models.map(x=>x.id),['two'])
  providers.alias={...providers[p]}
  await connect(m,key)
  assert.match(m.linkErrors[key],/provider/)
 })
 test('4.4.0 · '+key+' model and turn isolation, persistence',async t=>{
  const {m,file}=fixture(t)
  const r=m.runs[key]||m.engine
  r.models=[{id:'A'},{id:'B'}]
  r.id='A'
  m.active=key
  await m.command({action:'policy',key,id:'A',profile:'files',strategy:'auto'})
  const saved=m.policy(key,'A')
  assert.equal(saved.tools.write,true)
  assert.equal(m.policy(key,'B').scope,'engine')
  assert.equal(m.policy(keys[(keys.indexOf(key)+1)%6],'A').scope,'engine')
  const quick=(scope,expected)=>m.command({action:'quick',scope,id:'A',key,sessionId:'chat',profile:'chat',expected})
  await quick('turn',saved.tools)
  assert.equal(m.policy(key,'A','chat').tools.read,false)
  assert.equal(m.policy(key,'A','other').tools.read,true)
  m.clearTemporary('chat')
  assert.deepEqual(m.policy(key,'A','chat'),saved)
  await quick('session',saved.tools)
  m.clearTemporary('chat')
  assert.equal(m.policy(key,'A','chat').scope,'session')
  m.clearTemporary('chat',true)
  assert.deepEqual(new Manager(new Engine({file})).policy(key,'A','chat'),saved)
  await m.command({action:'policy',key,id:'A',profile:'inherit',strategy:'inherit'})
  assert.equal(m.policy(key,'A').scope,'engine')
 })
}
function zip(dir,names){
 const archive=join(dir,'test.zip')
 execFileSync('python3',['-IB','-c','import zipfile,sys\nwith zipfile.ZipFile(sys.argv[1],"w") as z:\n for n in sys.argv[2:]:z.writestr(n,"ok")',archive,...names])
 return archive
}
for(const [key,files] of Object.entries({colibri:['c/coli','c/family_registry.py','c/Makefile'],llamacpp:['ggml/CMakeLists.txt','CMakeLists.txt','tools/server/src'],omlx:['Makefile','pyproject.toml','omlx/cli.py']})){
 test('4.4.0 · '+key+' ZIP install and side by side update',async t=>{
  const base=dir(t),target=await workspace(base,true)
  assert.equal(target,await workspace(target,true))
  const archive=zip(base,[...files,'LLMs/test','Builds/test'].map(x=>'src/'+x))
  const install=()=>acquire(key,{method:'local',archive},target,new AbortController().signal,()=>{})
  const first=await install()
  assert.deepEqual(readdirSync(first.root),[])
  writeFileSync(join(first.root,'saved'),'ok')
  const second=await install()
  assert.notEqual(first.source,second.source)
  assert.equal(first.root,second.root)
  assert.equal(readFileSync(join(second.root,'saved'),'utf8'),'ok')
  assert.ok(existsSync(join(first.source,files[0])))
 })
}
test('4.4.0 · reject invalid source, traversal, symlinks and cancelled downloads',async t=>{
 const base=dir(t)
 for(const key of keys.slice(3))assert.throws(()=>origin(key))
 assert.throws(()=>origin('omlx','example.org/p/other'))
 assert.throws(()=>origin('omlx','','../bad'))
 symlinkSync(base,join(base,'LIM'))
 await assert.rejects(workspace(base,true))
 const archive=zip(base,['root/../../unsafe'])
 const attempt=signal=>acquire('colibri',{method:'local',archive},base,signal,()=>{})
 await assert.rejects(attempt(new AbortController().signal),/ZIP/)
 await assert.rejects(attempt(AbortSignal.abort()))
 assert.deepEqual(readdirSync(base).sort(),['LIM','test.zip'])
})
test('4.4.0 · adaptive budget requires comparable samples, respects caps and excludes text',()=>{
 const r={profile:{ctx:4000}}, b={model:'A',messages:[{content:'private'.repeat(250)}]}
 const initial=budget(r,b)
 for(let i=0;i<2;i++)sampleInput(r,b,940)
 assert.equal(budget(r,b),initial)
 sampleInput(r,b,960)
 assert.ok(budget(r,b)<initial)
 assert.equal(budget(r,{...b,max_tokens:50}),50)
 assert.equal(budget(r,{...b,model:'B'}),initial)
 assert.ok(!JSON.stringify(r.estimator).includes('private'))
})
