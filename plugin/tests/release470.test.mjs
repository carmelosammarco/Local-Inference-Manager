import test from 'node:test'
import assert from 'node:assert/strict'
import {prefix} from '../cache.js'
import {notes,prepare,logExcerpt} from '../memory.js'

test('Composition matches wire budget including escaped characters and non-ASCII input',()=>{
 const e={modeKey:'s',cfg:{}}
 for(const tools of [undefined,[],[{function:{name:'read'}}]]){
  const messages=[{role:'system',content:'policy'},{role:'tool',content:'🟢\n'},{role:'user',content:'秘密'}]
  const j={marked:true,sessionKey:'s',path:'/v1/chat/completions',body:{messages,tools}}
  prefix(e,j)
  assert.equal(j.inputSize,Buffer.byteLength(JSON.stringify([messages,tools])))
  assert.equal(j.composition.sizes.user,Buffer.byteLength(JSON.stringify(messages[2])))
  assert.ok(!JSON.stringify([...e.prefixes]).includes('秘密'))
  messages[1].content='new'
  prefix(e,j)
  assert.equal(j.composition.firstDiff,1)
  j.sessionKey='other'
  prefix(e,j)
  assert.equal(j.composition.compared,0)
 }
})
test('Keep prior local summary as prefix without nested boilerplate or index collisions',()=>{
 const prior=notes([['user','Keep my requirements']]).text
 const next=notes([['previous checkpoint',prior],['user','next']])
 assert.ok(next.text.startsWith(prior+'\nuser\nnext'))
 const repeated=prepare([['previous checkpoint',prior],['result a','a'.repeat(120)],['result b','a'.repeat(120)]])
 assert.match(notes(repeated).text,/Prior context/)
})
test('Long historical tool logs preserve a central error and protect explicit errors',()=>{
 const value='a'.repeat(4000)+'\nERROR file missing\n'+'b'.repeat(4000)
 assert.match(logExcerpt(value,240),/ERROR file missing/)
 assert.ok(notes([['ERROR tool',value]],2).text.includes(value))
})
test('Long multilingual chat caps the comparison window without discarding history',()=>{
 const messages=Array.from({length:2500},(_,i)=>({role:i%2?'user':'assistant',content:'こんにちは 🌍 '+i}))
 const j={marked:true,sessionKey:'s',path:'/v1/chat/completions',body:{messages}}
 const e={modeKey:'s',cfg:{}}
 const before=JSON.stringify(messages)
 prefix(e,j);prefix(e,j)
 assert.equal(j.composition.compared,512)
 assert.equal(JSON.stringify(messages),before)
 assert.equal(j.inputSize,Buffer.byteLength(JSON.stringify([messages,undefined])))
})
