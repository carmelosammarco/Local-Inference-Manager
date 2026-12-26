import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,realpathSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {Manager} from '../manager.js'
import {Engine} from '../engine.js'
import {Runtime,fields} from '../runtime.js'
import {args,check,definition,metrics,prepare,chat} from '../drivers/splash.js'
import {origin} from '../drivers/install.js'
const model={id:'gguf-1',file:'/models/model.gguf',draft:'/models/DFlash2',splash:{family:'Model',ready:true,repo:'incoai/Model-DFlash2',kv:['int8','bf16'],experts:true}}
const missing={...model,id:'mlx-2',splash:{...model.splash,ready:false}}
const runner=()=>Object.assign(new Runtime('splash',{cacheHome:'/cache',profiles:{}}),{models:[missing,model],requested:model.id})
test('Splash · private Metal server, offline model selection and adaptive defaults',()=>{
 const r=runner(),a=args(r,model)
 assert.equal(origin('splash').repo,'incoai/splash')
 for(const [key,value] of Object.entries({'--model-dir':model.file,'--draft-model':model.draft,'--host':'127.0.0.1','--verify-rows':'auto','--max-cache-disk':'0','--max-concurrent-requests':'1','--max-context':'8192'}))assert.equal(a[a.indexOf(key)+1],value)
 for(const flag of ['--offline','--language-only'])assert.ok(a.includes(flag))
 for(const flag of ['--persistent-cache','--expert-memory','--max-memory'])assert.ok(!a.includes(flag))
 assert.equal(chat(r,{}).body.chat_template_kwargs.enable_thinking,false)
})
test('Splash · keyed memory, KV precision, verification and isolated cache',()=>{
 const r=runner()
 r.profile=fields(definition,{expertGiB:4,metalGiB:16,verifyRows:'all',kvFormat:'bf16',diskGiB:2})
 check(r,r.profile,model.id)
 const a=args(r,{...model,draft:null})
 assert.ok(!a.includes('--draft-model'))
 for(const val of ['4G','16G','all','bf16','2G','--persistent-cache','/cache/prefix/gguf-1'])assert.ok(a.includes(val))
 assert.throws(()=>check(r,{expertGiB:8,metalGiB:8},model.id),/Leave room/)
 assert.throws(()=>check(r,{kvFormat:'nvfp4'},model.id),/KV/)
 assert.throws(()=>fields(definition,{diskGiB:-1}))
 assert.throws(()=>check(r,{},missing.id),/DFlash2/)
})
test('Splash · a pending draft is visible only in the full panel, and confirmation is mandatory',async t=>{
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'splash-')))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const load=()=>new Manager(new Engine({file:join(dir,'settings.json')}))
 const m=load(),key='splash'
 await m.command({key:'colibri',action:'workspace',create:true,path:dir,shared:true})
 const r=m.runs.splash
 assert.equal(r.cfg.cacheHome,join(dir,'LIM/Engines/splash/Cache'))
 assert.equal(r.cfg.root,join(dir,'LIM/LLMs'))
 r.models=[missing,model]
 m.remember(key)
 const fresh=load()
 assert.equal(fresh.runs.splash.cfg.root,r.cfg.root)
 assert.equal((await fresh.view()).rows.find(x=>x.key===key).models.length,2)
 assert.deepEqual((await fresh.view(true)).rows.find(x=>x.key===key).modelIds,[model.id])
 await assert.rejects(m.command({key,action:'splashDraft',repo:model.splash.repo}),/confirm/)
 await assert.rejects(m.command({key,action:'splashDraft',repo:'other/draft',confirm:true}),/confirm/)
 await assert.rejects(prepare(r,'other/draft'),/publisher/)
})
test('Splash · missing readings stay unavailable and zeros stay measurable',()=>{
 assert.equal(metrics({}).accepted,undefined)
 assert.equal(metrics({metrics:{accepted_draft_tokens:0}}).accepted,0)
 assert.equal(metrics({streamed_experts:{decode:{read_bytes:900}}}).read,900)
})
