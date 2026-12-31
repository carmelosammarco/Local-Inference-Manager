import {delivery} from '../health.js'
import { createServer } from 'node:http'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { Runtime } from '../runtime.js'
import { openGateway } from '../local-wire.js'
let calls = [],
  key
const s = createServer(async (req, res) => {
  if(req.url==='/_lim/status'){
    assert.equal(req.headers.authorization,'Bearer loopback-only')
    return res.end(JSON.stringify({me:'a',leader:'a',primary:true,stable:true,active:0,nodes:[],instances:[{model:'local',ready:true}]}))
  }
  let raw = ''
  for await (const buf of req) raw += buf
  const b = JSON.parse(raw)
  calls.push(b)
  assert.equal(b.reasoning, undefined)
  assert.equal(b.thinking, undefined)
  assert.equal(b.enable_thinking, ['unsloth','exo'].includes(key) ? false : undefined)
  if (key === 'unsloth') {
    assert.equal(b.enable_tools, false)
    assert.equal(req.headers.authorization, 'Bearer loopback-only')
    assert.equal(b.model, 'studio-instance')
  }
  if (key === 'lmstudio') {
    assert.equal(b.reasoning_effort, 'none')
    assert.equal(b.chat_template_kwargs, undefined)
  }
  if(key==='splash'){assert.equal(req.headers.authorization,'Bearer loopback-only');assert.equal(b.model,'local/local')}
  if(key==='strata'){assert.equal(req.headers.authorization,'Bearer loopback-only');assert.equal(b.model,'local')}
  if (['llamacpp', 'omlx', 'strata','splash'].includes(key)) assert.equal(b.chat_template_kwargs.enable_thinking, false)
  const first = calls.length === 1
  const content = first ? 'First half' : ' and done.'
  assert.equal(req.headers['x-colibri-mode'], undefined)
  if (key === 'ollama') {
    assert.equal(req.url, '/api/chat')
    assert.equal(b.think, false)
    assert.equal(b.options.num_ctx, 4096)
    res.write(JSON.stringify({ message: { content } }) + '\n')
    res.end(
      JSON.stringify({
        done: true,
        done_reason: first ? 'length' : 'stop',
        prompt_eval_count: 22,
        eval_count: 5,
      }) + '\n',
    )
  } else {
    assert.equal(req.url, '/v1/chat/completions')
    res.write('data: ' + JSON.stringify({ choices: [{ delta: { content } }] }) + '\n\n')
    res.end(
      'data: ' +
        JSON.stringify({
          choices: [{ delta: {}, finish_reason: first ? 'length' : 'stop' }],
          usage: {
            ...(calls.length === 3 ? { completion_tokens_details: { reasoning_tokens: 2 } } : {}),
            prompt_tokens: 22,
            completion_tokens: 5,
            prompt_tokens_details: { cached_tokens: 10 },
          },
        }) +
        '\n\ndata: [DONE]\n\n',
    )
  }
})
s.listen(0, '127.0.0.1')
await once(s, 'listening')
try {
  for (key of ['ollama', 'lmstudio', 'llamacpp', 'omlx', 'unsloth','exo','strata','splash']) {
    const r = new Runtime(key, {
      profiles: {},
      port: s.address().port,
      tools: { read: false, write: false, edit: false },
    })
    if (key === 'unsloth')
      Object.assign(r, {
        auth: { Authorization: 'Bearer loopback-only' },
        instance: 'studio-instance',
        thinkingControl: { kind: 'switch' },
      })
    if(key==='splash'){r.requested='local';r.auth={Authorization:'Bearer loopback-only'}}
    if(key==='strata'){r.requested='local';r.auth={Authorization:'Bearer loopback-only'}}
    if(key==='exo'){r.auth={Authorization:'Bearer loopback-only'};r.cfg.role='main'}
    r.id = 'local'
    r.models = [{ id: r.id }]
    r.profile = { ctx: 4096, continuation: true, thinking: false }
    r.thinks = true
    r.thinkValue = false
    r.reason = { allowed_options: ['off', 'on'] }
    r.child = { pid: 2 }
    const m = { engine: { modeKey: 'secret', toolReports:new Map() }, active: key }
    const gateway = await openGateway(m, r, 0)
    try {
      const url = 'http://127.0.0.1:' + gateway.address().port + '/v1'
      assert.equal((await (await fetch(url + '/models')).json()).data[0].id, 'local')
      const body = JSON.stringify({
        model: r.id,
        stream: true,
        thinking: true,
        think: true,
        reasoning: { effort: 'high' },
        enable_thinking: true,
        chat_template_kwargs: { enable_thinking: true },
        reasoning_effort: 'high',
        messages: [{ role: 'user', content: 'hiya' }],
        tools: [{ type: 'function', function: { name: 'read' } }],
      })
      const send = (headers) => fetch(url + '/chat/completions', { method: 'POST', headers, body })
      calls = []
      assert.equal((await send({})).status, 403)
      await (await send({ 'x-colibri-title': 'secret' })).text()
      assert.equal(calls.length, 0)
      const firstHeaders={'x-colibri-mode':'secret','x-colibri-session':'a'.repeat(32),'x-colibri-tools-id':'103'}
      const resp = await send(firstHeaders)
      const data = await resp.text()
      assert.equal(resp.status, 200, data)
      assert.equal((await send(firstHeaders)).status,409)
      assert.equal(r.last.composition.sizes.user,Buffer.byteLength(JSON.stringify({role:'user',content:'hiya'})))
      assert.equal(m.lastStreamActivity,undefined)
      assert.equal(calls.length, 2)
      assert.equal(calls[0].tools, undefined)
      assert.equal(calls[1].messages.at(-2).content, 'First half')
      assert.match(data, /First half/)
      assert.match(data, / and done\./)
      assert.equal(data.split('[DONE]').length, 2)
      assert.equal(r.last.usage.completion_tokens, 10)
      const audit=delivery(r,'a'.repeat(32),'local')
      assert.equal(audit.user,1)
      assert.equal(audit.tools,0)
      assert.equal(audit.bytes,Buffer.byteLength(JSON.stringify(calls[0])))
      assert.equal(audit.multi,true)
      assert.equal(audit.cached,key==='ollama'?undefined:20)
      assert.equal(r.last.calls, 2)
      assert.equal(m.inflight, false)
      assert.equal(r.last.cached, key === 'ollama' ? undefined : 20)
      assert.equal(r.last.usage.prompt_tokens, 44)
      assert.equal(r.last.initialInput, 22)
      assert.equal(r.last.resumeInput, 22)
      assert.equal(r.last.resumeOutput, 5)
      assert.equal(r.last.toolTokens, 0)
      if (key !== 'ollama') assert.match(data, /"cached_tokens":20/)
      const single = await (await send({ 'x-colibri-mode': 'secret' })).text()
      assert.equal(r.last.calls, 1)
      assert.equal(r.last.usage.prompt_tokens, 22)
      if (key !== 'ollama') {
        assert.equal(r.last.unexpectedThinking, true)
        assert.equal(r.last.cached, 10)
        assert.match(single, /"cached_tokens":10/)
      } else assert.equal(r.last.cached, undefined)
      const previous=r.last, count=calls.length
      m.policy=()=>({strategy:'local'})
      assert.equal((await send({'x-colibri-native':'secret'})).status,400)
      assert.equal((await send({'x-colibri-checkpoint':'secret'})).status,400)
      assert.equal(calls.length,count)
      for(const [strategy,header] of [['auto','x-colibri-checkpoint'],['native','x-colibri-native']]){
        m.policy=()=>({strategy})
        const reply=await send({[header]:'secret'})
        const text=await reply.text()
        assert.equal(reply.status,200,text)
        assert.equal(calls.at(-1).tools,undefined)
        assert.equal(r.last,previous)
      }
      assert.equal(calls.length,count+2)
      // A stale pre-filter limit must only be lifted for authenticated Auto chat.
      for(const automatic of [true,false]){
        const reply=await fetch(url+'/chat/completions',{method:'POST',
          headers:{'x-colibri-mode':'secret','x-colibri-auto-output':automatic?'secret':'invalid'},
          body:JSON.stringify({...JSON.parse(body),messages:[{role:'user',content:'test '.repeat(1300)}],max_tokens:1})})
        const text=await reply.text()
        assert.equal(reply.status,200,text)
        const outgoing=calls.at(-1)
        const limit=key==='ollama'?outgoing.options.num_predict:outgoing.max_tokens??outgoing.max_completion_tokens
        assert.equal(outgoing.tools,undefined)
        assert.ok(automatic?limit>32&&limit<4096:limit===1,key+' output '+limit)
      }
      console.log(key, 'gateway OK')
    } finally {
      gateway.close()
      gateway.closeAllConnections()
    }
  }
} finally {
  s.close()
  s.closeAllConnections()
}
