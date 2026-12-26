import test from 'node:test'
import assert from 'node:assert/strict'
import {realpathSync,mkdtempSync,rmSync,mkdirSync,writeFileSync,readFileSync,existsSync,chmodSync,symlinkSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {Engine} from '../engine.js'
import {Manager} from '../manager.js'
import {displayVersion,project,localKeys} from '../drivers/readiness.js'
import {scaffold} from '../drivers/install.js'
function fixture(t){
 const path=realpathSync(mkdtempSync(join(tmpdir(),'lim441-')))
 t.after(()=>rmSync(path,{recursive:true,force:true}))
 const file=join(path,'test.json')
 const load=()=>new Manager(new Engine({file}))
 return {path,load,m:load(),base:join(path,'LIM')}
}
function file(path,body='fixture'){
 mkdirSync(dirname(path),{recursive:true})
 writeFileSync(path,body)
 chmodSync(path,0o700)
}
const row=async(m,k)=>(await m.view()).rows.find(x=>x.key===k)
for(const key of localKeys)test('4.4.1 · '+key+' first use, source, build, model, restart',async t=>{
 const {path,m,base,load}=fixture(t)
 const app=m.runs.ollama
 await m.command({key,action:'workspace',create:true,path})
 assert.equal(app,m.runs.ollama)
 const home=project(base,key)
 for(const dir of ['LLMs','Builds'])assert.ok(existsSync(join(home,dir)))
 assert.equal((await row(m,key)).setup.state,'download')
 const source=join(home,'Sources')
 const files={splash:['Makefile','splash','install/local.py','install/requirements.txt','server/server.py'],exo:['pyproject.toml','uv.lock','src/exo/main.py','dashboard/package-lock.json'],colibri:['c/coli','c/family_registry.py','c/Makefile'],llamacpp:['CMakeLists.txt','ggml/CMakeLists.txt','tools/server/main.cpp'],omlx:['Makefile','pyproject.toml','omlx/cli.py']}
 for(const f of files[key])file(join(source,f))
 assert.equal((await row(m,key)).setup.state,'build')
 const build=join(home,'Builds','build-1')
 const executable={splash:'src/splash',exo:'src/.venv/bin/exo',colibri:'src/c/coli',llamacpp:'build/bin/llama-server',omlx:'env/bin/omlx'}[key]
 file(join(build,executable))
 if(key==='splash')for(const f of ['.venv/bin/python','build/splash','build/splash.metallib','install/local.py'])file(join(build,'src',f))
 if(key==='colibri'){
  file(join(build,'src/c/family_registry.py'))
  file(join(build,'src/c/model'))
 }
 file(join(build,'lim-build.json'),JSON.stringify({k:key,executable,source}))
 const found=(await row(m,key)).setup
 assert.equal(found.state,'link')
 assert.equal(found.found.length,1)
 m.checkVersion=async()=>[]
 m.engine.panelCatalog=async x=>x
 await m.command({key,action:'install',config:found.found[0]})
 if(key==='exo'){
   const exoRow=await row(m,key)
   assert.equal(exoRow.setup.state,'ready')
   assert.equal(exoRow.role,'main')
   assert.equal(exoRow.namespace,'LIM-Home')
   assert.equal(exoRow.online,true)
   await m.command({key,action:'cluster',role:'worker',namespace:'test'})
 }else assert.equal((await row(m,key)).setup.state,'models')
 const runner=m.runs[key]||m.engine
 runner.models=[{id:'one',...(key==='splash'?{splash:{ready:true}}:{})}]
 assert.equal((await row(m,key)).setup.state,'ready')
 const fresh=load()
 assert.equal((await row(fresh,key)).config.root,join(home,'LLMs'))
 assert.equal((await row(fresh,key)).config.exe,join(build,executable))
})
test('4.4.1 · explicit workspace isolates all three previous libraries and preserves weights',async t=>{
 const {path,base,m,load}=fixture(t)
 await m.command({key:'colibri',action:'workspace',create:true,path})
 const weight=join(base,'colibri/LLMs/model')
 file(weight)
 const next=join(path,'other')
 mkdirSync(next)
 await m.command({key:'omlx',action:'workspace',path:next,create:true})
 const fresh=load()
 for(const k of localKeys)assert.equal((await row(fresh,k)).config.root,join(project(join(next,'LIM'),k),'LLMs'))
 assert.equal(readFileSync(weight,'utf8'),'fixture')
})
test('4.4.1 · scaffolding rejects linked engine roots',async t=>{
 const {base,path}=fixture(t)
 mkdirSync(base)
 symlinkSync(path,join(base,'colibri'))
 await assert.rejects(scaffold(base))
 assert.ok(!existsSync(join(path,'LLMs')))
})
test('4.4.1 · keep names, translate opaque versions',()=>{
 assert.equal(displayVersion('omlx',{label:'My custom version'}),'My custom version')
 assert.equal(displayVersion('llamacpp',{label:'llama.cpp · Metal 80ca635e1'}),'llama.cpp · Metal')
 assert.match(displayVersion('colibri',{label:'Metal 3f367b9bd · mxu8w0ui',origin:{date:'2026-03-02'}}),/^Metal · .*2026/)
})
