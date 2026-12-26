import test from 'node:test'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtemp,mkdir,writeFile,rm,symlink,utimes,access} from 'node:fs/promises'
import {inspectCache,llamaCache} from '../drivers/llama-cache.js'
import {persistent,inspectCache as inspectMLX} from '../drivers/omlx-cache.js'
import {check,definition,observe,start} from '../drivers/llamacpp.js'
import {observe as observeMLX} from '../drivers/omlx.js'
import {fields} from '../runtime.js'
import {cachedCount} from '../local-wire.js'
async function sample(t){
 const base=await mkdtemp(join(tmpdir(),'lim-463-'))
 t.after(()=>rm(base,{force:true,recursive:true}))
 const root=join(base,'LLMs'),file=join(root,'part-00001-of-00002.gguf')
 await mkdir(root)
 await writeFile(file,'test')
 const other=join(root,'part-00002-of-00002.gguf')
 await writeFile(other,'test')
 return {root,file,other,base,r:{cfg:{root},exe:process.execPath,profile:{ctx:2048,storage:'persist'}},m:{id:'same',file}}
}
test('independent engine storage even with identical root and ID',async t=>{
 const {r,m,root,file,other}=await sample(t)
 const llama=await llamaCache(r,m)
 const mlx=await persistent(r,{...m,file:root})
 assert.notEqual(mlx,llama)
 await writeFile(other,'different')
 assert.notEqual(llama,await llamaCache(r,m))
 assert.equal((await inspectCache(root,m.id,'purge')).removed,2)
 await access(mlx)
 assert.equal((await inspectMLX(root,m.id,'purge')).removed,1)
 await access(file)
 await access(other)
})
test('GGUF expiry ignores unrelated paths, unowned directories and symlinks',async t=>{
 const {r,m,root,base}=await sample(t)
 const dir=await llamaCache(r,m)
 await utimes(join(dir,'.lim-owner'),new Date(0),new Date(0))
 await symlink(root,join(base,'Cache','LIM-llama-KV','c'.repeat(64)))
 await mkdir(join(base,'Cache','LIM-llama-KV','b'.repeat(64)))
 assert.equal((await inspectCache(root,m.id,'expire',1)).removed,1)
 await access(m.file)
})
test('never follow a linked cache root',async t=>{
 const {r,m,base,root}=await sample(t)
 await symlink(root,join(base,'Cache'))
 await assert.rejects(llamaCache(r,m),/Unsafe/)
})
test('llama disk controls validate the actual build, memory and context',async()=>{
 const r={cli:async()=>'--api-key-file --host --port'}
 const p=fields(definition,{storage:'persist'})
 assert.equal(fields(definition).storage,undefined)
 assert.throws(()=>fields(definition,{diskLimit:-1}))
 assert.throws(()=>fields(definition,{storage:'off'}))
 await assert.rejects(check(r,p),/Temporary/)
 r.cli=async()=>'--api-key-file --host --port --cache-disk --cache-disk-max-size --cache-disk-min-tokens --cache-ram'
 await check(r,p)
 assert.equal(r.diskSupport,true)
 assert.throws(()=>fields(definition,{...p,diskMin:p.ctx}),/lower/)
})
test('llama.cpp only passes native flags on explicit opt-in',async t=>{
 const {r,m}=await sample(t)
 Object.assign(r,{port:52977,models:[m],requested:m.id,diskSupport:true,spawn:async args=>{r.args=args;throw Error('test stop')}})
 for(const storage of ['temp','persist']){
 r.profile.storage=storage
 await assert.rejects(start(r),/test stop/)
 t.after(rm.bind(null,r.temp,{recursive:true,force:true}))
 assert.equal(r.args.includes('--cache-disk'),storage==='persist')
 assert.ok(r.args.every(x=>typeof x==='string'))
 if(storage==='persist')assert.equal(r.args[r.args.indexOf('--cache-disk-max-size')+1],'4096')
 }
})
test('KV counts are bounded and missing values stay unknown',()=>{
 for(const key of ['ollama','unsloth','omlx','lmstudio','llamacpp','exo']){
 const u={prompt_tokens:120}
 assert.equal(cachedCount(key,u),undefined)
 for(const n of [0,20,120,-1,3.5,121,null])
 assert.equal(cachedCount(key,{...u,prompt_tokens_details:{cached_tokens:n}}),[0,20,120].includes(n)?n:undefined)
 }
 assert.equal(cachedCount('llamacpp',{prompt_tokens:150},{cache_n:140}),140)
 assert.equal(cachedCount('ollama',{prompt_tokens:150},{cache_n:140}),undefined)
})
test('native startup evidence is separate from hits and request content',()=>{
 const r={profile:{storage:'persist'}}
 observe(r,"disk prompt cache 'tmp': 1 prompts, 0 other files")
 assert.equal(r.diskEntries,1)
 assert.equal(r.diskRead,undefined)
 observe(r,'loaded prompt with 600 tokens from disk, 222 MiB')
 assert.equal(r.diskRead,true)
 const m={profile:r.profile}
 observeMLX(m,'SSD cache scan complete: scanned=10, indexed=9, errors=1')
 observeMLX(m,'Prefix cache restore for abc: source=paged cached=399 suffix=7')
 assert.equal(m.diskEntries,9)
 assert.equal(m.pagedRead,true)
 assert.equal(m.diskRead,undefined)
})
