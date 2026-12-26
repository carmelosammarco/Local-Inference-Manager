import test from 'node:test'
import assert from 'node:assert/strict'
import * as driver from '../drivers/lmstudio.js'
import { compatibility } from '../drivers/lm-cards.js'
const id='local/test'
const check={action:'cardCheck',id}
const row=opts=>({type:'llm', key:id, capabilities:{reasoning:{allowed_options:opts}}})
function local(models) {
  return { driver, api: async (...args)=>{
    assert.deepEqual(args,['/api/v1/models'])
    return {models}
  }}
}
for(const [options,state] of [[['on','off'],'ready'],[['high'],'restricted'],[undefined,'unknown'],[[],'unknown'],['off','unknown'],[[null,1],'unknown']]){
  test('read-only LM Studio check '+JSON.stringify(options),async()=>{
    const r=local([row(options),{...row(['off']),remote_host:'remote'}])
    assert.equal((await compatibility(r,check)).state,state)
  })
}
for (const action of ['cardApply','cardSearch','cardUnload'])
  test('reject obsolete '+action,async()=>assert.rejects(compatibility({}, {action,id}),/Select/))
for(const models of [[],[row(),row()],[{...row(),type:'embedding'}],[{...row(),remote_host:'remote'}]])
  test('require unambiguous local catalog entry '+JSON.stringify(models),async()=>assert.rejects(compatibility(local(models),check),/exact/))
test('check again reads fresh data',async()=>{
  const models=[row()],r=local(models)
  assert.equal((await compatibility(r,check)).state,'unknown')
  models[0]=row(['off','off'])
  assert.deepEqual(await compatibility(r,check),{id,options:['off'],state:'ready'})
})
test('running external LM Studio is left alone',async()=>{
  await assert.rejects(driver.start({cli: async args=>{
    assert.deepEqual(args,['daemon','status','--json'])
    return '{"status":"running"}'
  }}),/external session/)
})
test('headless startup uses CLI and local API',async()=>{
  const r={cli:async args=>{assert.equal(args[0],'daemon');return args[1]==='status'?'{"status":"not-running"}':'{"pid":123,"isDaemon":true}'},ok:async()=>true,wait:async path=>assert.equal(path,'/api/v1/models')}
  await driver.start(r)
  assert.equal(r.daemon,123)
  assert.equal(r.gui,false)
})
test('failure after daemon startup does not launch desktop',async()=>{
  const r={cli:async args=>args[1]==='status'?'{"status":"not-running"}':'{"pid":123,"isDaemon":true}',ok:async()=>{throw Error('Authentication required')}}
  await assert.rejects(driver.start(r),/Authentication required/)
  assert.equal(r.daemon,123)
})
