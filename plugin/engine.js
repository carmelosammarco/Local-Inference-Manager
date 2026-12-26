import {recoverShared} from './drivers/layout.js'
import {checkAllocation,delivered} from './health.js'
import { layout, engineLayout } from './drivers/layout.js'
import {
  expertLimits,
  budget,
  expertMax,
  allocation,
  expertEnv,
  override,
  compareExperts,
} from './experts.js'
import { buildMetal, metalStatus, probeMetal, removeMetal, metalEnv, supported } from './metal.js'
import { mtpLimits, checkMtp, mtpEnv, overrideMtp, observeMtp, compareMtp } from './mtp.js'
import { kvLimits, kvEnvironment, observe, lines, cacheResult } from './kv.js'
import { tune, suggestion } from './tune.js'
import { exported, download, planImport } from './profiles.js'
import { essential } from './frame.js'
import { collect, launchEnv } from './monitor.js'
import { compactRuntime, compactSelections } from './compact.js'
import { assignSlot, prefix } from './cache.js'
import { prepare, fitOutput } from './transport.js'
import { randomBytes } from 'node:crypto'
import { catalog, gateway, freePort, failure, forward, lookup } from './router.js'
import { spawn, execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { homedir } from 'node:os'
import { dirname, join, isAbsolute, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { existsSync, readFileSync, mkdirSync, writeFileSync, renameSync } from 'node:fs'
import { createConnection } from 'node:net'
import { setTimeout as wait } from 'node:timers/promises'

import { hardware, measure, suggest } from './performance.js'
import { normalize } from './mode.js'
const run = promisify(execFile)
const root = join(homedir(),'LIM')
const scanner = fileURLToPath(new URL('./scan.py', import.meta.url))
const host = '127.0.0.1'
// Fast checks for small models, bounded backoff on multi-second launches.
export function probeDelay(elapsed) {
  return elapsed < 1500 ? 55 : elapsed < 6000 ? 90 : elapsed < 30000 ? 160 : 450
}
const initial = {
  strategy: 'local',
  essential: true,
  noThinking: true,
  tools: Object.fromEntries(Object.keys(normalize()).map((key) => [key, false])),
  continuity: true,
  dynamicBudget: true,
  autoContinue: true,
  cacheAffinity: true,
  retryFence: true,
  leanTools: true,
  compactRuntime: true,
  compactSelections: true,
  adaptiveRetry: true,
  multi: true,
  preselect: true,
  sync: false,
  root: existsSync(join(root,'Engines'))?join(root,'LLMs'):join(root,'colibri/LLMs'),
  selected: '',
  chooseLater: false,
  profiles: {},
  auto: true,
  recovery: true,
  idle: 0,
}
function check(ok, message) {
  if (!ok) throw Error(message)
}
export const limits = {
  ...kvLimits,
  ...mtpLimits,
  ...expertLimits,
  ram: [1, 65536],
  ctx: [1, 2147483647],
  cap: [0, 2147483647],
  ngen: [1, 2147483647],
  topk: [1, 2147483647],
  topp: [0, 1],
  tokenTopP: [0.000001, 1],
  temp: [0, 10],
  'max-queue': [0, 10000],
  'queue-timeout': [1, 86400],
  'kv-slots': [1, 128],
}
export function profile(input = {}) {
  const clean = {}
  for (const [key, value] of Object.entries(input)) {
    if (value === '' || value == null) continue
    const range = Object.hasOwn(limits, key) && limits[key]
    const n = Number(value)
    check(
      range &&
        ['number', 'string'].includes(typeof value) &&
        String(value).trim() &&
        n >= range[0] &&
        n <= range[1] &&
        (['topp', 'temp', 'tokenTopP'].includes(key) || Number.isInteger(n)),
      'Invalid value for ' + key,
    )
    clean[key] = n
  }
  budget(clean)
  return clean
}
export function validated(model, values) {
  const flags = profile(values)
  checkMtp(model, flags)
  if (model?.maxCtx && flags.ctx > model.maxCtx)
    throw Error('Maximum context for this model: ' + model.maxCtx + ' token')
  if (model?.maxSlots && flags['kv-slots'] > model.maxSlots)
    throw Error('Maximum number of KV slots: ' + model.maxSlots)
  return flags
}
export function args(c, cfg) {
  return [
    '-B',
    '-u',
    join(c, 'coli'),
    'serve',
    '--model',
    cfg.selected,
    '--model-id',
    cfg.id,
    '--host',
    host,
    '--port',
    String(cfg.port),
    ...Object.entries(profile(cfg.profiles[cfg.selected])).flatMap(([k, v]) =>
      k === 'tokenTopP' ||
      Object.hasOwn(kvLimits, k) ||
      Object.hasOwn(mtpLimits, k) ||
      Object.hasOwn(expertLimits, k)
        ? []
        : ['--' + k, String(v)],
    ),
  ]
}
function occupied(port) {
  return new Promise((done) => {
    const s = createConnection({ host, port })
    function finish(v) {
      s.destroy()
      done(v)
    }
    s.once('connect', () => finish(true))
      .once('error', (e) => finish(e.code !== 'ECONNREFUSED'))
      .setTimeout(1200, () => finish(true))
  })
}
function signal(child, sig) {
  if (!child?.pid || child.exitCode !== null || child.signalCode !== null) return
  try {
    process.kill(-child.pid, sig)
  } catch {
    try {
      child.kill(sig)
    } catch {}
  }
}
export class Engine {
  constructor(opts = {}) {
    this.file =
      opts.file || join(process.env.DSH_PROFILE_DIR || join(homedir(), '.dsh'), 'colibri-engine-manager.json')
    this.c = opts.c || process.env.DSH_COLIBRI_C || join(root, existsSync(join(root,'Engines'))?'Engines/colibri':'colibri', 'c')
    this.python =
      opts.python ||
      process.env.DSH_COLIBRI_PYTHON ||
      [
        join(this.c, '../.venv/bin/python3'),
        '/opt/anaconda3/bin/python3',
        '/opt/homebrew/bin/python3',
        '/usr/bin/python3',
      ].find(existsSync)
    this.port = opts.port ?? 8000
    this.modeKey = randomBytes(24).toString('hex')
    this.pending = 0
    this.aliases = {}
    this.observedContexts = new Map()
    this.held = false
    this.scanned = 0
    this.url = 'http://' + host + ':' + this.port
    this.cfg = structuredClone(initial)
    this.state = 'Stopped'
    this.logs = []
    this.models = []
    this.queue = Promise.resolve()
    this.failures = 0
    if (existsSync(this.file)) {
      try {
        const raw = JSON.parse(readFileSync(this.file, 'utf8'))
        const saved=raw.cfg?.root?.endsWith('/colibri/LLMs')?recoverShared(raw,resolve(raw.cfg.root,'../..')):raw
        check(isAbsolute(saved.cfg.root) && saved.cfg.profiles, 'Invalid configuration')
        this.cfg = { ...initial, ...saved.cfg, tools: normalize(saved.cfg.tools ?? initial.tools) }
        if (!['auto', 'native'].includes(this.cfg.strategy)) this.cfg.strategy = 'local'
        this.aliases = saved.aliases || {}
        this.good = saved.good
        engineLayout(this)
      } catch {
        this.corrupt = true
        this.error = 'Unable to read preferences. Verification ' + this.file
      }
    }
  }
  log(message) {
    this.logs.push(new Date().toLocaleTimeString('en-US') + '  ' + message.slice(0, 320))
    if (this.logs.length > 65) this.logs.shift()
  }
  save(cfg, good = this.good) {
    check(!this.corrupt, this.error)
    mkdirSync(dirname(this.file), { recursive: true })
    const tmp = this.file + '.' + process.pid + '.tmp'
    writeFileSync(tmp, JSON.stringify({ cfg, good, aliases: this.aliases }, null, 2), { mode: 0o600 })
    renameSync(tmp, this.file)
    this.cfg = cfg
    this.good = good
  }
  async scan(path = this.cfg.root, persist = true) {
    check(isAbsolute(path), 'Use an absolute path')
    const { stdout } = await run(this.python, ['-IB', scanner, this.c, resolve(path)], {
      env: { ...process.env, LIM_SHARED_CATALOG:this.manager?.cfg?.sharedLayout?'1':'0', DSH_COLIBRI_PROBE: JSON.stringify(this.scanCache || {}) },
      timeout: 15000,
      cwd: this.c,
    })
    const result = catalog(JSON.parse(stdout.trim().split('\n').at(-1)), this.aliases, this.cfg.selected)
    this.scanCache = Object.fromEntries(
      result.models
        .filter((m) => m.mtp?.sig)
        .slice(0, 64)
        .map((m) => [m.mtp.sig, m.mtp]),
    )
    if (persist && JSON.stringify(result.aliases) !== JSON.stringify(this.aliases)) {
      this.aliases = result.aliases
      this.save(this.cfg)
    }
    // Capabilities are properties of the model, independent of saving aliases.
    for (const row of result.models) {
      row.canSelectMetal = !row.error && !row.dense && supported(row)
    }
    return persist ? this.panelCatalog(result.models) : result.models
  }
  async panelCatalog(models) {
    // Only catalogues displayed by LIM need an inventory. Validation scans stay read-only.
    const metal = await metalStatus(this)
    this.metal = metal
    this.metalReady = metal.ready
    this.scanned = Date.now()
    this.metalCheck = null
    return models
  }
  async read(path) {
    try {
      const r = await fetch(this.url + path, {
        headers: this.auth,
        signal: AbortSignal.timeout(2200),
        redirect: 'error',
      })
      return await r.json()
    } catch {
      return null
    }
  }
  async status() {
    const h = await this.read('/health')
    if (h?.status !== 'ok') return null
    const s = h.scheduler
    return {
      phase: h.live?.[0]?.state,
      slots: h.kv_slots,
      generated: h.live?.[0]?.tokens,
      readSeconds: h.live?.[0]?.read_s,
      liveSeconds: h.live?.[0]?.elapsed_s,
      prompt: h.live?.[0]?.prompt_tokens,
      cancelled: s?.cancelled,
      failed: s?.failed,
      tierRam: h.tiers?.ram,
      tierDisk: h.tiers?.disk,
      active: s?.active,
      queued: s?.queued,
      admitted: s?.admitted,
      context: h.context_tokens,
      maxOutput: h.max_tokens,
      compaction: h.context_compaction === true,
      rate: h.live?.[0]?.tok_s_now,
      ram: h.system?.engine_rss_gb,
      completed: s?.completed,
    }
  }
  async sample() {
    const child = this.child
    const observedJob = this.liveJob
    const m = await this.status()
    if (child !== this.child || !m) return null
    if (m.active || m.queued || m.admitted !== this.metrics?.admitted) this.last = Date.now()
    if (m.active && (!this.metrics?.active || m.admitted !== this.metrics?.admitted)) this.since = Date.now()
    if (!m.active) this.since = null
    if (observedJob && this.liveJob === observedJob && m.active) {
      const current = this.liveJob
      if (m.phase !== current.phase || m.generated !== current.generated) current.progress = Date.now()
      current.phase = m.phase
      current.generated = m.generated
      if (m.phase === 'writing' && Number.isFinite(m.readSeconds) && m.readSeconds >= 0)
        current.readSeconds = m.readSeconds
    }
    // Sample asynchronously so the helper never holds up a chat or health check.
    if (
      child &&
      !this.control &&
      (Date.now() < this.monitorUntil || this.liveJob) &&
      this.state !== 'Loading'
    )
      void collect(this, child)
    if (child !== this.child) return null
    this.metrics = m
    return m
  }
  async external() {
    if (this.server) return false
    this.url = 'http://' + host + ':' + this.port
    this.auth = {}
    this.externalServer = this.port !== 0 && (await occupied(this.port))
    if (this.externalServer) {
      this.metrics = await this.status()
      this.id = this.metrics ? (await this.read('/v1/models'))?.data?.[0]?.id : null
      this.state = this.id ? 'External' : 'Port in use'
    } else {
      this.state = 'Stopped'
      this.metrics = this.id = null
    }
    if (!this.externalServer && !this.closed) await gateway(this)
    return this.externalServer
  }
  async preselect({ id, valid, cold = false }) {
    // Legacy standalone config is retained only for old profile imports.
    const enabled = this.manager ? !this.manager.cfg.deferred && !this.pendingModel : this.cfg.preselect
    if (cold) {
      if (
        !enabled ||
        !this.cfg.multi ||
        !this.server?.listening ||
        this.closed ||
        this.held ||
        this.child ||
        this.externalServer ||
        this.pending ||
        this.receiving ||
        this.forwarding ||
        this.control ||
        !valid()
      )
        return
      const model = this.models.find((m) => m.id === id && !m.error)
      if (!model) return
      const start = performance.now()
      await this.start({ ...this.cfg, selected: model.path }, undefined, true)
      this.anticipated = { id, start, end: performance.now() }
      return
    }
    const route = this.lastRoute?.title ? this.lastChat : this.lastRoute
    if (
      !enabled ||
      !this.cfg.multi ||
      !this.server ||
      this.externalServer ||
      this.held ||
      !this.child ||
      this.child.exitCode != null ||
      this.child.signalCode ||
      this.pending ||
      this.receiving ||
      this.forwarding ||
      this.control ||
      this.id === id ||
      !route?.marked ||
      route.failed ||
      route.cancelled ||
      route.id !== this.id ||
      this.state !== 'Ready' ||
      !valid()
    )
      return
    const model = this.models.find((m) => m.id === id && !m.error)
    if (!model) return
    const start = performance.now()
    const changed = await this.switchTo(
      model,
      this.cfg,
      undefined,
      true,
      () => !this.closed && !this.pending && !this.receiving && valid(),
    )
    if (changed) {
      this.anticipated = { id, start, end: performance.now() }
      this.log('Early change · ' + id)
    }
  }
  async switchTo(model, cfg, signal, fast = false, guard) {
    validated(model, cfg.profiles[model.path])
    const old = this.running
    const oldId = this.id
    signal?.throwIfAborted()
    if (this.child && (await this.stop(false, guard)) === false) return false
    try {
      signal?.throwIfAborted()
      await this.start({ ...cfg, selected: model.path }, signal, fast)
      return true
    } catch (error) {
      if (old && !this.closed && this.models.some((m) => m.id === oldId && !m.error)) {
        this.log('Restoration of ' + oldId)
        try {
          await this.start(old)
        } catch {
          this.log('Recovery failed')
        }
      }
      throw error
    }
  }
  async infer(job) {
    const { body, signal } = job
    const begin = performance.now()
    signal.throwIfAborted()
    if (this.held) throw failure(503, 'Engine stopped by the panel. Press Start.')
    this.error = ''
    const model = lookup(this, body.model)
    if (!model) throw failure(404, 'Model not available')
    if (job.marked) job.receivedMessages=body.messages?.length
    if (this.cfg.essential) essential(job, this.modeKey)
    const policy=job.marked&&this.toolReports?.get(job.reportId)?.policy
    const scoped=policy?{...this.cfg,tools:policy.tools,strategy:policy.strategy}:this.cfg
    prepare(job, scoped, model)
    if (this.cfg.compactSelections) compactSelections(job, this.modeKey)
    if (this.cfg.compactRuntime) compactRuntime(job, this.modeKey)
    if (!this.child || this.id !== model.id || this.child.exitCode != null || this.child.signalCode) {
      if (this.child && (this.child.exitCode != null || this.child.signalCode)) await this.stop(true)
      try {
        await this.switchTo(model, this.cfg, signal, job.marked && job.path === '/v1/chat/completions')
      } catch (err) {
        if (signal.aborted) throw err
        if (job.marked && job.reportId) this.toolReports?.get(job.reportId)?.onLoadFailure?.()
        throw failure(503, 'Model change failed. ' + err.message)
      }
    }
    signal.throwIfAborted()
    // After a switch the previous engine's limits must never be reused.
    if (this.id === body.model) {
      // Recover a missing health sample only on demand. Never reuse another process's limits.
      if (job.marked && this.cfg.continuity && !this.metrics) await this.sample()
      signal.throwIfAborted()
      assignSlot(this, job)
      fitOutput(job, scoped, this.metrics)
    }
    const prefixNote = prefix(this, job)
    const ahead = this.anticipated
    this.anticipated = null
    this.forwarding = true
    const start = Date.now()
    this.last = start
    this.state = 'Processing'
    this.since = start
    this.liveJob = job.marked ? { progress: start, started: start } : null
    // Short chats incur no extra process. The existing active-turn tick samples longer jobs.
    if (job.marked && job.reportId)
      this.toolReports?.get(job.reportId)?.(job.originalCount, body.tools?.length || 0)
    const timing = {}
    this.kvReading = job.marked ? {} : null
    const ready = performance.now()
    try {
      await forward(this, job, timing)
    } finally {
      this.last = Date.now()
      this.forwarding = false
      this.since = null
      this.state = 'Ready'
      const finished = performance.now()
      const thinking = body.enable_thinking ?? body.chat_template_kwargs?.enable_thinking
      const effort = body.reasoning_effort ?? body.chat_template_kwargs?.reasoning_effort
      const cache = cacheResult(
        this.kvReading,
        timing.input,
        timing.cached,
        !!(
          timing.retry ||
          timing.resumeAttempts ||
          signal.aborted ||
          !job.res.writableFinished ||
          job.res.statusCode >= 400
        ),
      )
      this.kvReading = null
      this.lastRoute = {
        id: model.id,
        ms: this.last - start,
        phases: { combined: this.duration },
        cancelled: signal.aborted,
        failed: !job.res.writableFinished || job.res.statusCode >= 400,
        marked: job.marked,
        title: !!job.title,
        originalCount: job.originalCount,
        savedChars: job.savedChars,
        runtimeSaved: job.runtimeSaved,
        runtimeRemoved: job.runtimeRemoved,
        selectionsRemoved: job.selectionsRemoved,
        dynamicBudget: job.dynamicBudget,
        resumeAttempts: timing.resumeAttempts,
        resumed: timing.resumed,
        resumeInput: timing.resumeInput,
        resumeOutput: timing.resumeOutput,
        resumeStatus: timing.resumeStatus,
        partialResume: timing.partialResume,
        retryCause: timing.retryCause,
        retrySampling: timing.retrySampling,
        slot: job.slot,
        slots: job.slots,
        ...cache,
        ...(timing.resumeCached != null &&
        !timing.partialResume &&
        !timing.retry &&
        !signal.aborted &&
        job.res.writableFinished
          ? { cached: timing.resumeCached, cacheSource: 'API' }
          : {}),
        prefixNote,
        composition: job.composition,
        prefixChanges: job.prefixChanges,
        stabilized: job.stabilized,
        frameSaved: job.frameSaved,
        retry: timing.retry,
        retryMs: timing.retryStart == null ? null : timing.retryStart - timing.send,
        beforeText: timing.text == null ? null : timing.text - (timing.retryStart ?? timing.send),
        generation: timing.text == null ? null : timing.lastText - timing.text,
        readSeconds: this.liveJob?.readSeconds,
        context: this.metrics?.context,
        ceiling: this.metrics?.maxOutput,
        initialOutput: job.initialOutput,
        sentOutput: job.sentOutput,
        compacted: timing.compacted,
        autoCompact: job.autoCompact,
        trimmed: !!job.trimmed,
        prefetchMs:
          job.marked && ahead?.id === model.id
            ? Math.max(0, Math.min(ahead.end, job.received) - ahead.start)
            : null,
        reasoningTokens:
          timing.incomplete || timing.retry || timing.resumeAttempts ? undefined : timing.reasoningTokens,
        reasoning: timing.incomplete && !timing.reasoning ? null : timing.reasoning,
        input: timing.input,
        initialInput: timing.input == null ? undefined : timing.input - (timing.resumeInput || 0),
        toolTokens: body.tools?.length ? timing.toolTokens : 0,
        output: timing.output,
        firstText: timing.text != null ? timing.text - job.received : null,
        total: finished - job.received,
        tail: timing.lastText == null ? null : finished - timing.lastText,
        finish: timing.finish,
        boundary: !!job.boundary,
        tools: body.tools?.length || 0,
        messages: body.messages?.length || 0,
        thinking:
          thinking === false
            ? 'none'
            : ['low', 'minimal', 'medium', 'high', 'xhigh'].includes(effort)
              ? effort
              : thinking === true
                ? 'on'
                : ['none', 'off'].includes(effort)
                  ? effort
                  : model.thinkingSupport === false
                    ? 'unsupported'
                    : model.thinkingSupport === true
                      ? 'auto'
                      : 'unknown',
        wait: begin - job.queued,
        load: ready - begin,
        prepare: job.queued - job.received + (timing.send - ready),
        reused: timing.reused,
        headers: timing.headers ? timing.headers - timing.send : null,
      }
      this.liveJob = null
      if (job.marked && !job.title && !job.checkpoint) {
        if (!this.lastRoute.failed && !signal.aborted)
          delivered(this,job.sessionKey,model.id,job.wireShape,this.lastRoute)
        if(!this.lastRoute.failed&&!signal.aborted)this.protection?.turn(this,performance.now()-timing.send)
        this.lastChat = this.lastRoute
        this.lastChat.kvReset = this.kvReset
        this.kvReset =
          this.lastRoute.failed || signal.aborted ? 'Interrupted turn. Reuse not verifiable.' : null
      }
    }
  }

  async start(cfg = this.cfg, abort, fast = false, trial, restoring = false) {
    if (this.manager && this.manager.active !== 'colibri') throw Error('Start Colibrì first.')
    check(!this.closed && !this.child, 'Engine already started')
    const model = this.models.find((m) => m.path === cfg.selected && !m.error)
    check(model, 'Select a valid local model')
    validated(model, cfg.profiles[cfg.selected])
    if (await this.external())
      throw Error('Busy port. Stop the external service before starting Colibrì.')
    check(!this.closed, 'Plugin disabled')
    if (this.manager && !restoring) await checkAllocation(undefined,this.protection?.mode())
    const privatePort = await freePort()
    this.url = 'http://' + host + ':' + privatePort
    const key = randomBytes(24).toString('hex')
    this.auth = { authorization: 'Bearer ' + key }
    this.kvReset = this.lastChat
      ? 'Recharged model. The status in memory of the previous chat has been released.'
      : 'First load. Waiting for the first round.'
    this.memoryWarning = null
    this.chatSlots?.clear()
    this.toolOrderBySession?.clear()
    this.prefixes?.clear()
    const compute = await metalEnv(this, model, cfg.profiles[model.path])
    this.mtp = model.arch === 'qwen36' ? { mode: cfg.profiles[model.path]?.mtpMode || 0 } : null
    this.expertAllocation = null
    this.backend =
      compute.COLI_METAL === '0'
        ? 'CPU · selected'
        : !compute.COLI_ENGINE && model.metalBuild === false
          ? 'CPU · build without Metal graph'
          : null
    this.bench = null
    this.advice = null
    this.since = null
    this.cancel = false
    this.state = 'Loading'
    this.started = Date.now()
    this.resources = this.lastCounters = this.sampleAt = this.detailAt = null
    this.duration = this.metrics = this.id = null
    this.log('Starting · ' + model.label)
    const launch = args(this.c, { ...cfg, port: privatePort, id: model.id })
    if (model.stopAdapter) launch.splice(2, 0, fileURLToPath(new URL('./boundary.py', import.meta.url)))
    const child = (this.child = spawn(this.python, launch, {
      cwd: this.c,
      detached: true,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...launchEnv(process.env),
        ...compute,
        ...mtpEnv(model, cfg.profiles[model.path]),
        ...expertEnv(model, cfg.profiles[model.path], compute, trial),
        ...kvEnvironment(model.arch, profile(cfg.profiles[model.path]), process.env),
        COLI_API_KEY: key,
        PATH: (process.env.PATH || '') + ':/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin',
      },
    }))
    let reason = '',
      wakeProbe,
      signalled = false
    const listening = 'OpenAI-compatible API listening on ' + this.url + '/v1'
    child.once('error', (e) => {
      reason = e.message
      wakeProbe?.()
    })
    for (const pipe of [child.stdout, child.stderr])
      pipe.on(
        'data',
        lines((line) => {
          if (this.child !== child) return
          if (line.startsWith('[qwen-cache] global_bytes=')) this.expertAllocation = allocation(line)
          if (line.startsWith('[mtp]') || line.startsWith('[qwen36 mtp]') || line.startsWith('[qwen36-mtp]'))
            observeMtp(this, line)
          observe(this, line)
          if (line.startsWith('[PREFIX]')) return
          // This line only wakes the probe. Health and the model ID must still match.
          if (fast && !signalled && line.includes(listening)) {
            signalled = true
            wakeProbe?.()
          }
          if (
            /error|exception|invalid|missing|failed|not found|unsupported|cannot|unknown argument/i.test(
              line,
            ) &&
            !/prompt|authorization|bearer|api.key|tokenizer input/i.test(line)
          )
            this.log(line.trim())
        }),
      )
    this.exited = new Promise((done) =>
      child.once('close', (code, sig) => {
        reason ||= 'Process completed (' + (sig || code) + ')'
        wakeProbe?.()
        done()
      }),
    )
    const watch=this.protection?.begin(this,'colibri',model.id,cfg.profiles[model.path],model,restoring?null:error=>{loadError=error;wakeProbe?.()})
    let loadError,loaded=false
    try {
      while (Date.now() - this.started < 300000 && !this.closed) {
        if(loadError)throw loadError
        abort?.throwIfAborted()
        check(!this.cancel, 'Start canceled')
        check(!reason, reason)
        const beforeProbe = signalled
        const m = await this.sample()
        if (m) {
          const card = (await this.read('/v1/models'))?.data?.[0]
          const id = card?.id
          check(
            !reason && !this.closed && !this.cancel && id === model.id,
            'Unexpected model identifier or unreachable service',
          )
          if(loadError)throw loadError
          loaded=true
          this.card = card
          this.pendingModel = null
          this.id = id
          if (
            !this.tuning?.active &&
            trial === undefined &&
            Number.isSafeInteger(m.context) &&
            m.context > 0
          ) {
            this.observedContexts.set(id, {
              context: m.context,
              path: model.path,
              profile: JSON.stringify(cfg.profiles[model.path] || {}),
            })
          }
          this.held = false
          this.running = cfg
          this.duration = Date.now() - this.started
          this.last = Date.now()
          this.state = 'Ready'
          this.error = ''
          this.misses = 0
          this.log('Ready · ' + id)
          if (trial !== undefined || restoring) return
          try {
            this.save(this.cfg, {
              root: cfg.root,
              selected: cfg.selected,
              values: cfg.profiles[cfg.selected] || {},
            })
          } catch (e) {
            this.error = e.message
          }
          return
        }
        if (reason || (!beforeProbe && signalled)) continue
        const elapsed = Date.now() - this.started
        const delay = fast ? probeDelay(elapsed) : elapsed < 3500 ? 220 : 850
        await new Promise((resolve) => {
          const timer = setTimeout(finish, delay)
          function finish() {
            clearTimeout(timer)
            abort?.removeEventListener('abort', finish)
            wakeProbe = null
            resolve()
          }
          wakeProbe = finish
          if (abort?.aborted) finish()
          else abort?.addEventListener('abort', finish, { once: true })
        })
      }
      throw Error('Start interrupted or time out')
    } catch (e) {
      await this.stop(true)
      throw loadError||e
    }finally{watch?.(loaded)}
  }
  async stop(force = false, guard) {
    if (!this.child) return
    if (!force) {
      const m = await this.status()
      if (guard && (!guard() || m?.active !== 0 || m.queued !== 0)) return false
      check(m?.active === 0 && m.queued === 0, 'Engine busy or uncertain state. Try again when you are free.')
    }
    this.anticipated = null
    this.pool?.destroy()
    this.pool = null
    this.state = 'Stopping'
    this.child.kill('SIGINT')
    for (const sig of ['SIGTERM', 'SIGKILL']) {
      if (await Promise.race([this.exited.then(() => true), wait(6000, false, { ref: false })])) break
      signal(this.child, sig)
    }
    await this.exited
    this.child = this.running = this.metrics = this.id = this.card = this.since = null
    this.state = 'Stopped'
    this.log('Service stopped')
  }
  async tick() {
    if (!this.child) {
      if (this.externalServer) await this.external()
      return
    }
    const m = await this.sample()
    if (!m) {
      this.state = 'Check'
      this.metrics = null
      if (++this.misses < 5) return
      // Never restart a still-live process if we cannot establish it is idle.
      if (this.child.exitCode === null && !this.child.signalCode) {
        this.error = 'Unreachable service. Check the logs before forcing the shutdown.'
        return
      }
      const previous = this.running
      await this.stop(true)
      if (!this.cfg.recovery || ++this.failures > 2)
        throw Error('Engine finished. Check the diagnostics and restart.')
      this.log('Automatic recovery ' + this.failures + '/2')
      const catalog = this.models
      try {
        this.models = await this.scan(previous.root)
        await this.start(previous)
      } finally {
        this.models = catalog
      }
      return
    }
    if (this.misses) this.error = ''
    this.misses = 0
    this.state = m.active
      ? m.phase === 'writing'
        ? 'Generation'
        : m.phase === 'reading'
          ? 'Reading'
          : 'Processing'
      : m.queued
        ? 'In line'
        : 'Ready'
    if (Date.now() - this.started > 600000) this.failures = 0
    if (
      this.cfg.idle &&
      m.active === 0 &&
      m.queued === 0 &&
      Number.isFinite(m.admitted) &&
      Date.now() - this.last >= this.cfg.idle * 60000
    ) {
      await this.stop()
      this.state = 'On break'
      this.log('Pause for inactivity')
    }
  }
  async action(op, body) {
    check(!this.closed, 'Plugin disabled')
    if (op === 'tick') return this.tick()
    check(!this.corrupt, this.error)
    if (op === 'settingsFile') {
      check(
        !this.pending && !this.receiving && !this.forwarding && !this.control,
        'Wait for the end of the requests.',
      )
      if (body.action === 'suggestion') {
        const doc = suggestion(this, body.strategy, await this.scan(this.cfg.root, false), validated)
        return { file: await download(doc, body.strategy) }
      }
      if (body.action === 'export') {
        const doc = exported(
          this.cfg,
          body.kind === 'model' ? await this.scan(this.cfg.root, false) : this.models,
          body.kind,
          body.path,
        )
        return { file: await download(doc) }
      }
      check(['preview', 'import'].includes(body.action), 'Invalid action.')
      check(JSON.stringify(body.doc ?? null).length <= 65536, 'File too big.')
      const models = await this.scan(this.cfg.root, false)
      const { next, preview } = planImport(this.cfg, models, body, validated)
      if (body.kind === 'model' && next.profiles[body.path].compute === 2) {
        const m = models.find((x) => x.path === body.path)
        check(supported(m), 'Metal GPU not supported by this model.')
        await metalEnv(this, m, next.profiles[body.path])
      }
      if (body.action === 'preview') return preview
      check(
        body.confirm === true && body.revision === preview.revision,
        'Configuration changed. Repeat the preview.',
      )
      check(!preview.trace || body.trace === true, 'Explicitly confirm the KV diagnostic.')
      check(
        !this.closed && !this.pending && !this.receiving && !this.forwarding,
        'Wait for the end of the requests.',
      )
      this.save(next)
      return { saved: true }
    }
    if (op === 'preselect') return this.preselect(body)
    if (op === 'infer') return this.infer(body)
    if (['buildMetal', 'removeMetal', 'checkMetal'].includes(op)) {
      this.error = ''
      this.control = new AbortController()
      this.metalAction = op
      this.metalCheck = null
      try {
        if (op === 'removeMetal') await removeMetal(this, body.confirm)
        else if (op === 'buildMetal') {
          check(
            body.confirm === true && this.models.some((m) => !m.error && supported(m)),
            'Confirm the build for the qwen36 engine.',
          )
          await buildMetal(this, this.control.signal)
        } else {
          const m = this.models.find((x) => x.path === body.profilePath)
          this.metalCheck = { path: m?.path, result: await probeMetal(this, m, this.control.signal) }
        }
      } finally {
        this.control = null
        this.metalAction = null
        this.metal = await metalStatus(this)
        this.metalReady = this.metal.ready
      }
      return
    }
    if (op === 'importGGUF') {
      this.error = ''
      const rows = await this.scan()
      const row = rows.find((x) => x.ggufFile && x.ggufFile === body.ggufFile && x.path === body.folder)
      check(row, 'GGUF file changed. Update the catalog.')
      const { mkdtemp, rm, lstat, link, unlink, readdir, realpath } = await import('node:fs/promises')
      const folder = row.path
      const canonical = await realpath(row.ggufFile)
      const original = await lstat(row.ggufFile)
      const parent = await lstat(folder)
      check(
        parent.isDirectory() && original.isFile() && dirname(row.ggufFile) === folder,
        'Invalid GGUF route.',
      )
      async function unchanged() {
        const now = await lstat(row.ggufFile),
          dir = await lstat(folder)
        check(
          dir.isDirectory() &&
            dir.ino === parent.ino &&
            dir.dev === parent.dev &&
            now.isFile() &&
            now.ino === original.ino &&
            now.dev === original.dev &&
            now.size === original.size &&
            now.mtimeMs === original.mtimeMs,
          'GGUF file changed. Update the catalog.',
        )
      }
      const tmp = await mkdtemp(join(folder, '.colibri-import-'))
      const created = []
      try {
        const target = join(tmp, 'metadata')
        await run(this.python, ['-B', join(this.c, 'coli'), 'import', row.ggufFile, '--out', target], {
          cwd: this.c,
          timeout: 120000,
        })
        const files = await readdir(target, { withFileTypes: true })
        check(
          files.every((f) => f.isFile() && f.name.endsWith('.json')) &&
            files.some((f) => f.name === 'config.json') &&
            files.some((f) => f.name === 'gguf.json'),
          'Import format not supported for chat.',
        )
        const meta = JSON.parse(readFileSync(join(target, 'gguf.json'), 'utf8'))
        check(
          meta.mode === 'link' && meta.parts === 1 && meta.gguf === canonical && meta.size === original.size,
          'GGUF connection not verified.',
        )
        // Colibrì may discover a sidecar in the shared parent. Keep each import self-contained.
        const home = dirname(canonical) + sep
        for (const key of ['mtp', 'dspark', 'mmproj']) {
          if (!Object.hasOwn(meta, key)) continue
          const file = meta[key]
          const local = typeof file === 'string' && isAbsolute(file) && resolve(file).startsWith(home)
          check(
            local && (await realpath(file)).startsWith(home) && (await lstat(file)).isFile(),
            'The ' + key + ' file is external. Place it in the model folder before importing.',
          )
        }
        await unchanged()
        // Publish config last. Exclusive links never replace files, even in concurrent imports.
        files.sort((a, b) => Number(a.name === 'config.json') - Number(b.name === 'config.json'))
        for (const f of files) {
          const src = join(target, f.name),
            dest = join(folder, f.name)
          const identity = await lstat(src)
          try {
            await link(src, dest)
          } catch (e) {
            if (e.code === 'EEXIST')
              throw Error('File already exists: ' + f.name + '. Use a dedicated folder with only the GGUF.')
            throw e
          }
          created.push({ dest, identity })
        }
        await unchanged()
        const models = await this.scan()
        const imported = models.find((x) => x.path === folder)
        check(
          imported?.id && !imported.error && imported.ggufSource === canonical,
          imported?.error || 'Import not recognized by Colibrì.',
        )
        this.models = models
        return imported
      } catch (error) {
        for (const { dest, identity } of created.reverse()) {
          const current = await lstat(dest).catch(() => null)
          if (current?.dev === identity.dev && current.ino === identity.ino) await unlink(dest)
        }
        throw error
      } finally {
        await rm(tmp, { recursive: true, force: true })
      }
    }
    if (op === 'rescan') {
      this.models = await this.scan()
      return
    }
    this.error = ''
    if (
      ['tune', 'compareExperts', 'compareMtp', 'benchmark', 'optimize', 'kvTest'].includes(op) &&
      this.child
    ) {
      this.kvReset = 'Summary test started. The chat cache may have been replaced.'
      this.toolOrderBySession?.clear()
      this.prefixes?.clear()
    }
    if (op === 'tune') {
      this.control = new AbortController()
      try {
        await tune(this, body, this.control.signal)
      } finally {
        this.control = null
      }
      return
    }
    if (op === 'compareExperts' || op === 'compareMtp') {
      this.control = new AbortController()
      try {
        await (op === 'compareMtp' ? compareMtp : compareExperts)(this, body, this.control.signal)
      } finally {
        this.control = null
      }
      return
    }
    if (op === 'benchmark' || op === 'optimize' || op === 'kvTest') {
      this.advice = null
      check(this.child && this.running && this.id, 'Start the engine from the plugin first')
      this.control = new AbortController()
      this.last = Date.now()
      try {
        await measure(this, this.control.signal, op === 'kvTest')
        if (op === 'optimize' && !this.control.signal.aborted) {
          const selected = this.running.selected
          const model = this.models.find((x) => x.path === selected)
          const reading = this.bench.rows[1]
          const speed = reading?.first && reading.input ? reading.input / reading.first : null
          const profile = this.running.profiles[selected] || {}
          const proposed = suggest(model, this.metrics, speed)
          if (!proposed) return
          const { context, active } = proposed
          const advice = (this.advice = {
            selected,
            context,
            speed,
            tool: this.bench.rows[2]?.result === 'Call detected',
            profile,
            active,
          })
          if (model) {
            try {
              const { stdout } = await run(
                this.python,
                ['-IB', scanner, this.c, selected, String(profile.ram || 0), String(context)],
                { cwd: this.c, timeout: 15000 },
              )
              advice.plan = JSON.parse(stdout.trim().split('\n').at(-1))
            } catch {
              this.log('Automatic plan not available for this model')
            }
          }
        }
      } catch (e) {
        if (!this.control.signal.aborted) throw e
      } finally {
        this.control = null
        this.last = Date.now()
      }
      return
    }
    if (op === 'plan') {
      this.plan = null
      const model = this.models.find((x) => x.path === (body.profilePath || body.selected) && !x.error)
      check(model, 'Select a model')
      const flags = validated(model, body.values)
      const context =
        flags.ctx ||
        (this.running?.selected === model.path && this.metrics?.context) ||
        Math.min(32768, model.maxCtx || 32768)
      const { stdout } = await run(
        this.python,
        ['-IB', scanner, this.c, model.path, String(flags.ram || 0), String(context)],
        { cwd: this.c, timeout: 15000 },
      )
      this.plan = {
        ...JSON.parse(stdout.trim().split('\n').at(-1)),
        path: model.path,
        ram: flags.ram,
        ctx: flags.ctx,
      }
      return
    }
    if (op === 'init' || op === 'refresh') {
      if (!this.child) await this.external()
      this.models = await this.scan()
      const valid = this.models.filter((m) => !m.error)
      if ((this.cfg.selected || !this.cfg.chooseLater) && !valid.some((m) => m.path === this.cfg.selected)) {
        const selected = valid.length === 1 ? valid[0].path : ''
        if (selected !== this.cfg.selected) this.save({ ...this.cfg, selected })
      }
      if (
        op === 'init' &&
        (this.manager ? !this.manager.cfg.deferred : this.cfg.auto) &&
        !this.externalServer &&
        this.cfg.selected
      )
        await this.start()
      return
    }
    if (op === 'stop' || op === 'force') {
      await this.stop(op === 'force')
      this.held = true
      this.state = 'Stopped'
      return
    }
    if (op === 'load') {
      if (!this.server && (await this.external())) throw Error('API port occupied')
      this.models = await this.scan()
      const model = this.models.find((m) => m.path === body.selected && !m.error)
      check(model, 'Model not available')
      if (this.child && this.id === model.id) return
      if (this.cfg.multi === false) this.save({ ...this.cfg, selected: model.path })
      await this.switchTo(model, this.cfg)
      return
    }
    if (op === 'rollback') {
      check(this.good, 'No verified profile')
      const { root, selected, values } = this.good
      this.models = await this.scan(root)
      this.save({ ...this.cfg, root, selected, profiles: { ...this.cfg.profiles, [selected]: values } })
      return
    }
    if (op === 'save' || op === 'apply') {
      const { root, selected, values, auto, recovery, idle } = body
      check(
        typeof auto === 'boolean' && typeof recovery === 'boolean' && [0, 5, 15, 30, 60].includes(idle),
        'Invalid preferences',
      )
      const models = await this.scan(root)
      const changed = resolve(root) !== this.cfg.root
      const choice = changed ? '' : (body.profilePath ?? selected)
      check(
        changed || !selected || models.some((m) => !m.error && m.path === selected),
        'Check the boot model.',
      )
      check(typeof body.multi === 'boolean' && typeof body.sync === 'boolean', 'Invalid mode')
      check(!choice || models.some((m) => m.path === choice && !m.error), 'Model not available')
      check(!changed || op === 'save', 'Save the new folder first')
      const profiles = { ...this.cfg.profiles }
      if (choice)
        profiles[choice] = validated(
          models.find((m) => m.path === choice),
          values,
        )
      if (choice && profiles[choice]?.compute === 2)
        await metalEnv(
          this,
          models.find((m) => m.path === choice),
          profiles[choice],
        )
      const efforts = { ...this.cfg.efforts }
      if (choice && body.effort !== undefined) {
        if (body.effort) {
          check(
            models.find((m) => m.path === choice)?.efforts?.includes(body.effort),
            'Level not supported',
          )
          efforts[choice] = body.effort
        } else delete efforts[choice]
      }
      this.save({
        strategy: ['local', 'auto', 'native'].includes(body.strategy) ? body.strategy : this.cfg.strategy,
        noThinking: body.noThinking === true,
        ...Object.fromEntries(
          [
            'essential',
            'cacheAffinity',
            'leanTools',
            'retryFence',
            'compactRuntime',
            'compactSelections',
            'adaptiveRetry',
            'dynamicBudget',
            'autoContinue',
          ].map((k) => [k, typeof body[k] === 'boolean' ? body[k] : this.cfg[k]]),
        ),
        continuity: typeof body.continuity === 'boolean' ? body.continuity : this.cfg.continuity,
        preselect: typeof body.preselect === 'boolean' ? body.preselect : this.cfg.preselect,
        multi: body.multi ?? this.cfg.multi,
        sync: body.sync ?? this.cfg.sync,
        root: resolve(root),
        selected: changed ? '' : selected,
        chooseLater: !changed && !selected,
        profiles,
        auto,
        recovery,
        idle,
        tools: normalize(body.tools ?? this.cfg.tools),
        efforts,
      })
      this.models = models
      if (op === 'save') return
    }
    check(['apply', 'start', 'restart'].includes(op), 'Invalid operation')
    const requested =
      op === 'restart'
        ? this.running?.selected
        : op === 'apply'
          ? body.profilePath || this.cfg.selected
          : this.cfg.selected
    if (op !== 'apply') this.models = await this.scan()
    const target = this.models.find((m) => m.path === requested && !m.error)
    check(target, 'Select an available model')
    check(!this.child || op !== 'start', 'Service already active')
    this.failures = 0
    await this.switchTo(target, this.cfg)
  }
  dispatch(op, body = {}) {
    const task = this.queue.then(() => this.action(op, body))
    this.queue = task.catch((e) => {
      if (op === 'settingsFile' || e.name === 'AbortError' || body.signal?.aborted) return
      this.error = e.message
      this.log(e.message)
    })
    return task
  }
  view() {
    const current = this.running
    return {
      metalReady: this.metalReady,
      computeOverride: !!process.env.COLI_ENGINE,
      forceCpu: process.env.COLI_METAL === '0',
      metal: this.metal,
      metalAction: this.metalAction,
      metalCheck: this.metalCheck,
      tuning: this.tuning,
      kvReset: this.kvReset,
      memoryWarning: this.child && Date.now() - this.memoryWarning?.at < 60000 ? this.memoryWarning : null,
      expertMax,
      expertOverride: override(),
      mtp: this.child ? this.mtp : null,
      mtpReport: this.mtpReport,
      mtpOverride: overrideMtp(),
      expertReport: this.expertReport,
      expertAllocation: this.child && this.backend === 'Metal · active graph' ? this.expertAllocation : null,
      expertRequested:
        current?.profiles[current.selected]?.compute === 2 ? budget(current.profiles[current.selected]) : 0,
      activeCompute: current?.profiles[current.selected]?.compute || 0,
      activeKV: current?.profiles[current.selected]?.kvMode || 0,
      routing: !!this.server,
      pendingRequests: this.pending,
      held: this.held,
      activePath: current?.selected,
      lastRoute: this.lastRoute,
      activeResume: this.liveJob?.resume,
      silentSeconds: this.liveJob ? (Date.now() - this.liveJob.progress) / 1000 : null,
      lastChat: this.lastChat,
      hardware,
      bench: this.bench,
      plan: this.plan,
      backend: this.child ? this.backend : null,
      elapsed: this.since ? Math.floor((Date.now() - this.since) / 1000) : null,
      cfg: { ...this.cfg, tools: normalize(this.cfg.tools) },
      advice:
        this.advice &&
        current &&
        this.advice.selected === current.selected &&
        JSON.stringify(this.cfg.profiles[current.selected] || {}) === JSON.stringify(this.advice.profile)
          ? this.advice
          : null,
      models: this.models,
      state: this.state,
      error: this.error,
      id: this.id,
      metrics: this.metrics,
      resources: this.child && Date.now() - this.resources?.time < 9000 ? this.resources : null,
      logs: this.logs,
      external: this.externalServer,
      owned: !!this.child,
      duration: this.duration,
      uptime: current ? Date.now() - this.started : null,
      good: !!this.good,
      pending:
        !!current &&
        JSON.stringify(current.profiles[current.selected] || {}) !==
          JSON.stringify(this.cfg.profiles[current.selected] || {}),
      c: this.c,
      python: this.python,
      file: this.file,
    }
  }
  close() {
    this.closed = true
    this.control?.abort()
    this.server?.close()
    this.server?.closeAllConnections()
    signal(this.child, 'SIGINT')
    return this.queue.then(() => this.stop(true))
  }
}
