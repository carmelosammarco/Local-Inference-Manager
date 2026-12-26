import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Engine } from '../engine.js'
import { Manager } from '../manager.js'
import { selectedMLX, classifyLoadError, loadDiagnostic, stop } from '../drivers/lmstudio.js'

function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), 'lim-4120-'))
  t.after(() => rmSync(dir, {recursive:true,force:true}))
  return dir
}
const keys = ['colibri','ollama','lmstudio','llamacpp','omlx','unsloth']
for (const key of keys) {
  for (const prior of ['stopped','live','same']) {
    test('4.1.2 ' + key + ' failed switch, prior ' + prior, async t => {
      const file = join(folder(t), 'config.json')
      const m = new Manager(new Engine({file}))
      m.cfg.automatic = true
      const old = prior === 'same' ? key : key === 'ollama' ? 'lmstudio' : 'ollama'
      const setup = manager => {
        for(const k of keys) (manager.runs[k] || manager.engine).models = [{id:'A'},{id:'B'}]
        manager.activate = async(k,id) => {
          manager.active = k
          ;(manager.runs[k] || manager.engine).id = id
        }
      }
      setup(m)
      const session = {id:'test'}
      const pick = (manager, k, id, owner) => manager.command({
        action:'switchLocal', key:k, id, sessionId:session.id, light:true,
        expectedActive:manager.active,expectedOwner:owner,
      })
      const before = await pick(m,old,'A',null)
      if (prior === 'stopped') m.active = null
      m.activate = async()=>{ throw Error('fixture: load failed') }
      await assert.rejects(pick(m,key,'B',old),/fixture/)
      const after = new Manager(new Engine({file}))
      setup(after)
      for (const manager of [m,after]) {
        assert.equal(manager.paused('test'), true)
        assert.equal(manager.paused('unrelated'), false)
        assert.equal(manager.destination(session),undefined)
        assert.equal(manager.firstModel(session.id),undefined)
        assert.equal(manager.choice(session.id),undefined)
        assert.throws(()=>manager.guardChoice('test',before.choice),/Change not completed/)
        assert.doesNotThrow(()=>manager.guardChoice('unrelated',before.choice))
        await assert.rejects(manager.ensure(before.choice.provider,'A',session),/Change not completed/)
      }
      const result = await pick(after,key,'B',old)
      assert.equal(result.paused,false)
      assert.equal(result.choice.model,'B')
      after.guardChoice('test',result.choice)
      assert.equal(new Manager(new Engine({file})).paused('test'),false)
    })
  }
}
test('missing catalogue entry blocks retries before activation and stale clicks cannot change owner',async t=>{
  const m = new Manager(new Engine({file:join(folder(t),'engine.json')}))
  const request = {sessionId:'s',action:'switchLocal',key:'lmstudio',id:'lost',expectedActive:null,expectedOwner:null}
  await assert.rejects(m.command({...request,expectedOwner:'other'}),/Session changed/)
  assert.equal(m.paused('s'),false)
  await assert.rejects(m.command(request),/Model not available/)
  assert.equal(m.paused('s'),true)
})
const listing = 'llama.cpp-test@3.0.0   ✓  GGUF\nmlx-llm-arm@1.16.0       MLX\nmlx-llm-arm@1.3.0  ✓  MLX'
test('MLX follows the selected version only and rejects ambiguous or unknown CLI output', async t=>{
  assert.deepEqual(selectedMLX(listing),{name:'mlx-llm-arm',version:'1.3.0'})
  assert.equal(selectedMLX(listing+'\nmlx-other@2.0 ✓ MLX'),undefined)
  assert.equal(selectedMLX('mlx-llm-arm@1.16.0    MLX'),undefined)
  const r={daemon:123,gui:false,cli:async args=>args[0]==='runtime'?listing:JSON.stringify({status:'running',isDaemon:true,pid:123})}
  const error=Error('HTTP 500')
  const report=await loadDiagnostic(r,error)
  assert.doesNotMatch(report,/1.16|missing/)
  assert.match(report,/1.3.0/)
  error.loadKind=classifyLoadError('ValueError: Unrecognized image processor in /private/path')
  assert.match(await loadDiagnostic(r,error),/image processor/)
  assert.doesNotMatch(await loadDiagnostic(r,error),/private/)
  assert.equal(classifyLoadError('Out of memory'),'memory')
  assert.equal(classifyLoadError('failed to get the Python codec'),'python')
  assert.match(await loadDiagnostic({...r,daemon:555},error),/Unverified version/)
})
for(const scenario of ['normal','evicted','foreign']) test('managed MLX stop '+scenario, async()=>{
  const events=[]
  const r={daemon:2000000000,id:'q',instance:'instance1',ready:true,gui:false,
    api:async(path,body)=>{assert.equal(body.instance_id,'instance1');events.push('unload');if(scenario==='evicted')throw Error('gone')},
    cli:async args=>{
      events.push(args[1])
      return JSON.stringify({isDaemon:true,status:'running',pid:scenario==='foreign'&&events.length>1?456:r.daemon})
    }}
  if(scenario==='foreign'){
    await assert.rejects(stop(r),/PID/)
    assert.equal(events.includes('down'),false)
  }else{
    await stop(r)
    assert.deepEqual(events,['status','unload','status','down'])
    assert.equal(r.daemon,null)
  }
})
test('a late deferred failure cannot block a newer selection in the same session',async t=>{
  const m = new Manager(new Engine({file:join(folder(t),'engine.json')}))
  const r=m.runs.ollama
  r.models=[{id:'one'},{id:'two'}]
  m.activate=async(k,id)=>{m.active=k;r.id=id}
  const pick=id=>m.command({key:'ollama',id,action:'switchLocal',sessionId:'s',expectedOwner:m.active,expectedActive:m.active})
  await pick('one')
  const stale=m.onLoadFailure('s','ollama')
  await pick('two')
  stale()
  assert.equal(m.paused('s'),false)
  m.onLoadFailure('s','ollama')()
  assert.equal(m.paused('s'),true)
  assert.equal(m.paused('t'),false)
})
test('progress polling does not touch resources or catalogues',async t=>{
  const m = new Manager(new Engine({file:join(folder(t),'engine.json')}))
  m.stage='Service stop · LM Studio'
  m.releaseAt=performance.now()
  m.view=()=>assert.fail('full view during progress')
  const d=await m.command({key:'colibri',action:'view',progressOnly:true})
  assert.equal(d.stage,m.stage)
  assert.ok(d.stopMs>=0)
})
