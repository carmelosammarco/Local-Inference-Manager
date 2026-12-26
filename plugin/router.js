import {takeRequest,shape} from './health.js'
import { layout } from './drivers/layout.js'
import { quietCheckpoint } from './checkpoint.js'
import { eligible, continueResponse } from './continuation.js'
import { candidate, inspectStart } from './recovery.js'
import { localTitle } from './cache.js'
import { observe } from './transport.js'
import { Agent, createServer, request } from 'node:http'
import { dirname, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { pipeline } from 'node:stream/promises'
import { once } from 'node:events'
import { aborted } from 'node:util'

const host = '127.0.0.1'
const maxBytes = 32 * 1024 * 1024
export function failure(status, message) {
  return Object.assign(new Error(message), { status })
}

// Keep the old public ID even when a new checkpoint sorts earlier.
export function catalog(rows, aliases = {}, preferred) {
  const paths = layout()
  const used = new Set(Object.values(aliases))
  const seen = new Set()
  const next = { ...aliases }
  const models = rows.map((row) => ({ ...row }))
  for (const m of [...models].sort((a, b) => Number(b.path === preferred) - Number(a.path === preferred))) {
    if (m.error) continue
    if (typeof m.id !== 'string' || !m.id.trim() || m.id.length > 200 || /[\s\x00-\x1f]/.test(m.id)) {
      m.error = 'Invalid model ID'
      continue
    }
    m.nativeId = m.id
    const hash = createHash('sha256')
      .update(m.path + '\0' + m.id)
      .digest('hex')
    let id = next[hash]
    if(!id&&dirname(m.path).endsWith('/LLMs')){
      const legacy=resolve(dirname(m.path),'../colibri/LLMs',m.path.slice(dirname(m.path).length+1))
      const code=createHash('sha256').update(legacy+'\0'+m.id).digest('hex')
      if(next[code]&&!seen.has(next[code]))id=next[code]
    }
    if (!id && paths.moved && m.path.startsWith(paths.modern + '/')) {
      const suffix = m.path.slice(paths.modern.length).replace(/^\/colibri\/LLMs\//, '/')
      const legacy = createHash('sha256')
        .update(paths.old + suffix + '\0' + m.id)
        .digest('hex')
      if (next[legacy] && !seen.has(next[legacy])) {
        id = next[legacy]
        delete next[legacy]
      }
    }
    // Preserve the registered 3.0.5 ID when the same model moves into its weight folder.
    if (
      !id &&
      m.ggufSource &&
      dirname(m.ggufSource) === resolve(m.path) &&
      !rows.some((r) => r.path === m.path + '.colibri')
    ) {
      const legacy = createHash('sha256')
        .update(m.path + '.colibri\0' + m.id)
        .digest('hex')
      if (next[legacy] && !seen.has(next[legacy])) {
        id = next[legacy]
        delete next[legacy]
      }
    }
    if (!id || seen.has(id)) {
      id = m.id
      if (used.has(id)) id += '-' + hash.slice(0, 8)
      while (used.has(id)) id += 'x'
    }
    used.add(id)
    seen.add(id)
    next[hash] = m.id = id
  }
  return { models, aliases: next }
}
function listed(e, m) {
  return !m.error && (e.cfg.multi !== false || m.path === (e.running?.selected || e.cfg.selected))
}
export function lookup(e, id) {
  return e.models.find((m) => m.id === id && listed(e, m))
}
export function entries(e) {
  return e.models
    .filter((m) => listed(e, m))
    .map((m) => {
      const active = e.child && e.id === m.id
      const context = active ? e.metrics?.context : e.cfg.profiles[m.path]?.ctx
      return {
        object: 'model',
        id: m.id,
        owned_by: 'colibri',
        name: m.label,
        created: 0,
        ...(active ? e.card : {}),
        ...(context ? { context_length: context, max_model_len: context } : {}),
      }
    })
}
export async function listen(server, port) {
  server.listen({ host, port, exclusive: true })
  await once(server, 'listening')
  return server.address().port
}
export async function freePort() {
  const temp = createServer()
  const port = await listen(temp, 0)
  await new Promise((resolve) => temp.close(resolve))
  return port
}
function json(res, status, body) {
  if (res.destroyed || res.writableEnded) return
  if (res.headersSent) {
    res.destroy()
    return
  }
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify(body))
}
async function readJson(req) {
  if (!/^application\/json\b/i.test(req.headers['content-type'] || ''))
    throw failure(415, 'Required application/json')
  const chunks = []
  let size = 0
  for await (const buf of req.iterator({ destroyOnReturn: false })) {
    size += buf.length
    if (size > maxBytes) {
      req.resume()
      throw failure(413, 'Request over 32 MiB')
    }
    chunks.push(buf)
  }
  const raw = chunks.length === 1 ? chunks[0] : Buffer.concat(chunks, size)
  try {
    return { raw, body: JSON.parse(raw.toString('utf8')) }
  } catch {
    throw failure(400, 'Invalid JSON')
  }
}
async function sendUpstream(e, job, timing) {
  const { body, path, signal, marked, boundary } = job
  signal.throwIfAborted()
  if (e.id !== body.model || !e.child) throw failure(503, 'Requested model not ready')
  let bytes = job.raw || Buffer.from(JSON.stringify(body))
  if (marked && job.sessionKey && !job.wireShape) job.wireShape = shape(body, bytes.length,job.receivedMessages)
  e.pool ??= new Agent({ keepAlive: true, maxSockets: 1, maxFreeSockets: 1, timeout: 10000 })
  timing.send = performance.now()
  const outgoing = request(e.url + path, {
    method: 'POST',
    signal,
    agent: e.pool,
    headers: {
      'content-type': 'application/json',
      'content-length': bytes.length,
      accept: body.stream ? 'text/event-stream' : 'application/json',
      ...(marked && boundary ? { 'x-colibri-boundary': '1' } : {}),
      ...e.auth,
    },
  })
  outgoing.setNoDelay(true)
  outgoing.setTimeout(600000, () => outgoing.destroy(failure(504, 'Engine inactive for 10 minutes')))
  const answer = once(outgoing, 'response', { signal })
  outgoing.end(bytes)
  bytes = null
  if (marked) job.raw = null
  const [upstream] = await answer
  timing.headers = performance.now()
  timing.reused = outgoing.reusedSocket
  return upstream
}
export async function forward(e, job, timing) {
  const { signal, marked, res } = job
  let upstream = await sendUpstream(e, job, timing)
  let source = upstream
  function commitHeaders(response) {
    if (res.headersSent) return
    const headers = { 'cache-control': 'no-store', 'x-accel-buffering': 'no' }
    for (const key of ['content-type', 'x-request-id', 'retry-after', 'content-encoding'])
      if (response.headers[key]) headers[key] = response.headers[key]
    res.writeHead(response.statusCode, headers)
    res.flushHeaders()
  }
  const type = upstream.headers['content-type'] || ''
  const settings = e.running?.profiles?.[e.running.selected]
  if (
    upstream.statusCode === 200 &&
    !upstream.headers['content-encoding'] &&
    /^(text\/event-stream|application\/json)/i.test(type) &&
    candidate(job, e.cfg) &&
    settings?.temp !== 0
  ) {
    const json = /^application\/json/i.test(type)
    // Keep cold prefill visible to the client without forwarding a partial answer.
    if (!json) commitHeaders(upstream)
    const ping = () => {
      if (!res.destroyed && !res.writableNeedDrain) res.write(': keepalive\n\n')
    }
    const probe = await inspectStart(upstream, json, ping)
    source = probe.stream
    if (probe.retry) {
      signal.throwIfAborted()
      timing.retry = 'fallback'
      timing.retryCause = probe.cause
      const attempt = {}
      try {
        if (e.liveJob) e.liveJob = { progress: Date.now() }
        // Only vary implicit sampling. Keep the same prompt, KV slot and output budget.
        const adjust =
          e.cfg.adaptiveRetry &&
          settings?.temp == null &&
          job.body.temperature == null &&
          job.body.top_p == null &&
          job.body.top_k == null &&
          job.body.min_p == null &&
          process.env.COLI_TEMP == null
        const retryJob = adjust ? { ...job, raw: null, body: { ...job.body, temperature: 1, top_p: 1 } } : job
        timing.retrySampling = adjust ? 'adaptive' : 'unchanged'
        const second = await sendUpstream(e, retryJob, attempt)
        if (
          second.statusCode === 200 &&
          second.headers['content-type'] === type &&
          !second.headers['content-encoding']
        ) {
          const next = await inspectStart(second, json, ping)
          source.destroy()
          upstream = second
          source = next.stream
          timing.retry = next.retry ? 'exhausted' : 'sent'
          timing.retryStart = attempt.send
          timing.reused = attempt.reused
        } else second.destroy()
      } catch {
        signal.throwIfAborted()
        // No second response committed. Preserve the first one on transport errors.
      }
    }
  }
  signal.throwIfAborted()
  const compacted = Number(upstream.headers['x-colibri-compacted-messages'])
  if (marked && Number.isSafeInteger(compacted) && compacted > 0) timing.compacted = compacted
  const headers = upstream.headers
  commitHeaders(upstream)
  // A downstream close may precede the pipeline's own close listener.
  const capture =
    marked &&
    !headers['content-encoding'] &&
    /^(text\/event-stream|application\/json)/i.test(headers['content-type'] || '')
  if (
    capture &&
    upstream.statusCode === 200 &&
    !timing.compacted &&
    eligible(job, e.cfg, e.metrics, settings)
  ) {
    const json = /^application\/json/i.test(headers['content-type'])
    if (json === !job.body.stream)
      source = continueResponse(source, json, job, e.metrics, timing, async (next) => {
        signal.throwIfAborted()
        if (e.liveJob) e.liveJob = { progress: Date.now(), resume: timing.resumeAttempts }
        return sendUpstream(e, next, {})
      })
  }
  const done = capture
    ? pipeline(source, observe(timing, /^application\/json/i.test(headers['content-type'])), res)
    : pipeline(source, res)
  await Promise.race([done, aborted(signal, res)])
  if (signal.aborted) {
    upstream.destroy()
    signal.throwIfAborted()
  }
}
export async function gateway(e) {
  const server = createServer({ requestTimeout: 60000, headersTimeout: 12000 }, (req, res) => {
    handle(e, req, res).catch((err) => {
      const status = err.status || 502
      json(res, status, {
        error: {
          message: err.status ? err.message : 'Communication with Colibrì interrupted',
          type: status < 500 ? 'invalid_request_error' : 'server_error',
          code: status === 404 ? 'model_not_found' : 'colibri_error',
        },
      })
    })
  })
  server.maxConnections = 40
  e.port = await listen(server, e.port)
  e.server = server
  server.on('error', (err) => {
    e.error = err.message
  })
}
async function handle(e, req, res) {
  if (
    ![host + ':' + e.port, 'localhost:' + e.port].includes(req.headers.host) ||
    req.headers.origin ||
    ['cross-site', 'same-site'].includes(req.headers['sec-fetch-site'])
  )
    throw failure(403, 'Only local requests')
  if (process.env.COLI_API_KEY && req.headers.authorization !== 'Bearer ' + process.env.COLI_API_KEY)
    throw failure(401, 'Local key required')
  const path = req.url.split('?')[0]
  if (req.method === 'GET') {
    if (path === '/health') {
      const data = e.child ? await e.read('/health') : null
      return json(res, data?.status === 'ok' ? 200 : 503, data || { status: 'idle', router: true })
    }
    if (path === '/v1/models' || path.startsWith('/v1/models/')) {
      if (Date.now() - e.scanned > 4000 && !e.pending && !e.control && !e.scanning) {
        e.scanning = true
        try {
          await e.dispatch('rescan')
        } finally {
          e.scanning = false
        }
      }
      const data = entries(e)
      if (path === '/v1/models') return json(res, 200, { object: 'list', data })
      const found = data.find((m) => encodeURIComponent(m.id) === path.slice(11) || m.id === path.slice(11))
      if (found) return json(res, 200, found)
    }
    throw failure(404, 'Resource not available')
  }
  if (req.method !== 'POST' || !['/v1/chat/completions', '/v1/completions'].includes(path))
    throw failure(404, 'Unsupported endpoint')
  if (e.pending >= 9 || e.control) throw failure(429, 'Engine busy. Try again soon.')
  const received = performance.now()
  if (+req.headers['content-length'] > maxBytes) throw failure(413, 'Request over 32 MiB')
  if ((e.receiving || 0) + e.pending >= 9) throw failure(429, 'Request queue is full.')
  e.receiving = (e.receiving || 0) + 1
  let { body, raw } = await readJson(req).finally(() => e.receiving--)
  if (!body || typeof body.model !== 'string') throw failure(400, 'Indicates a local model')
  if (!lookup(e, body.model)) throw failure(404, 'Model not available. Update the catalog.')
  const title = !!e.modeKey && req.headers['x-colibri-title'] === e.modeKey
  const marked = !!e.modeKey && req.headers['x-colibri-mode'] === e.modeKey
  const checkpoint = !!(
    !title &&
    !marked &&
    e.modeKey &&
    req.headers['x-colibri-checkpoint'] === e.modeKey &&
    path === '/v1/chat/completions'
  )
  if (e.manager) {
    const native = (e.manager.policy?.('colibri',body.model)?.strategy??e.cfg.strategy) === 'native' && !!e.modeKey && req.headers['x-colibri-native'] === e.modeKey
    if (path !== '/v1/chat/completions' || (!marked && !title && !checkpoint && !native))
      throw failure(403, 'Use Local Inference Manager.')
    if (e.manager.active !== 'colibri' && !title) throw failure(409, 'Colibrì engine not active.')
  }
  if (checkpoint && quietCheckpoint(body, lookup(e, body.model), e.cfg)) raw = null
  if (title && !marked && path === '/v1/chat/completions') return localTitle(body, res)
  if (e.pending >= 9 || e.control) throw failure(429, 'Request queue is full.')
  const controller = new AbortController()
  const cancel = () => {
    if (!res.writableFinished) controller.abort()
  }
  res.once('close', cancel)
  if (res.destroyed) return
  // A filtered chat must be encoded again. Drop the original body buffer
  // before queueing, especially for large histories waiting on a model load.
  if (marked && path === '/v1/chat/completions' && ('tools' in body || 'functions' in body)) raw = null
  if(e.manager&&marked&&!title&&!takeRequest(e,req.headers['x-colibri-tools-id']))
    throw failure(409,'Duplicate request. Check the last response before sending again.')
  e.pending++
  try {
    await e.dispatch('infer', {
      body,
      raw,
      received,
      queued: performance.now(),
      path,
      res,
      signal: controller.signal,
      outputCap:
        req.headers['x-colibri-output-cap'] == null ? undefined : Number(req.headers['x-colibri-output-cap']),
      autoOutput: !!e.modeKey && req.headers['x-colibri-auto-output'] === e.modeKey,
      title,
      sessionKey:
        marked && /^[a-f0-9]{32}$/.test(req.headers['x-colibri-session'] || '')
          ? req.headers['x-colibri-session']
          : undefined,
      selectionProof: marked ? req.headers['x-colibri-selections'] : undefined,
      reportId: marked ? req.headers['x-colibri-tools-id'] : undefined,
      frameProof: marked ? req.headers['x-colibri-frame'] : undefined,
      runtimeProof: marked ? req.headers['x-colibri-runtime'] : undefined,
      ptc: req.headers['x-colibri-ptc'] === '1',
      marked,
      checkpoint,
    })
  } finally {
    e.pending--
    res.off('close', cancel)
  }
}
