import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const ui=readFileSync(new URL('../client.js',import.meta.url),'utf8')
const status=runInNewContext('(()=>{'+ui.slice(ui.indexOf('function engineState('),ui.indexOf('function stateLabel('))+'return {engineState}})()')
test('EXO shares the idle label without hiding configuration and role changes',()=>{
 const label=row=>status.engineState({key:'exo',role:'main',...row},false)
 const normal=status.engineState({key:'ollama',hasModels:true},false)
 for(const role of ['main','worker','control'])assert.deepEqual(label({role}),normal)
 assert.equal(label({role:null})[0],'Set role in Service')
 assert.equal(label({live:true,role:'worker'})[0],'Compute only')
 assert.equal(label({external:true})[0],'External')
 assert.equal(label({issue:true})[0],'Setup required')
 assert.equal(label({fault:true})[0],'Retry join')
 assert.equal(label({live:true,cluster:{primary:true,stable:true},id:'test'})[0],'Active')
})
test('Chat hides advisory labels but keeps failure messages and the dashboard control',()=>{
 assert.doesNotMatch(ui,/Memory intensive|Large memory footprint possible|d\?\.memoryPressure/)
 assert.match(ui,/t:d.rpcProgress,chat:true/)
 assert.match(ui,/!chat&&t.pressure>=2/)
 assert.match(ui,/note\(fault,true\)/)
 assert.match(ui,/How it works/)
 assert.match(ui,/run\('protection','colibri'/)
})
