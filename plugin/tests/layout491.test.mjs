import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,realpathSync,writeFileSync,mkdirSync,rmSync,readFileSync,readdirSync,existsSync,symlinkSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {Engine} from '../engine.js'
import {Manager} from '../manager.js'
import {acquire,scaffold} from '../drivers/install.js'
import {buildDestination,managedHome} from '../drivers/source.js'
import {project,pruneDeletedBuilds,selectedSource} from '../drivers/readiness.js'

const files={
  colibri:['c/Makefile','c/coli','c/family_registry.py'],
  llamacpp:['ggml/CMakeLists.txt','CMakeLists.txt','tools/server/main.cpp'],
  omlx:['Makefile','pyproject.toml','omlx/cli.py'],
  exo:['uv.lock','pyproject.toml','src/exo/main.py','dashboard/package-lock.json']
}
function setup(t,k){
  const dir=realpathSync(mkdtempSync(join(tmpdir(),'lim491-')))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const base=join(dir,'LIM'),home=project(base,k),archive=join(dir,'source.zip')
  mkdirSync(base)
  execFileSync('python3',['-IB','-c','import zipfile,sys\nwith zipfile.ZipFile(sys.argv[1],"w") as z:\n for n in sys.argv[2:]:z.writestr("src/"+n,"fixture")',archive,...files[k]])
  const install=()=>acquire(k,{method:'local',archive},base,new AbortController().signal,()=>{})
  const m=new Manager(new Engine({file:join(dir,'prefs.json')}))
  m.cfg.library=base
  return {dir,base,home,install,m}
}
for(const k of Object.keys(files)){
  test('4.9.1 '+k+' fresh, cleared, deleted and repeated installs',async t=>{
    const {dir,home,install,m,base}=setup(t,k)
    const primary=join(home,'Sources'),root=join(home,'LLMs'),builds=join(home,'Builds')
    const verify=async()=>{
      const record=await install()
      assert.equal(record.source,primary)
      assert.equal(record.output,builds)
      assert.equal(record.root,root)
      assert.deepEqual(readdirSync(home).sort(),['Builds','Cache','LLMs','Sources'])
      assert.equal(await buildDestination(primary,'',root),builds)
      return record
    }
    await verify()
    rmSync(home,{recursive:true})
    await verify()
    for(const n of readdirSync(home))rmSync(join(home,n),{recursive:true})
    await verify()
    const saved=join(root,'local.gguf')
    writeFileSync(saved,'model')
    for(const empty of ['missing','empty','finder']){
      rmSync(primary,{recursive:true})
      if(empty!=='missing')mkdirSync(primary)
      if(empty==='finder')writeFileSync(join(primary,'.DS_Store'),'finder')
      await verify()
    }
    const a=await install(),b=await install()
    assert.equal(dirname(a.source),join(primary,'Versions'))
    assert.notEqual(a.source,b.source)
    assert.equal(await buildDestination(a.source,'',root),builds)
    const custom=join(dir,'custom')
    mkdirSync(custom)
    assert.equal(await buildDestination(a.source,custom,root),custom)
    assert.deepEqual(readdirSync(builds),[])
    assert.equal(readFileSync(saved,'utf8'),'model')
    for(const exe of [primary,a.source,b.source]){
      assert.equal(managedHome(exe),home)
      assert.equal((await m.command({action:'modelsFolder',key:k,exe})).path,root)
      assert.ok(existsSync(join(exe,files[k][0])))
    }
    m.cfg.sources={[k]:b}
    assert.equal(selectedSource(m,k,base),b.source)
    rmSync(b.source,{recursive:true})
    assert.equal(selectedSource(m,k,base),primary)
    assert.equal((await install()).root,root)
  })
  test('4.9.1 '+k+' scaffold, preserved files, links and cleanup boundaries',async t=>{
    const {dir,home,base,install}=setup(t,k)
    await scaffold(base)
    const primary=join(home,'Sources')
    const first=await install()
    assert.equal(first.source,primary)
    const ext=join(dir,'external');mkdirSync(ext)
    symlinkSync(ext,join(primary,'Versions'))
    await assert.rejects(install(),/link/)
    assert.deepEqual(readdirSync(ext),[])
    const missing={source:primary,exe:join(home,'Builds',k+'-aB1234','bin','app')}
    const custom={source:primary,exe:join(ext,'missing')}
    const incomplete={source:primary,exe:join(home,'Builds',k+'-aa1234','bin','app')}
    mkdirSync(join(home,'Builds',k+'-aa1234'))
    const cfg={installs:{[k]:[missing,custom,incomplete]},[k]:{profiles:{test:123}}}
    assert.equal(pruneDeletedBuilds(cfg,base),1)
    assert.deepEqual(cfg.installs[k],[custom,incomplete])
    assert.equal(cfg[k].profiles.test,123)
    rmSync(primary,{recursive:true})
    symlinkSync(ext,primary)
    await assert.rejects(install(),/Sources/)
    assert.deepEqual(readdirSync(ext),[])
  })
}
