import test from 'node:test'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtemp,mkdir,writeFile,rm,symlink,utimes,access} from 'node:fs/promises'
import {inspectCache,persistent} from '../drivers/omlx-cache.js'
import {check} from '../drivers/omlx.js'
test('oMLX: isolate builds and formats, expire and clear only owned data',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'lim-cache-test-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 const root=join(dir,'LLMs'),file=join(root,'foo'),m={file,id:'foo'}
 await mkdir(file,{recursive:true})
 const weights=join(file,'model.safetensors')
 await writeFile(weights,'weights')
 const r={cfg:{root},exe:process.execPath,profile:{ctx:4096}}
 const a=await persistent(r,m)
 assert.equal(a,await persistent(r,m))
 r.profile.compression='affine8'
 const b=await persistent(r,m)
 assert.notEqual(a,b)
 await utimes(join(a,'.lim-owner'),new Date(0),new Date(0))
 assert.equal((await inspectCache(root,m.id,'expire',1)).removed,1)
 await symlink(file,join(dir,'Cache/LIM-KV','a'.repeat(64)))
 assert.equal((await inspectCache(root,'other','purge')).removed,0)
 assert.equal((await inspectCache(root,m.id,'purge')).removed,1)
 await access(weights)
})
test('oMLX flags respect opt-in, disabled and unsupported modes',async()=>{
 const r={cli:async()=>'--host --port --model-dir --no-cache --paged-ssd-cache-dir --paged-ssd-cache-max-size'}
 await check(r,{})
 assert.deepEqual(r.extra,[])
 await check(r,{storage:'off',ssd:10})
 assert.deepEqual(r.extra,['--no-cache'])
 await check(r,{storage:'persist'})
 assert.ok(r.extra.includes('8GB'))
 await assert.rejects(check(r,{compression:'affine8'}),/KV format/)
})
