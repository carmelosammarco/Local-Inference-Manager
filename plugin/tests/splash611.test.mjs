import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,realpathSync,symlinkSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Manager} from '../manager.js'
import {Engine} from '../engine.js'
import {fields} from '../runtime.js'
import {estimate} from '../health.js'
import {definition,refresh} from '../drivers/splash.js'
import {quota,inspectCache,clearCache} from '../drivers/splash-cache.js'
import {variants,verified} from '../drivers/library.js'
const G=2**30
const temporary=t=>{
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'lim611-')))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 return dir
}
test('Splash · automatic quotas respect headroom and the 24 GiB profile',()=>{
 for(const [ram,free,expected] of [[24,50,1],[32,50,2],[64,50,4],[64,11,1],[24,9,0],[24,10.8,0],[24,NaN,0]])
   assert.equal(quota({},free*G,ram*G),expected)
 assert.equal(quota({diskGiB:0},80*G),0)
 assert.equal(quota({diskGiB:5},80*G),5)
 assert.equal(quota(fields(definition,{prefixMode:'off',diskGiB:5}),80*G),0)
 assert.throws(()=>fields(definition,{prefixMode:'custom'}))
 assert.throws(()=>fields(definition,{prefixMode:'custom',diskGiB:513}))
})
test('Splash · prefix cleanup is bound to the stopped model, rejects links and preserves siblings',async t=>{
 const cacheHome=temporary(t),id='gguf-test-01234567',r={cfg:{cacheHome},models:[{id}]}
 await inspectCache(r,id,{diskGiB:1},true)
 const prefix=join(cacheHome,'prefix'),p=join(prefix,id),other=join(prefix,'other')
 mkdirSync(other)
 writeFileSync(join(p,'x'),'abc')
 assert.equal((await inspectCache(r,id,{})).bytes,3)
 await assert.rejects(clearCache({...r,child:{}},id))
 await assert.rejects(clearCache(r,'../'))
 await clearCache(r,id)
 assert.ok(!existsSync(p)&&existsSync(other))
 symlinkSync(other,p)
 await assert.rejects(clearCache(r,id))
 assert.ok(existsSync(other))
})
test('Splash · old service cannot overwrite readings after restart',async()=>{
 const r={child:{},ready:true,async api(){this.child={};return {metrics:{drafted_tokens:42}}}}
 await refresh(r)
 assert.equal(r.splashStats,undefined)
 r.api=async()=>({metrics:{drafted_tokens:2,accepted_draft_tokens:1}})
 await refresh(r)
 assert.equal(r.splashStats.accepted,1)
})
test('Memory · include DFlash2 once and only on Splash',()=>{
 const m={bytes:17*G,splash:{draftBytes:G}}
 assert.equal(estimate('splash',m,{},24*G).large,true)
 assert.equal(estimate('llamacpp',m,{},24*G).large,false)
})
test('Library · keep split parts together and avoid treating the projector as a model',()=>{
 const rows=variants(['test-00001-of-00002.gguf','test-00002-of-00002.gguf','other.gguf','mmproj.gguf'].map(name=>({name})))
 assert.deepEqual(rows.map(r=>r.files.length),[2,1])
})
test('Library · changing a folder updates both models and verification stays file-specific',async t=>{
 const dir=temporary(t),m=new Manager(new Engine({file:join(dir,'prefs.json')}))
 await m.command({key:'colibri',action:'workspace',create:true,path:dir,shared:true})
 const r=m.runs.splash,folder=join(r.cfg.root,'test')
 mkdirSync(folder)
 r.cfg.exe=process.execPath
 m.engine.scan=async()=>[];m.engine.panelCatalog=async()=>[];let count=0
 r.driver={...r.driver,catalog:async()=>{count++;return ['q3','q4'].map(id=>({id,file:join(folder,id+'.gguf'),splash:{ready:true}}))}}
 writeFileSync(join(folder,'q3.gguf'),'123')
 await m.checkLibrary()
 await m.checkLibrary()
 assert.equal(count,1)
 writeFileSync(join(folder,'q4.gguf'),'456')
 await m.checkLibrary()
 assert.equal(count,2)
 const rows=m.libraryRows.filter(v=>v.path===folder)
 assert.deepEqual(rows.map(v=>v.ids.splash),['q3','q4'])
 assert.ok(rows.every(v=>v.status.colibri==='Preparation required'))
 r.id='q4'
 verified(m,'splash')
 await m.libraryWrite
 assert.deepEqual(rows.map(v=>v.status.splash),['Compatible','Verified'])
})
test('Dashboard · saved quotas, cache status and confirmation are scoped to one model',async t=>{
 const dir=temporary(t),m=new Manager(new Engine({file:join(dir,'prefs.json')}))
 await m.command({key:'colibri',action:'workspace',create:true,path:dir,shared:true})
 const r=m.runs.splash,key='splash',id='gguf-demo-01234567'
 r.models=[{id,splash:{ready:true}}]
 m.remember(key)
 await m.command({key,id,action:'profile',profile:{prefixMode:'custom',diskGiB:2}})
 const result=await m.command({key,id,action:'prefixInfo'})
 assert.equal(result.rows.find(row=>row.key===key).cacheInfo.limit,2)
 await assert.rejects(m.command({key,id,action:'prefixClear'}))
 await assert.rejects(m.command({key,id,action:'prefixClear',sessionId:'chat',confirm:true}))
})
