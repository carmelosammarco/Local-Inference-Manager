import test from 'node:test'
import assert from 'node:assert/strict'
import {prefix} from '../cache.js'
test('LIM keeps tool order across chats without reusing tool definitions',()=>{
 const e={cfg:{cacheAffinity:true},modeKey:'test'}
 function send(sessionKey,names,description){
 const body={messages:[{role:'system',content:description}],tools:names.map(name=>({type:'function',function:{name,description}}))}
 prefix(e,{sessionKey,body,path:'/v1/chat/completions',marked:true})
 return body
 }
 send('a',['x','y'],'old')
 send('b',['y','x'],'other')
 const b=send('a',['y','x'],'new')
 assert.deepEqual(b.tools.map(t=>t.function.name),['x','y'])
 assert.equal(b.tools[0].function.description,'new')
 assert.equal(b.messages[0].content,'new')
 for(let i=0;i<20;i++)send(String(i),['x','y'],'x')
 assert.equal(e.toolOrderBySession.size,12)
})
