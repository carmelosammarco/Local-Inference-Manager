import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,symlinkSync,rmSync,realpathSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {Manager} from '../manager.js'
import {Engine} from '../engine.js'
import {localKeys,project} from '../drivers/readiness.js'
import {scanLibrary,verified,bindLibrary} from '../drivers/library.js'
import {catalog as gg} from '../drivers/llamacpp.js'
import {catalog as mlx} from '../drivers/omlx.js'
import {activate} from '../drivers/exo.js'
const file=(p,v='test')=>{mkdirSync(dirname(p),{recursive:true});writeFileSync(p,v)}
async function setup(t){
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'lim600-')))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const load=()=>new Manager(new Engine({file:join(dir,'settings.json')}))
 const m=load(),base=join(dir,'LIM'),root=join(base,'LLMs')
 await m.command({action:'workspace',key:'colibri',create:true,path:dir,shared:true})
 return {dir,base,root,m,load}
}
function fakeMLX(p){
 file(join(p,'config.json'),JSON.stringify({model_type:'llama',quantization:{bits:4}}))
 file(join(p,'tokenizer.json'),'{}')
 file(join(p,'model.safetensors'),'weights')
}
function header(){
 const b=Buffer.alloc(64)
 b.write('GGUF');b.writeUInt32LE(3,4);b.writeUInt32LE(1,8);b.writeUInt32LE(1,16)
 b.writeUInt32LE(20,24);b.write('general.architecture',32);b.writeUInt32LE(8,52);b.writeUInt32LE(5,56)
 return Buffer.concat([b,Buffer.from('llama')])
}
test('6 · fresh workspace, restart, shared defaults and per-engine cache paths',async t=>{
 const {load,base,root}=await setup(t)
 const m=load()
 for(const k of localKeys){
  const home=project(base,k,m.cfg)
  assert.ok(home.startsWith(join(base,'Engines')+'/'))
  for(const name of ['Cache','Sources','Builds'])assert.ok(existsSync(join(home,name)))
  assert.ok(!existsSync(join(home,'LLMs')))
  assert.equal(k==='colibri'?m.engine.cfg.root:m.cfg[k].root,root)
  assert.equal((await m.command({action:'modelsFolder',key:k})).path,root)
 }
 assert.notEqual(m.cfg.omlx.cacheHome,m.cfg.llamacpp.cacheHome)
 for(const k of ['ollama','lmstudio','strata','unsloth'])assert.equal(m.cfg[k].shared,undefined)
})
test('6 · path overrides survive resets without moving weights or resetting custom roots',async t=>{
 const {m,dir,load,root}=await setup(t)
 const custom=join(dir,'custom'),models=join(dir,'weights')
 mkdirSync(custom);mkdirSync(models);file(join(root,'keep'))
 m.cfg.omlx.root=custom
 const set=(kind,path)=>m.command({action:'libraryPaths',kind,path,key:'colibri'})
 await set('models',models)
 assert.equal(load().cfg.omlx.root,custom)
 assert.equal(load().cfg.llamacpp.root,models)
 await assert.rejects(set('engines',models),/separate/)
 await set('models','')
 assert.equal(load().cfg.llamacpp.root,root)
 assert.ok(existsSync(join(root,'keep')))
 await assert.rejects(m.command({action:'libraryOpen',path:dir}),/Refresh/)
 await assert.rejects(m.command({action:'libraryScan',sessionId:'test'}))
})
test('6 · GGUF scanner excludes projectors, MTP, unknown architectures and missing shards',async t=>{
 const {m,root}=await setup(t)
 for(const f of ['good.gguf','mmproj.gguf','mtp-test.gguf','empty.gguf','split-00001-of-00002.gguf'])
  file(join(root,'gg',f),f==='empty.gguf'?'':header())
 assert.deepEqual((await gg(m.runs.llamacpp)).map(x=>x.id),['gg/good'])
 file(join(root,'gg','unfinished.partial'))
 assert.deepEqual(await gg(m.runs.llamacpp),[])
})
test('6 · MLX, EXO, incomplete files, possible duplicates and build-specific verification',async t=>{
 const {dir,m,root}=await setup(t)
 const path=join(root,'A'),bad=join(root,'bad')
 fakeMLX(path);fakeMLX(bad);fakeMLX(join(root,'EXO','owner--B'))
 file(join(bad,'model.safetensors.index.json'),'{"weight_map":{"a":"missing.safetensors"}}')
 symlinkSync(path,join(root,'redirect'))
 const exe=join(dir,'bin/omlx')
 file(exe);m.cfg.omlx.exe=exe;bindLibrary(m)
 m.engine.scan=async()=>[]
 assert.deepEqual((await mlx(m.runs.omlx)).map(x=>x.id),['A','owner--B'])
 const rows=await scanLibrary(m)
 assert.equal(rows.length,3)
 const a=rows.find(x=>x.name==='A')
 assert.ok(a.duplicate);assert.equal(a.status.omlx,'Compatible')
 assert.equal(rows.find(x=>x.name==='bad').status.omlx,'Preparation required')
 m.runs.omlx.id='A';verified(m,'omlx');await m.libraryWrite
 assert.equal(a.status.omlx,'Verified')
 assert.equal((await scanLibrary(m)).find(x=>x.name==='A').status.omlx,'Verified')
 file(exe,'different build')
 assert.equal((await scanLibrary(m)).find(x=>x.name==='A').status.omlx,'Compatible')
 assert.equal(readFileSync(join(path,'model.safetensors'),'utf8'),'weights')
})
test('6 · EXO exposes normalized read-only folders and isolates downloads',async t=>{
 const {m,dir,root}=await setup(t)
 const r=m.runs.exo
 fakeMLX(join(root,'org--model'));fakeMLX(join(root,'ordinary'))
 r.privateDir=join(dir,'node');r.exe=join(dir,'bin/exo')
 let env
 r.spawn=async(a,e)=>{env=e;throw Error('Test stop')}
 await assert.rejects(activate(r,'',()=>{},false,()=>{}),/Test stop/)
 t.after(()=>rmSync(r.temp,{recursive:true,force:true}))
 assert.equal(env.EXO_DEFAULT_MODELS_DIR,join(root,'EXO'))
 assert.equal(realpathSync(join(env.EXO_MODELS_READ_ONLY_DIRS,'org--model')),join(root,'org--model'))
 assert.ok(!existsSync(join(r.temp,'ordinary')))
})
test('6 · stale paths only recover when marked as migrated and the old engine is absent',async t=>{
 const {base,root}=await setup(t)
 const {recoverShared}=await import('../drivers/layout.js')
 const old=join(base,'colibri','LLMs')
 const snapshot={cfg:{root:old,profiles:{[join(old,'a')]:{ctx:8192}}}}
 assert.equal(recoverShared(snapshot,base).cfg.root,old)
 file(join(base,'Engines','.lim-shared-v6'))
 mkdirSync(join(root,'a'))
 const next=recoverShared(snapshot,base)
 assert.equal(next.cfg.root,root)
 assert.equal(next.cfg.profiles[join(root,'a')].ctx,8192)
 mkdirSync(join(base,'colibri'))
 assert.equal(recoverShared(snapshot,base).cfg.root,old)
})
test('6 · refresh in an idle workspace updates the actual Colibrì picker',async t=>{
 const {m,root}=await setup(t)
 fakeMLX(join(root,'model'))
 m.engine.scan=async()=>[{id:'test',path:join(root,'model')}]
 m.engine.panelCatalog=async data=>data
 const d=await m.command({action:'libraryScan',key:'colibri'})
 assert.equal(d.rows.find(r=>r.key==='colibri').models[0].id,'test')
 assert.equal(d.paths.models,root)
})

test('6.0.1 · classify containers independently of engine metadata',async t=>{
 const {root,m}=await setup(t)
 m.engine.scan=async()=>[]
 const p=join(root,'converted')
 file(join(p,'weights-Q4_K_M.gguf'),header());file(join(p,'gguf.json'),'{}')
 const q=join(root,'native')
 fakeMLX(q);file(join(q,'.colibri-download.json'),'{}')
 file(join(q,'native_meta.json'),'{"ebits":4,"expert_gs":64}')
 file(join(q,'config.json'),'{"model_type":"mix_moe"}')
 file(join(root,'other','weights.bin'))
 const rows=await scanLibrary(m)
 const at=name=>rows.find(r=>r.name===name).data
 assert.equal(at('converted').format,'GGUF')
 assert.equal(at('native').format,'Safetensors')
 assert.equal(at('native').variant,'Colibrì Native')
 assert.equal(at('native').kind,'MoE')
 assert.equal(at('native').quant,'I4 GS64')
 assert.equal(at('other').format,'Other')
})
test('6.0.1 · verify weights on demand, independent of names, reject size-only matches',async t=>{
 const {root,m}=await setup(t)
 m.engine.scan=async()=>[]
 for(const n of ['one','two','three'])fakeMLX(join(root,n))
 file(join(root,'two','model.safetensors'),'WEIGHTS')
 const result=await m.command({key:'colibri',action:'libraryCompare'})
 const rows=result.libraryRows
 assert.deepEqual(rows.find(r=>r.name==='two').matches,[])
 assert.deepEqual(rows.find(r=>r.name==='one').matches,[join(root,'three')])
 assert.deepEqual(rows.find(r=>r.name==='three').matches,[join(root,'one')])
 assert.equal((await scanLibrary(m))[0].matches,undefined)
 m.active='ollama'
 await assert.rejects(m.command({key:'colibri',action:'libraryCompare'}),/Stop/)
})
test('6.0.1 · EXO metadata aliases and collision isolation',async t=>{
 const {root,m,dir,load}=await setup(t)
 m.engine.scan=async()=>[]
 const a=join(root,'free name'),b=join(root,'custom')
 fakeMLX(a);fakeMLX(b)
 file(join(a,'config.json'),'{"model_type":"llama","repo_id":"owner/model"}')
 const rows=await scanLibrary(m)
 assert.equal(rows.find(r=>r.path===a).exo.id,'owner/model')
 const set=repo=>m.command({key:'colibri',action:'libraryAlias',path:b,repo})
 for(const value of ['../file','owner/../target','owner/model','a--b/c','file:///tmp'])await assert.rejects(set(value))
 await set('owner/second')
 assert.equal(load().cfg.exo.exoAliases[b],'owner/second')
 const r=m.runs.exo
 r.privateDir=join(dir,'private');r.exe=join(dir,'bin/exo')
 r.spawn=async()=>{throw Error('test stop')}
 await assert.rejects(activate(r,'',()=>{},false,()=>{}),/test stop/)
 t.after(()=>rmSync(r.temp,{recursive:true,force:true}))
 assert.equal(realpathSync(join(r.temp,'owner--second')),b)
 assert.equal(realpathSync(join(r.temp,'owner--model')),a)
 await set('')
 assert.equal(load().cfg.exo.exoAliases[b],undefined)
})
test('6.0.1 · an online coordinator never suggests joining again',async t=>{
 const {root,m}=await setup(t)
 m.engine.scan=async()=>[]
 fakeMLX(join(root,'owner--sample'))
 const r=m.runs.exo
 r.ready=true;r.cluster={stable:true,primary:true}
 r.driver={catalog:async()=>[]}
 assert.match((await scanLibrary(m))[0].reason.exo,/not recognized/)
})
test('6.0.1 · repository card suggestion requires matching architecture and dimensions',async t=>{
 const {dir,root}=await setup(t)
 const {suggestRepo}=await import('../drivers/shared-models.js')
 const path=join(root,'Small-MLX-4bit'),exe=join(dir,'env/bin/exo')
 const cfg={model_type:'small',hidden_size:512,num_hidden_layers:4,num_key_value_heads:2,quantization:{bits:4}}
 file(join(path,'config.json'),JSON.stringify(cfg))
 file(join(dir,'resources/inference_model_cards/small/org--Small-4bit.toml'),'model_id = "org/Small-4bit"\nmodel_type = "small"\nquantization = "4bit"\nn_layers = 4\nhidden_size = 512\nnum_key_value_heads = 2')
 assert.equal(await suggestRepo(path,exe),'org/Small-4bit')
 file(join(path,'config.json'),JSON.stringify({...cfg,hidden_size:256}))
 assert.equal(await suggestRepo(path,exe),undefined)
})
for(const begin of [false,true])test('6.0.1 · empty Strata preserves confirmed choice, begin='+begin,async t=>{
 const {m}=await setup(t)
 const r=m.runs.strata,old=m.runs.ollama
 old.models=[{id:'safe'}];old.id='safe';old.daemon=1;old.ready=true
 m.active='ollama';m.checkExternal=async()=>{};m.portInUse=async()=>false
 m.installed=()=>({});m.release=async()=>assert.fail('service stopped')
 const {createHash}=await import('node:crypto')
 m.bindChoice(createHash('sha256').update('test').digest('hex'),'ollama','safe','ollama-local')
 r.models=[{id:'gone'}];r.cfg.selected='gone'
 r.preflight=async()=>{r.models=[];r.catalogRead=true;throw Object.assign(Error('No models'),{code:'LIM_REMOVED',empty:true})}
 const request={sessionId:'test',light:true,key:'strata',expectedActive:'ollama',expectedOwner:'ollama'}
 if(begin)await m.command({...request,action:'beginLocal'})
 const result=await m.command({...request,action:'switchLocal',id:'gone'})
 assert.equal(result.keptActive,true)
 assert.equal(result.paused,false)
 assert.equal(result.choice.model,'safe')
 assert.equal(result.active,'ollama')
 assert.equal(result.rows.find(row=>row.key==='strata').fault,null)
 assert.equal(r.cfg.selected,'')
})

for(const key of ['ollama','lmstudio','strata','unsloth','llamacpp','omlx'])test('6.0.1 · empty catalog rejects stale '+key+' selection before loading',async t=>{
 const {m}=await setup(t)
 const r=m.runs[key]
 r.detect=()=>({})
 r.daemon=1;r.ready=true
 r.models=[{id:'gone'}]
 r.driver={catalog:async()=>[]}
 await assert.rejects(r.preflight('gone'),e=>e.empty&&e.code==='LIM_REMOVED')
 assert.equal(r.models.length,0)
})
test('6.0.1 · aliases cannot target an unrelated folder or run from a chat',async t=>{
 const {m,dir}=await setup(t)
 const request={key:'colibri',action:'libraryAlias',path:dir,repo:'org/id'}
 await assert.rejects(m.command(request),/Refresh/)
 await assert.rejects(m.command({...request,sessionId:'chat'}),/not available/)
 await assert.rejects(m.command({key:'colibri',action:'libraryCompare',sessionId:'chat'}),/not available/)
})
test('6.0.2 · EXO preparation verifies local origin and never overwrites cards',async t=>{
 const {root,dir,m}=await setup(t)
 const {prepareExo,identify}=await import('../drivers/exo-prepare.js')
 const name='Small-MLX-4bit',path=join(root,name),store=join(dir,'native'),id='publisher/'+name
 const cfg=JSON.stringify({model_type:'small',hidden_size:512,num_hidden_layers:4,num_key_value_heads:2,quantization:{bits:4,group_size:64}})
 for(const p of [path,join(store,id)]){fakeMLX(p);file(join(p,'config.json'),cfg)}
 m.engine.scan=async()=>[]
 const exe=join(dir,'env/bin/exo');file(exe);m.cfg.exo.exe=exe;bindLibrary(m)
 file(join(dir,'resources/inference_model_cards/small/org--Small-4bit.toml'),'model_id = "org/Small-4bit"\nmodel_type = "small"\nquantization = "4bit"\nn_layers = 4\nhidden_size = 512\nnum_key_value_heads = 2\ntasks = ["TextGeneration"]\ncontext_length = 8192\n[storage_size]\nin_bytes = 99')
 const [row]=await scanLibrary(m)
 file(join(store,id,'model.safetensors'),'WEIGHTS')
 assert.equal(await identify(path,store),null)
 await assert.rejects(prepareExo(m,row,dir,store),/Source unknown/)
 file(join(store,id,'model.safetensors'),'weights')
 assert.equal(await prepareExo(m,row,dir,store),id)
 const dest=join(dir,'exo/Node/LIM-Home/custom_model_cards',id.replace('/','--')+'.toml')
 const text=readFileSync(dest,'utf8')
 assert.ok(text.includes('in_bytes = 7')&&text.includes('trust_remote_code = false'))
 file(dest,'model_id = "somebody/else"')
 await assert.rejects(prepareExo(m,row,dir,store),/different identity/)
 assert.equal(readFileSync(dest,'utf8'),'model_id = "somebody/else"')
 m.cfg.exo.namespace='second'
 m.save=()=>{throw Error('save failed')}
 await assert.rejects(prepareExo(m,row,dir,store),/save failed/)
 assert.ok(!existsSync(dest.replace('LIM-Home','second')))
})
test('6.0.2 · refresh confirms an already loaded local EXO model',async t=>{
 const {root,m,dir}=await setup(t)
 const path=join(root,'org--sample'),id='org/sample'
 fakeMLX(path);m.engine.scan=async()=>[]
 const r=m.runs.exo
 m.cfg.exo.exe=join(dir,'exo');file(m.cfg.exo.exe);bindLibrary(m)
 r.child={};r.ready=true;r.id=id;r.imported=new Map([[id,path]])
 r.cluster={stable:true,primary:true,instances:[{model:id,ready:true}]}
 r.driver={catalog:async()=>[{id}]}
 m.active='exo'
 assert.equal((await scanLibrary(m,true))[0].status.exo,'Verified')
 r.imported.clear()
 assert.notEqual((await scanLibrary(m,true))[0].status.exo,'Verified')
})
