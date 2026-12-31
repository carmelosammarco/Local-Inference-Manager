import {takeRequest,shape,delivered,checkAllocation,tokenEvidence} from './health.js'
// Harness boundary only. Engines own their payloads, launch options and native state.
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { prepare } from './transport.js'
import { essential } from './frame.js'
import { compactRuntime, compactSelections } from './compact.js'
import { localTitle, prefix } from './cache.js'
import { plainTurn } from './recovery.js'
import { suffix, continuationHint } from './continuation.js'
import {inputBytes,budget,sampleInput,sampleKey} from './core/budget.js'
export {budget,sampleInput}
export function filter(r, b, h, engine) {
  const secret = engine.modeKey
  const job = {
    body: b,
    path: '/v1/chat/completions',
    marked: true,
    frameProof: h['x-colibri-frame'],
    selectionProof: h['x-colibri-selections'],
    runtimeProof: h['x-colibri-runtime'],
    ptc: h['x-colibri-ptc'] === '1',
  }
  prepare(job, { tools: engine.toolReports?.get(h['x-colibri-tools-id'])?.policy?.tools??r.cfg.tools, leanTools: true }, { path: b.model })
  essential(job, secret)
  compactSelections(job, secret)
  compactRuntime(job, secret)
  delete r.prefixNote
  if (/^[a-f0-9]{32}$/.test(h['x-colibri-session'] || '') && r.id === b.model) {
    if (r.prefixState?.model !== r.id) delete r.prefixState
    const state = (r.prefixState ??= { model: r.id, modeKey: secret, cfg: { cacheAffinity: true } })
    job.sessionKey = h['x-colibri-session']
    const note = prefix(state, job)
    if (note) r.prefixNote = note
  }
  const counts = { received: job.originalCount, sent: b.tools?.length || 0 }
  for(const key of ['composition','inputSize','prefixChanges','frameSaved','selectionsRemoved','runtimeSaved','runtimeRemoved','stabilized'])
    if(job[key])counts[key]=job[key]
  if (job.savedChars) counts.savedChars = job.savedChars
  engine.toolReports?.get(h['x-colibri-tools-id'])?.(counts.received, counts.sent)
  return counts
}
async function* lines(response) {
  let str = ''
  const decoder = new TextDecoder()
  for await (const buf of response.body) {
    str += decoder.decode(buf, { stream: true })
    const parts = str.split('\n')
    str = parts.pop()
    if (str.length > 8388608 || (parts.length && parts.some(line=>line.length>8388608))) throw Error('Too big an event.')
    for (const p of parts) if (p.trim()) yield p.trim()
  }
  str += decoder.decode()
  if (str.trim()) yield str.trim()
}
// Only token counts returned by the engine. A short prefill is not a cache measurement.
export function cachedCount(key,usage,timings){
  const n=usage?.prompt_tokens
  if(!Number.isSafeInteger(n)||n<0)return
  const value=usage.prompt_tokens_details?.cached_tokens??usage.input_tokens_details?.cached_tokens??
    usage.prompt_cache_hit_tokens??usage.cached_tokens??
    (key==='llamacpp'||key==='unsloth'?timings?.cache_n:undefined)
  if(Number.isSafeInteger(value)&&value>=0&&value<=n)return value
}
export async function generate(r, body, signal, emit, trial = false, policy = {}) {
  const t = performance.now(),
    p = r.profile
  const b = {
    ...body,
    stream: true,
    stream_options: { include_usage: true },
    messages: body.messages.slice(),
  }
  if (!b.messages.length) throw Error('Missing message.')
  delete b.reasoning_effort
  delete b.enable_thinking
  delete b.thinking
  delete b.think
  delete b.reasoning
  if (b.chat_template_kwargs && typeof b.chat_template_kwargs === 'object') {
    const kwargs = { ...b.chat_template_kwargs }
    for (const key of ['enable_thinking', 'reasoning_effort', 'thinking']) delete kwargs[key]
    if (Object.keys(kwargs).length) b.chat_template_kwargs = kwargs
    else delete b.chat_template_kwargs
  }
  if (p.temperature != null && !trial) b.temperature = p.temperature
  if (p.top_p != null) b.top_p = p.top_p
  const limits = [b.max_completion_tokens, b.max_tokens].filter((x) => x != null)
  if (limits.some((x) => !Number.isSafeInteger(x) || x <= 0)) throw Error('Invalid response limit.')
  const wire = limits.length ? Math.min(...limits) : undefined
  if (limits.length > 1) b.max_completion_tokens = wire
  const auto = policy.auto ?? wire == null
  const cap = policy.cap
  if (cap != null && (!Number.isSafeInteger(cap) || cap < 1)) throw Error('Invalid response limit.')
  if (cap != null) b.max_completion_tokens = Math.min(cap, wire > 0 ? wire : cap)
  // Harness can clamp a turn before LIM removes tool schemas and runtime context.
  // Only a matched automatic session may discard that estimate. Never infer
  // automatic mode from the numeric value of a small limit.
  const plain = !trial && !p.thinking && !b.tool_choice && !b.function_call &&
    plainTurn({body: {...b, max_tokens: undefined, max_completion_tokens: undefined},
      path: '/v1/chat/completions', marked: true, autoOutput: auto, outputCap: cap},
      {continuity: true})
  if (plain && policy.auto === true && !p.max && limits.length === 1) {
    delete b.max_tokens
    delete b.max_completion_tokens
  }
  const resume =
    plain && p.continuation && !p.max && (limits.length < 2 || wire >= 32)
  const totals = {},
    meter = { calls: 0 }
  let all = '',
    reason = 'stop',
    tool = false
  // For a one-token cutoff, replay the original plain turn once. A streamed
  // fragment cannot be retracted, so only emit a verified matching suffix.
  let replay=false
  const joinTail=(previous,value,n)=>replay
    ? (value.startsWith(previous)?value.slice(previous.length):'')
    : suffix(previous,value,n)
  let measuredBytes=policy.inputSize
  for (let run = 0; run < 3; run++) {
    if(!run)meter.samples=r.estimator?.key===sampleKey(r,b)?r.estimator.ratios.length:0
    const bytes=measuredBytes||inputBytes(b)
    if(!run)meter.initialBytes=bytes
    const n = budget(r, b,bytes)
    const previous = all
    let joined = false
    b.max_tokens = n
    delete b.max_completion_tokens
    if(r.key==='exo')await r.driver.authorize(r,signal)
    const { path, body: out, native } = r.driver.chat(r, { ...b })
    const requested = native
      ? out.think
      : (out.reasoning_effort ?? out.enable_thinking ?? out.chat_template_kwargs?.enable_thinking)
    meter.thinkingRequest = requested ?? 'default'
    r.diskRead=r.pagedRead=false
    const payload = JSON.stringify(out)
    if (!run && policy.inspect) policy.inspect(shape(out, Buffer.byteLength(payload),policy.received))
    const first=r.firstInference===true
    r.firstInference=false
    const response = await fetch('http://127.0.0.1:' + r.port + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...r.auth },
      body: payload,
      signal,
      redirect: 'error',
    })
    if (!response.ok) {
      if (['strata','unsloth'].includes(r.key) && [401, 403].includes(response.status)) r.verified = false
      await response.body?.cancel()
      throw Error(
        'Request rejected by ' + r.d.name + ' · HTTP ' + response.status + '. Verify model and profile.',
      )
    }
    meter.calls++
    const measured = {}
    let lastContent = 0
    let text = '',
      complete = false,
      index = 0
    for await (const line of lines(response)) {
      if (!native && !line.startsWith('data:')) continue
      const src = native ? line : line.slice(5).trim()
      if (src === '[DONE]') break
      if (!src) continue
      const o = JSON.parse(src)
      policy.activity?.()
      if (o.error) throw Error('The engine interrupted the response.')
      const c = o.choices?.[0]
      if (c?.finish_reason || o.done) {
        complete = true
        reason = c?.finish_reason || o.done_reason || 'stop'
      }
      const usage =
        native && o.done ? { prompt_tokens: o.prompt_eval_count, completion_tokens: o.eval_count } : o.usage
      if (usage) {
        const reasoning = usage.completion_tokens_details?.reasoning_tokens
        if (Number.isSafeInteger(reasoning) && reasoning >= 0 && reasoning <= usage.completion_tokens) {
          meter.reasoningTokens = reasoning
          if (reasoning > 0) meter.reasoning = true
        }
        for (const k of ['prompt_tokens', 'completion_tokens'])
          if (Number.isSafeInteger(usage[k]) && usage[k] >= 0) measured[k] = usage[k]
        const toolCount = usage.prompt_tokens_details?.tool_tokens
        if (!run && Number.isSafeInteger(toolCount) && toolCount >= 0 && toolCount <= usage.prompt_tokens)
          meter.toolTokens = toolCount
        const count = cachedCount(r.key,usage,o.timings)
        if(r.key==='splash'&&!run&&count>0&&count<=usage.prompt_tokens&&usage.prompt_tokens_details?.state_source==='disk')meter.fromDisk=count
        if (Number.isSafeInteger(count) && count >= 0 && count <= usage.prompt_tokens) measured.cached = count
        if (o.prompt_eval_duration > 0) meter.prefillMs = o.prompt_eval_duration / 1e6
        else if (usage.prompt_eval_duration > 0) meter.prefillMs = usage.prompt_eval_duration * 1000
        if (o.timings?.prompt_per_second > 0) meter.prefillRate = o.timings.prompt_per_second
        if (usage.prompt_tokens_per_second > 0) meter.prefillRate = usage.prompt_tokens_per_second
        if (o.timings?.prompt_ms > 0) meter.prefillMs = o.timings.prompt_ms
        if (o.timings?.predicted_per_second > 0) meter.nativeRate = o.timings.predicted_per_second
        if (usage.generation_tokens_per_second > 0) meter.nativeRate = usage.generation_tokens_per_second
        if (o.eval_duration > 0) meter.nativeRate = (o.eval_count * 1e9) / o.eval_duration
      }
      const delta = native
        ? {
            content: o.message?.content,
            reasoning_content: o.message?.thinking,
            tool_calls: o.message?.tool_calls?.map((x) => ({
              index: index++,
              id: 'call_' + randomUUID(),
              type: 'function',
              function: { name: x.function.name, arguments: JSON.stringify(x.function.arguments || {}) },
            })),
          }
        : c?.delta
      if (!delta) continue
      if (
        run &&
        (delta.tool_calls?.length ||
          delta.reasoning_content ||
          delta.reasoning ||
          delta.reasoning_details?.length)
      )
        throw Error('Recovery incompatible with tools or reasoning.')
      if (delta.tool_calls?.length) {
        if (!b.tools?.length) throw Error('Tools not enabled.')
        tool = true
      }
      if (delta.reasoning_content || delta.reasoning || delta.reasoning_details?.length)
        meter.reasoning = true
      if (delta.content) {
        if(delta.content.trim())meter.fragments=(meter.fragments||0)+1
        if (meter.first == null && delta.content.trim()) meter.first = performance.now() - t
        lastContent = performance.now() - t
        if (meter.first != null) meter.generation = Math.max(0, lastContent - meter.first)
        text += delta.content
        if (run && !joined) {
          if (text.length < 128 || (text.length < 2048 && previous.includes(text))) continue
          const tail = joinTail(previous, text, n)
          if (!tail.trim()) {
            meter.resumeStatus = 'repeat-or-boundary'
            reason = 'length'
            complete = true
            break
          }
          text = tail
          joined = true
          await emit({ content: tail })
          continue
        }
      }
      if (!run || delta.content) await emit(delta)
    }
    if (!complete) throw Error('Flow interrupted before completion.')
    if (run && !joined && !meter.resumeStatus) {
      const tail = joinTail(previous, text, n)
      if (!tail.trim()) {
        meter.resumeStatus = 'repeat-or-boundary'
        reason = 'length'
      } else {
        text = tail
        await emit({ content: text })
      }
    }
    if (!run && lastContent - meter.first >= 50 && measured.completion_tokens >= 16 && !meter.reasoning)
      meter.decodeRate = ((measured.completion_tokens - 1) * 1000) / (lastContent - meter.first)
    for (const k of ['prompt_tokens', 'completion_tokens']) {
      if (measured[k] == null || (run && totals[k] == null)) delete totals[k]
      else totals[k] = (totals[k] || 0) + measured[k]
    }
    if(r.diskRead){meter.diskRead=true;if(first)meter.firstDisk=true}
    if(r.pagedRead)meter.pagedRead=true
    if (!run) meter.cached = measured.cached
    else if (meter.cached != null && measured.cached != null) meter.cached += measured.cached
    else delete meter.cached
    if (run) {
      meter.resumeInput = totals.prompt_tokens == null ? undefined : totals.prompt_tokens - meter.initialInput
      meter.resumeOutput =
        totals.completion_tokens == null ? undefined : totals.completion_tokens - meter.initialOutput
    } else {
      meter.initialInput = measured.prompt_tokens
      meter.initialOutput = measured.completion_tokens
    }
    if (meter.resumeStatus) break
    if (tool) {
      reason = 'tool_calls'
      break
    }
    if (
      reason !== 'length' ||
      !resume || replay ||
      trial ||
      run === 2 ||
      !text.trim() ||
      all.endsWith(text) ||
      b.tools?.length ||
      meter.reasoning
    )
      break
    all += text
    if (
      Buffer.byteLength(all) > 524288 ||
      !measured.prompt_tokens ||
      !measured.completion_tokens ||
      measured.completion_tokens > n
    )
      break
    const room =
      Math.min(r.context || p.ctx, p.ctx) - measured.prompt_tokens - measured.completion_tokens - 128
    if (room < 128) break
    replay=run===0 && measured.completion_tokens===1 && text.length<=32
    const next = replay ? body.messages.slice() : [
      ...body.messages,
      { role: 'assistant', content: all },
      { role: 'user', content: continuationHint(all, Math.min(4096, room)) },
    ]
    try {
      measuredBytes=inputBytes({...b,messages:next})
      if (budget(r, { ...b, max_tokens: Math.min(4096, room), messages: next },measuredBytes) < 96) break
    } catch {
      break
    }
    b.max_tokens = Math.min(4096, room)
    b.messages = next
  }
  if (!b.tools?.length) meter.toolTokens = 0
  meter.ms = performance.now() - t
  if (meter.calls > 1) {
    delete meter.reasoningTokens
    delete meter.decodeRate
    delete meter.prefillRate
    delete meter.prefillMs
    delete meter.nativeRate
  }
  if (meter.cached != null && !(meter.cached <= totals.prompt_tokens)) delete meter.cached
  if (meter.cached != null) totals.prompt_tokens_details = { cached_tokens: meter.cached }
  if (totals.prompt_tokens != null && totals.completion_tokens != null)
    totals.total_tokens = totals.prompt_tokens + totals.completion_tokens
  return {
    ...meter,
    reason,
    usage: totals,
    rate: totals.completion_tokens ? (totals.completion_tokens * 1000) / meter.ms : undefined,
  }
}
export async function openGateway(manager, r, port = r.d.gateway) {
  const server = createServer(async (req, res) => {
    const send = (status, value) => {
      res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
      res.end(JSON.stringify(value))
    }
    const h = req.headers
    if (
      !['127.0.0.1:' + server.address()?.port, 'localhost:' + server.address()?.port].includes(h.host) ||
      h.origin ||
      h['sec-fetch-site'] === 'cross-site'
    )
      return send(403, {})
    if (req.url === '/v1/models' && req.method === 'GET')
      return send(200, {
        object: 'list',
        data: r.models.map((x) => ({
          object: 'model',
          id: x.id,
          owned_by: r.key,
          context_length: Math.min(r.cfg.profiles[x.id]?.ctx || 8192, x.cap || Infinity),
        })),
      })
    if (req.url !== '/v1/chat/completions' || req.method !== 'POST') return send(404, {})
    const secret = manager.engine.modeKey
    const title = h['x-colibri-title'] === secret
    const auxiliary=!!secret&&(h['x-colibri-checkpoint']===secret||h['x-colibri-native']===secret)
    if (!secret||(!auxiliary&&!title&&h['x-colibri-mode']!==secret))
      return send(403, { error: { message: 'Use Local Inference Manager.' } })
    const ac = new AbortController()
    res.once('close', () => ac.abort())
    let locked = false, finish
    try {
      if(!title&&r.key==='exo'){
        if((r.queueSize||0)>=8)throw Error('EXO request queue is full.')
        r.queueSize=(r.queueSize||0)+1
        const previous=r.tail||Promise.resolve()
        r.tail=new Promise(done=>{finish=()=>{r.queueSize--;done()}})
        await previous
        ac.signal.throwIfAborted()
      }
      if (!title) {
        if (manager.busy || manager.inflight || manager.active !== r.key)
          throw Error('Engine busy or inactive.')
        locked = true
        manager.inflight = true
        manager.lastStreamActivity=Date.now()
        manager.streamPhase="Preparing request"
      }
      let size = 0
      const bufs = []
      for await (const buf of req) {
        if ((size += buf.length) > 33554432) throw Error('Message too big.')
        bufs.push(buf)
      }
      const b = JSON.parse((bufs.length===1?bufs[0]:Buffer.concat(bufs)).toString())
      if (title) return localTitle(b, res)
      if (!r.models.some((x) => x.id === b.model) || !Array.isArray(b.messages) || !b.stream)
        throw Error('Check model and stream in Harness.')
      if(!auxiliary&&!takeRequest(manager.engine,h['x-colibri-tools-id']))
        return send(409,{error:{message:'Duplicate request. Check the last response before sending again.'}})
      if(r.key==='exo'&&!r.alive)throw Error('Select EXO in chat or start it in Overview to rejoin the cluster.')
      r.chatError = null
      if(r.key==="exo")delete r.exoLoadError
      const onLoadFailure = manager.engine.toolReports?.get(h['x-colibri-tools-id'])?.onLoadFailure
      if(auxiliary){
        const strategy=manager.policy?.(r.key,b.model)?.strategy
        if(b.model!==r.id||!r.alive||r.dirty||
          !(strategy==='native'&&h['x-colibri-native']===secret||strategy==='auto'&&h['x-colibri-checkpoint']===secret))
          throw Error('Unauthorized summary or unready model.')
        for(const name of ['tools','functions','tool_choice','function_call','parallel_tool_calls'])delete b[name]
      }
      if (
        r.key === 'ollama' &&
        r.id === b.model &&
        r.last?.at &&
        r.profile.keep !== 0 &&
        Date.now() - r.last.at >= (r.profile.keep ?? 5) * 60000
      )
        r.id = ''
      if (!r.alive || r.id !== b.model || r.dirty) {
        try {
          manager.streamPhase='Loading model'
          if(r.key==='strata')r.cancelSignal=ac.signal
          try{await r.activate(b.model)}finally{if(r.key==='strata')delete r.cancelSignal}
        } catch (error) {
          if (!ac.signal.aborted) {
            if(r.key==='exo')r.exoLoadError={model:b.model,message:error.message}
            onLoadFailure?.()
          }
          throw error
        }
        r.dirty = false
        r.cfg.selected = b.model
        manager.remember?.(r.key)
      }
      ac.signal.throwIfAborted()
      // Compare prefixes only after the actual model and service are known.
      const received=b.messages.length
      if (!auxiliary && r.key==='omlx' && r.confirmed!==b.model && !r.phases?.load)
        await checkAllocation(undefined,r.protection?.mode())
      if (locked) manager.streamPhase='Processing prompt'
      const counts = auxiliary?{}:filter(r, b, h, manager.engine)
      const info = {
        model: b.model,
        object: 'chat.completion.chunk',
        id: 'chatcmpl-' + randomUUID(),
        created: Math.floor(Date.now() / 1000),
      }
      const write = async (delta, finish_reason = null, usage) => {
        if (!res.headersSent)
          res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' })
        if (
          !res.write(
            'data: ' +
              JSON.stringify({ ...info, choices: [{ index: 0, delta, finish_reason }], usage }) +
              '\n\n',
          )
        )
          await once(res, 'drain', { signal: ac.signal })
      }
      const explicit = b.max_tokens != null || b.max_completion_tokens != null
      let snapshot
      const m = await generate(r, b, ac.signal, write, auxiliary, {
        received,
        inspect: auxiliary ? null : value => { snapshot = value },
        activity:()=>{manager.lastStreamActivity=Date.now();manager.streamPhase='Receiving response'},
        inputSize:counts.inputSize,
        auto: !explicit || (!!secret && h['x-colibri-auto-output'] === secret),
        cap: h['x-colibri-output-cap'] == null ? undefined : Number(h['x-colibri-output-cap']),
      })
      if(m.fromDisk!=null&&!tokenEvidence(m).fromDisk)delete m.fromDisk
      if(auxiliary){
        await write({},m.reason,m.usage)
        res.end('data: [DONE]\n\n')
        return
      }
      if(!ac.signal.aborted&&m.calls===1&&m.reason==='stop')sampleInput(r,b,m.initialInput,m.initialBytes)
      if (!ac.signal.aborted) delivered(r,h['x-colibri-session'],b.model,snapshot,{...m,...counts})
      if(!auxiliary&&!ac.signal.aborted)r.protection?.turn(r,m.ms)
      r.unverified = false
      r.confirmed = r.id
      r.last = {
        ...m,
        ...counts,
        samples:m.samples,
        phases: r.phases,
        prefixNote: r.prefixNote,
        inference: {kvUnavailable:r.kvFlags===false,storage:r.profile.storage,diskEntries:r.diskEntries,flash:r.profile.flash,kv:r.kvFlags===false?undefined:r.profile.kv,actualKV:r.precisionReport?.id===b.model?r.precisionReport.kv:undefined,compression:r.profile.compression,converted:r.kvReport,
          reported:r.attentionReport?.id===b.model?r.attentionReport.flash:undefined,
          format:r.models.find(row=>row.id===b.model)?.format},
        id: b.model,
        at: Date.now(),
        unexpectedThinking: !!m.reasoning && [false, 'off', 'none'].includes(m.thinkingRequest),
      }
      if (m.reason === 'length' && m.reasoning && m.first == null)
        r.chatError =
          'The reasoning has exhausted the limit before the answer. Increase the output limit or check the engine profile.'
      await write({}, m.reason, Object.keys(m.usage).length ? m.usage : undefined)
      res.end('data: [DONE]\n\n')
    } catch (e) {
      if (locked && !ac.signal.aborted) {
        const cause = e?.cause?.code || e?.code
        const failure = res.headersSent ? 'Stream interrupted. Check partial output before retrying.'
          : cause==='ECONNREFUSED' ? 'Engine unavailable. Check Service and the selected model.'
          : /Context almost full|reasoning|Invalid response limit|Flow interrupted/.test(e.message) ? e.message
          : 'Sending failed. Verify model and service.'
        r.chatError = r.exoLoadError?.message || failure
      }
      if (!res.destroyed) {
        if (res.headersSent) res.destroy()
        else send(400, { error: { message: e instanceof SyntaxError ? 'Invalid answer.' : e.message } })
      }
    } finally {
      if (locked) {manager.inflight=false;delete manager.lastStreamActivity;delete manager.streamPhase
        if(r.key==='splash'&&r.ready&&r.driver?.refresh)void r.driver.refresh(r).catch(()=>{})}
      finish?.()
    }
  })
  server.listen(port, '127.0.0.1')
  await once(server, 'listening')
  return server
}
