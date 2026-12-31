import {calibrate} from './drivers/llama-calibration.js'
import {Protection,fingerprint,modes} from './protection.js'
import {sessionKey} from './cache.js'
import {delivery} from './health.js'
import {Cluster as RpcCluster,binary,defaults,protocol,validate as rpcValidate} from './drivers/rpc.js'
import {inspectCache,clearCache} from './drivers/splash-cache.js'
import {libraryStamp,scanLibrary,libraryAction,bindLibrary,verified} from './drivers/library.js'
import {dirs,project,selectedSource,pruneDeletedBuilds,defaultLibrary,scopeLibrary,inventory,displayVersion} from './drivers/readiness.js'
import {preferences,connection,connect,prune,makeRoot,status,startInstall,policyId,recommendation} from './drivers/control.js'
import * as clusterDriver from './drivers/exo.js'
import { summary as authSummary, manage as manageKey } from './drivers/unsloth-auth.js'
import { checkAnswer } from './checks.js'
import { setTimeout as delay } from 'node:timers/promises'
import { managerLayout, layout, recoverShared } from './drivers/layout.js'
import { managedHome, buildSource } from './drivers/source.js'
import { localRoutes, provision } from './drivers/providers.js'
import { discover, stopExternal } from './drivers/external.js'
import { compatibility } from './drivers/lm-cards.js'
import { Runtime, drivers, common, fields, folder, occupied, available } from './runtime.js'
import { generate, openGateway } from './local-wire.js'
import { homedir, cpus, totalmem } from 'node:os'
import { randomUUID, createHash } from 'node:crypto'
import { readFileSync, writeFileSync, renameSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, join, basename, isAbsolute, resolve } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { validated } from './engine.js'
import { metalEnv, metalFolder } from './metal.js'
import {estimate,inspectMac,report,silence} from './health.js'
import { collect, measureResources } from './monitor.js'
import { normalize } from './mode.js'
import { benchmarkPayload } from './drivers/colibri-benchmark.js'
const col = 'colibri'
const base = { name: 'Colibrì', provider: 'colibri-local', gateway: 8000, port: 8000 }
const check = (v, s) => {
  if (!v) throw Error(s)
}
const none = () => Object.fromEntries(Object.keys(normalize()).map((k) => [k, false]))
const presets = {
  chat: [],
  files: ['read', 'write', 'edit'],
  dev: ['read', 'write', 'edit', 'search', 'terminal'],
}
export function profileFlags(name, custom) {
  const result = none()
  if (name === 'custom') {
    check(
      custom &&
        Object.keys(custom).length === Object.keys(result).length &&
        Object.keys(result).every((k) => typeof custom[k] === 'boolean'),
      'Check the tool groups.',
    )
    return normalize(custom)
  }
  check(Object.hasOwn(presets, name), 'Unknown profile.')
  for (const k of presets[name]) result[k] = true
  return result
}
const allowed = (x) => typeof x === 'string' && x.length < 4096 && !x.includes('\0') && (!x || isAbsolute(x))
const safeId = (x) =>
  typeof x === 'string' &&
  x.trim() &&
  x.length < 1024 &&
  !['constructor', 'prototype', '__proto__'].includes(x)
const providerKey = Object.fromEntries([
  [base.provider, col],
  ...Object.entries(drivers).map(([k, d]) => [d.definition.provider, k]),
])
const digest = (id) => createHash('sha256').update(id).digest('hex')
const closeServer = async (s) => {
  if (s?.listening)
    await new Promise((ok) => {
      s.close(ok)
      s.closeAllConnections()
    })
}
export class Manager {
  constructor(engine, bridge = () => null, busy = () => false) {
    this.engine = engine
    this.open = openGateway
    this.portInUse = occupied
    this.bridge = bridge
    this.blocked = busy
    this.file = join(dirname(engine.file), 'local-inference-manager.json')
    this.original = { c: engine.c, python: engine.python }
    this.cfg = { automatic: false, installs: {}, sessions: {} }
    if (existsSync(this.file)) {
      try {
        const x = JSON.parse(readFileSync(this.file, 'utf8'))
        check(x.version === 4 && x.sessions && x.installs, 'Invalid file')
        this.cfg = x.sharedLayout?x:recoverShared(x,x.library)
        managerLayout(this.cfg)
      } catch {
        this.corrupt = true
      }
    }
    engine.protection=this.protection=new Protection(join(dirname(this.file),'lim-resources.json'),()=>modes.includes(this.cfg.protection)?this.cfg.protection:'balanced')
    this.rpc=new RpcCluster(join(dirname(this.file),'lim-rpc'))
    this.active = null
    this.runs = {}
    this.benchmarks = {}
    this.remote = {}
    this.sessions = {}
    this.temporary = new Map()
    this.moves = new Map()
    if (!this.cfg.choices || typeof this.cfg.choices !== 'object' || Array.isArray(this.cfg.choices))
      this.cfg.choices = {}
    this.epoch = 0
    this.diagnostics = {}
    for (const [k, d] of Object.entries(drivers)) {
      let port=d.definition.port
      if(['splash','strata'].includes(k)&&!this.cfg[k]){
        const taken=new Set(Object.values(this.runs).map(r=>Number(r.port)))
        while(taken.has(port))port++
      }
      const c = (this.cfg[k] ??= {
        exe: '',
        root: '',
        port,
        profiles: {},
        tools: none(),
        catalog: [],
      })
      if(k==='exo'){
        c.role??='main'
        c.namespace??='LIM-Home'
        if(!['ask','resume','preferred'].includes(c.startup))c.startup='ask'
        if(typeof c.preferred!=='string')c.preferred=''
        c.online??=true
      }
      this.runs[k] = new Runtime(k, c)
      this.runs[k].protection=this.protection
      if (k === 'unsloth') this.runs[k].privateDir = join(dirname(this.file), 'lim-unsloth')
    }
    const oldLayout=layout().base
    const legacy=!this.cfg.library&&[this.cfg.colibri?.exe,this.cfg.llamacpp.exe,this.cfg.omlx.exe,engine.cfg.root].some(p=>p?.startsWith(oldLayout+'/'))
    if(legacy||!this.cfg.scopedLibrary&&this.cfg.library===oldLayout)this.cfg.library=defaultLibrary()
    if(!this.cfg.library&&!existsSync(this.file)&&engine.c===join(defaultLibrary(),'colibri','c')){
      for(const k of ['llamacpp','omlx']){
        const home=join(defaultLibrary(),k==='llamacpp'?'llama.cpp':k)
        Object.assign(this.cfg[k],{exe:home,root:join(home,'LLMs')})
      }
    }
    if(this.cfg.scopedLibrary || this.cfg.library && basename(this.cfg.library)==='LIM')
      scopeLibrary(this,this.cfg.scopedLibrary||this.cfg.library)
    this.cleanBuildLinks()
    this.paths(this.cfg.colibri || {})
    bindLibrary(this)
    engine.manager = this
    engine.held = true
  }
  cleanBuildLinks() {
    if(this.corrupt||this.busy||this.active||!this.cfg.scopedLibrary)return
    if(pruneDeletedBuilds(this.cfg,this.cfg.scopedLibrary)){
      try{this.save()}catch{this.message='Deleted builds are hidden. Check settings file permissions.'}
    }
  }
  colibriPaths(x) {
    const c = x.exe
      ? basename(x.exe) === 'coli'
        ? dirname(x.exe)
        : existsSync(join(x.exe, 'c/coli'))
          ? join(x.exe, 'c')
          : x.exe
      : this.original.c
    const python =
      x.python ||
      [join(c, '../.venv/bin/python3'), join(c, '../venv/bin/python3'), this.original.python].find(
        available,
      ) ||
      this.original.python
    return { c, python }
  }
  paths(x) {
    const { c, python } = this.colibriPaths(x)
    const e = this.engine
    if (e.c !== c || e.python !== python || e.metalDir !== (x.metalDir || '')) {
      e.metalCheck = null
      e.metal = null
      e.metalReady = false
      e.observedContexts?.clear()
      e.scanCache = {}
    }
    e.metalDir = x.metalDir || ''
    e.c = c
    e.python = python
  }
  versionConfig(k, x) {
    check([col, 'llamacpp', 'omlx','exo','splash'].includes(k), 'Versions available only from folder.')
    check(
      x && [x.exe ?? '', x.python ?? '', x.root].every(allowed) && x.root && folder(x.root),
      'Select an existing models folder.',
    )
    if (k === col && x.metalDir)
      check(allowed(x.metalDir) && folder(x.metalDir), 'Select an existing Metal folder.')
    return {
      label: String(x.label || '')
        .trim()
        .slice(0, 45),
      exe: x.exe || '',
      root: resolve(x.root),
      ...(k === col ? { python: x.python || '', metalDir: x.metalDir || '' } : { port: Number(x.port) }),
    }
  }
  async checkVersion(k, x) {
    const c = this.versionConfig(k, x)
    if (k === col) {
      const paths = this.colibriPaths(c)
      check(
        existsSync(join(paths.c, 'coli')) && existsSync(join(paths.c, 'family_registry.py')),
        'Select the Colibrì project with c/coli and family_registry.py.',
      )
      check(available(paths.python), 'Select Python 3 for this version.')
      const candidate = Object.assign(Object.create(this.engine), paths, {
        scanCache: {},
        aliases: { ...this.engine.aliases },
      })
      const models = await candidate.scan(c.root, false)
      const missing = models.find((m) => m.error?.includes('Missing engine'))
      if (missing && !models.some((m) => !m.error))
        throw Error(missing.error + '. Prepare the version from sources.')
      return models
    }
    const candidate = new Runtime(k, { ...this.cfg[k], ...c, catalog: [], cacheHome:this.cfg[k].cacheHome,
      shared:!!this.cfg.sharedLayout&&dirs(this.cfg).models===c.root,
      archSource:this.cfg[k].exe===c.exe?this.cfg[k].archSource:undefined })
    check(
      !candidate.detect().issue,
      k === 'llamacpp'
        ? 'Llama-server is missing. Compile the project or choose the build/bin folder.'
        : k==='splash'?'Choose the launcher in a complete Splash build.': k==='exo'?'Choose .venv/bin/exo in the EXO folder.': 'Missing omlx. Install the project CLI in its .venv environment.',
    )
    const selected = this.cfg[k].selected
    const models = await candidate.driver.catalog(candidate)
    const id = models.find((m) => m.id === selected)?.id || models[0]?.id
    await candidate.driver.check(candidate, fields(candidate.d, candidate.cfg.profiles[id]))
    return models
  }
  async saveVersion(k, x, build) {
    const version = this.versionConfig(k, x)
    check(version.label && version.exe, 'Indicates a name and the folder of the version.')
    const list = this.cfg.installs[k] || []
    check(!list.some((v) => v.label === version.label), 'Name already used. Choose another one.')
    const models = await this.checkVersion(k, version)
    if (build) this.cancel?.signal.throwIfAborted()
    if (build) Object.assign(version, { source: build.source, detail: build.detail, origin:build.origin, families:build.families })
    this.cfg.installs[k] = [...list, version]
    try {
      this.save()
    } catch (err) {
      this.cfg.installs[k] = list
      throw err
    }
    this.message =
      'Verified and saved version · ' +
      models.filter((m) => !m.error).length +
      ' Models. The engine in use is unchanged.'
  }
  async useVersion(k, x) {
    const cfg = this.versionConfig(k, x)
    check(!this.live(k) && !this.remote[k], 'Turn off the engine before changing the version.')
    const old = this.cfg[k] || {},
      e = this.engine
    const previous = {
      exe: old.exe || '',
      root: k === col ? e.cfg.root : old.root,
      ...(k === col ? { python: old.python || '', metalDir: old.metalDir || '' } : { port: old.port }),
    }
    const models = await this.checkVersion(k, cfg)
    const list = this.cfg.installs[k] || []
    const matches = (v) =>
      (v.exe || '') === previous.exe &&
      (v.root || previous.root) === previous.root &&
      (k === col
        ? (v.python || '') === previous.python && (v.metalDir || '') === previous.metalDir
        : v.port === previous.port)
    if (!matches(cfg) && !list.some((v) => v.label !== cfg.label && matches(v)) && !this.installed(k).issue) {
      let label = 'Previous'
      for (let i = 2; list.some((v) => v.label === label) || label === cfg.label; i++)
        label = 'Previous ' + i
      this.cfg.installs[k] = [...list, { ...previous, label }]
    }
    const snapshot = structuredClone(this.cfg[k]),
      runtime = this.runs[k]
    try {
      if (k === col) await this.installColibri(cfg, models)
      else {
        const selected = old.selected
        this.configure(k, cfg)
        this.runs[k].models = models
        this.cfg[k].selected = selected || ''
        this.remember(k)
      }
      this.message =
        (displayVersion(k,cfg) || 'Selected version') +
        (k==='splash'&&models.some(m=>!m.splash?.ready)?' · Review DFlash2 in Installation.':k==='exo'?' · Open Service and configure the node.':models.some(x=>!x.error)?' · Open Service to start.':' · Add a model in LLMs and update the catalog.')
    } catch (error) {
      this.cfg.installs[k] = list
      this.cfg[k] = snapshot
      if (runtime) {
        this.runs[k] = runtime
        runtime.protection=this.protection
        runtime.cfg = snapshot
        bindLibrary(this)
      }
      throw error
    }
  }
  key(provider) {
    if (Object.hasOwn(providerKey, provider)) return providerKey[provider]
    return this.aliases?.get(provider) ?? null
  }
  save() {
    check(!this.corrupt, 'Unable to read preferences. Verify local-inference-manager.json.')
    const tmp = this.file + '.' + randomUUID()
    mkdirSync(dirname(this.file), { recursive: true })
    writeFileSync(tmp, JSON.stringify({ ...this.cfg, version: 4 }), { mode: 0o600, flag: 'wx' })
    renameSync(tmp, this.file)
  }
  list(k) {
    return k === col
      ? this.engine.models.filter((x) => !x.error).map((x) => ({ id: x.id, label: x.label || x.id }))
      : this.runs[k].models.map(({ id, label, bytes, format, cap, canDisableThinking, thinkingOptions, strata, splash, moe }) => ({
          ...(moe?{moe}:{}),
          ...(strata?{strata}:{}),...(splash?{splash}:{}),
          id,
          label,
          bytes,
          format,
          cap,
          canDisableThinking,
          thinkingOptions,
        }))
  }
  watchCluster(r) {
    if(!r.done||this.clusterProcess===r.done)return
    this.clusterProcess=r.done
    r.catalogStamp=null
    const timer=setInterval(()=>this.syncCluster(r),3000)
    timer.unref?.()
    r.done.finally(()=>clearInterval(timer))
  }
  async syncCluster(r) {
    if(this.clusterRead)return this.clusterRead
    const epoch=this.epoch,process=r.done
    const valid=()=>this.active==='exo'&&this.runs.exo===r&&r.done===process&&r.alive&&r.ready&&
      !this.busy&&!this.inflight&&!this.closing&&epoch===this.epoch
    if(!valid())return
    this.clusterRead=(async()=>{
      const s=await clusterDriver.status(r)
      if(!valid())return
      r.unverified=false
      if(!s.primary||!s.stable||r.cfg.role==='worker'){
        r.catalogStamp=null
        r.id=''
        return
      }
      const ready=s.instances.length===1&&s.instances.find(x=>x.ready&&!x.failed)
      const id=ready?.model||''
      if(id&&!s.active&&r.exoLoadError?.model===id){
        if(r.chatError===r.exoLoadError.message)r.chatError=null
        delete r.exoLoadError
      }
      if(id&&!s.active&&this.activationError?.key==='exo'&&this.activationError.model===id)
        this.activationError=null
      const stamp=JSON.stringify([s.completed,ready?.deployment,id,s.deployments])
      if(stamp===r.catalogStamp&&id===r.id)return
      if(id&&id!==r.id&&s.active)return
      const models=await clusterDriver.catalog(r,s)
      if(!valid()||r.cluster!==s)return
      const changed=JSON.stringify(models)!==JSON.stringify(r.models)
      const previous=r.id
      r.models=models
      if(id&&(id!==previous||!r.catalogStamp||r.pendingModel===id)){
        const profile=fields(r.d,r.cfg.profiles?.[id])
        const cap=models.find(x=>x.id===id)?.cap
        if(Number.isSafeInteger(cap)&&cap>=512)profile.ctx=Math.min(cap,profile.ctx)
        r.profile=profile
        r.context=profile.ctx
        r.pendingModel=null
        r.cfg.selected=id
      }else if(!id&&previous&&!r.pendingModel)r.cfg.selected=''
      r.id=id
      if(changed||previous!==id)this.remember('exo')
      if(id&&this.cfg.sharedLayout)verified(this,'exo')
      r.catalogStamp=stamp
      if(changed)await connect(this,'exo')
    })().catch(()=>{if(valid()){r.catalogStamp=null;r.unverified=true}}).finally(()=>{this.clusterRead=null})
    return this.clusterRead
  }
  remember(k) {
    const c = this.cfg[k]
    c.checked = true
    c.catalog = this.list(k).filter((m) => safeId(m.id))
    if (c.selected && !c.catalog.some((x) => x.id === c.selected)) c.selected = ''
    this.save()
  }
  waiting(k) {
    if (k !== this.active) return
    if (k === col) return !this.engine.child && this.engine.pendingModel
    return this.runs[k]?.pendingModel
  }
  live(k) {
    if(k==='llamacpp'&&this.rpc?.server?.listening)return true
    if (this.waiting(k) && ['splash','strata','llamacpp'].includes(k) && this.runs[k].gateway?.listening) return true
    return k === col ? !!this.engine.child : this.runs[k].alive
  }
  installed(k) {
    if (k !== col) return this.runs[k].detect()
    const exe = join(this.engine.c, 'coli')
    return {
      exe: existsSync(exe) ? exe : undefined,
      python: this.engine.python,
      issue: !existsSync(exe)
        ? 'Choose the Colibrì folder with c/coli.'
        : !available(this.engine.python)
          ? 'Choose Python 3.'
          : !folder(this.engine.cfg.root)
            ? 'Check the models folder.'
            : null,
    }
  }
  refreshRoutes() {
    let info
    try {
      info = localRoutes(this.bridge())
    } catch {}
    this.aliases = new Map()
    for (const [id, route] of info?.routes || [])
      if (route.provider !== id) this.aliases.set(route.provider, providerKey[id])
    return info
  }
  route(k) {
    return this.refreshRoutes()?.routes.get((this.runs[k]?.d || base).provider)
  }
  limits() {
    const routes = this.refreshRoutes()?.routes
    return Object.values(this.runs).flatMap((r) =>
      (routes?.get(r.d.provider)?.models || []).map((m) => {
        const declared = m.contextWindow || 1000000
        const capacity = Math.min(
          declared,
          (r.id === m.id && r.context) || r.cfg.profiles[m.id]?.ctx || 8192,
          r.models.find((x) => x.id === m.id)?.cap || Infinity,
        )
        return {
          provider: routes.get(r.d.provider).provider,
          id: m.id,
          capacity,
          declared,
          reserve: m.maxTokens || 0,
        }
      }),
    )
  }
  policy(k,id,sid){
    const token=sid&&digest(sid)
    const temp=token&&this.temporary?.get(token)
    const saved=id&&this.cfg.policies?.[policyId(k,id)]
    const cfg=this.runs[k]?.cfg||this.engine.cfg
    const override=temp&&temp.key===k&&temp.id===id?temp:null
    return {tools:override?.tools||saved?.tools||cfg.tools||none(),
      strategy:saved?.strategy||(k===col?cfg.strategy:'local')||'local',
      scope:override?.scope||(saved?.tools?'model':'engine')}
  }
  clearTemporary(sid,all=false){
    if(!sid)return
    const token=digest(sid)
    if(all||this.temporary?.get(token)?.scope==='turn')this.temporary?.delete(token)
  }
  async sync(k,credentialsOnly=false) {
    const d = k === col ? base : this.runs[k].d,
      ctx = this.bridge()
    check(ctx, 'Harness settings not available.')
    const list = this.list(k)
      .filter((m) => safeId(m.id)&&(k!=='splash'||m.splash?.ready))
      .map((m) => ({
        id: m.id,
        name: m.label || m.id,
        contextWindow:
          k === col
            ? this.engine.cfg.profiles[this.engine.models.find((x) => x.id === m.id)?.path]?.ctx || 8192
            : Math.min(this.cfg[k].profiles[m.id]?.ctx || 8192, m.cap || Infinity),
      }))
    check(list.length, 'No chat model in the catalog.')
    const info = this.refreshRoutes()
    const route = info?.routes.get(d.provider)
    check(!info?.conflicts.has(d.provider),'Multiple providers on the same gateway. Check Models.')
    if (route) {
      const rows = list.filter((m) => !route.models.some((x) => x.id === m.id))
      if (!credentialsOnly && rows.length)
        await ctx.settings.mutate(
          route.section.ns,
          rows.map((value, i) => ({
            op: 'set',
            path: [...route.path, 'models', String(route.models.length + i)],
            value,
          })),
          route.section.revision,
        )
      await provision(ctx, d.provider)
      if(ctx.get){(this.provisioned??={})[k]=true}
      if(this.linkErrors)delete this.linkErrors[k]
      return
    }
    check(!credentialsOnly,'Provider no longer available.')
    const routes = ctx.llm.listConfigurableProviders()
    check(
      !routes.some((x) => x.provider === d.provider),
      'Provider already present with another address. Check Models.',
    )
    const src =
      routes.find((x) => x.settingsPath?.[0] === 'providers' && x.provider === 'colibri-local') ||
      routes.find((x) => x.settingsPath?.[0] === 'providers')
    const candidates = ctx.settings
      .describe({ redactSecrets: true })
      .filter((x) => (src ? x.ns === src.settingsNs : /llm-pi-ai/.test(x.ns) && x.value?.providers))
    check(candidates.length === 1, 'Add the provider in Models and press Fetch.')
    const section = candidates[0]
    check(!Object.hasOwn(section.value.providers, d.provider), 'Provider already configured.')
    await ctx.settings.mutate(
      section.ns,
      [
        {
          op: 'set',
          path: ['providers', d.provider],
          value: {
            displayName: d.name,
            api: 'openai-completions',
            baseURL: 'http://127.0.0.1:' + d.gateway + '/v1',
            models: list,
          },
        },
      ],
      section.revision,
    )
    await provision(ctx, d.provider)
      if(ctx.get){(this.provisioned??={})[k]=true}
      if(this.linkErrors)delete this.linkErrors[k]
  }
  async externalState(k, force = false) {
    const old = this.sessions[k]
    if (!force && old && Date.now() - old.at < 2000) return
    this.absent ??= {}
    const miss=this.absent[k]
    if(!force&&!old&&miss&&miss.epoch===this.epoch&&performance.now()-miss.at<9000)return
    this.probes ??= {}
    const ticket = (this.probes[k] = {})
    const before = this.epoch
    const found = await discover(this, k, old)
    if (before !== this.epoch || this.closing || this.probes[k] !== ticket) return
    this.absent[k]=found?null:{epoch:before,at:performance.now()}
    this.sessions[k] = found ? { ...found, at: Date.now() } : null
    this.remote[k] = !!found
    if (!found && old && this.activationError?.key === k) this.activationError = null
  }
  async inspect() {
    if (!this.inspecting)
      this.inspecting = this.inspectNow().finally(() => {
        this.inspecting = null
      })
    return this.inspecting
  }
  async upgradeStrata(){
    const r=this.runs.strata, catalog=r?.cfg.catalog
    if(this.busy||this.inflight||this.corrupt||r?.alive||!catalog?.some(m=>!m.bytes||!m.strata?.resources))return
    if(this.upgradeAttempt===catalog)return this.upgradePending
    this.upgradeAttempt=catalog
    return this.upgradePending=(async()=>{
    try{
      const fresh=await r.driver.catalog(new Runtime('strata',{...r.cfg,catalog:[]}))
      if(this.busy||this.inflight||r.alive||this.runs.strata!==r||catalog!==r.cfg.catalog)return
      const merge=m=>{
        const match=fresh.find(a=>a.id===m.id)
        return match?{...m,bytes:m.bytes||match.bytes,strata:match.strata}:m
      }
      const updated=catalog.map(merge)
      if(JSON.stringify(updated)===JSON.stringify(catalog))return
      this.upgradeAttempt=r.cfg.catalog=updated
      r.models=r.models.map(merge)
      this.save()
    }catch{} // Offline or permission denied: keep the original catalog.
    })()
  }
  async checkLibrary(){
    if(!this.cfg.sharedLayout||this.busy||this.inflight||this.agentBusy?.()||this.closing||this.corrupt)return
    const root=dirs(this.cfg).models
    if(!root||!existsSync(root))return
    const stamp=await libraryStamp(root)
    if(this.libraryRows&&this.libraryIndex?.snapshot===stamp)return
    if(this.busy||this.inflight||this.agentBusy?.()||this.closing||root!==dirs(this.cfg).models)return
    await this.exclusive(()=>scanLibrary(this,false,true,stamp))
  }
  async inspectNow() {
    await this.upgradeStrata()
    if(this.active==='llamacpp'&&this.cfg.rpc?.enabled&&this.cfg.rpc.role==='worker'&&!this.rpc?.server&&!this.busy)this.active=null
    const live = this.runs[this.active]
    if (this.active === col && this.engine.child) {
      this.engine.monitorUntil = Date.now() + 5200
      await collect(this.engine, this.engine.child)
    }
    if (live?.alive && !this.sampling && Date.now() - (this.at || 0) > 4200) {
      this.at = Date.now()
      this.sampling = true
      const pid = live.child?.pid || live.daemon
      try {
        const target=live.key==='strata'?await live.driver.sample(live):pid
        const sample = await measureResources(
          { python: this.engine.python || '/usr/bin/python3', child: { pid:target } },
          this.previous,
        )
        if (pid === (live.child?.pid || live.daemon) && this.active === live.key) {
          this.previous = sample
          const rest = { ...sample }
          delete rest.raw
          this.resources = sample ? rest : undefined
        }
      } finally {
        this.sampling = false
      }
    }

    const keys = [col, ...Object.keys(drivers)]
    await Promise.all(
      keys.map(async (k) => {
        const r = this.runs[k]
        await this.externalState(k)
        if(k==='exo'&&this.active===k)return this.syncCluster(r)
        if (r?.alive && r.ready && r.driver.resident && !this.busy && !this.inflight) {
          await this.refreshResident(r)
        }
      }),
    )
  }
  // Read only already available, non-sensitive values from the active run.
  chatInfo(k,id,waiting){
    if(waiting||!id)return
    if(k===col){
      const e=this.engine
      return {ctx:e.metrics?.context,thinking:e.cfg.noThinking?'Off':'Model default',
        mtp:e.mtp?(['Auto','Requested','Off'][e.mtp.mode]):undefined}
    }
    const r=this.runs[k]
    if(!r.ready||r.id!==id||k==='omlx'&&r.confirmed!==id)return
    const p=r.profile
    return {ctx:r.context||p.ctx,thinking:p.thinking?'On':'Off',
      mtp:k==='strata'?r.strataState?.mtp:
          k==='unsloth'&&p.speculative?(p.speculative.includes('mtp')?'Requested':'Off'):undefined}
  }
  async refreshResident(r) {
    const epoch=this.epoch, child=r.child, id=r.id
    const current=()=>this.active===r.key && this.epoch===epoch && r.child===child &&
      r.ready && !this.busy && !this.inflight && r.id===id
    try {
      const actual=await r.driver.resident(r)
      if(!current())return
      r.id=actual
      r.unverified=false
    } catch { if(current()) r.unverified=true }
  }
  async chatPressure(){
    if(!this.busy&&!this.inflight)return
    const sample=(this.active===col?this.engine:this.runs[this.active])?.loadSample
    if(sample)return sample.pressure
    if(this.launch?.started!=null)return
    if(this.runs.strata?.loadControl?.pressure)return this.runs.strata.loadControl.pressure

  }
  // Read every field of a transition in one synchronous pass.
  progressSnapshot() {
    const trial=this.expertTrial
    const runtime=this.runs?.llamacpp
    const activeTrial=trial && trial.measuring && runtime?.moeTrial && runtime.ready && runtime.expertRun?.id===trial.id
    return {...(trial?{expertTrial:{...trial,actual:activeTrial?runtime.expertRun.actual:undefined}}:{}),
      testing:!!this.cancel,stage:this.stage,
      phaseKey:this.stage?.startsWith('Verification · ')?this.verifyingKey:this.active,
      rpcProgress:this.loadProgress(),
      stopMs:this.releaseAt!=null&&this.stage?performance.now()-this.releaseAt:undefined}
  }
  async view(light = false, sid) {
    const source=this.active, stage=this.stage, launch=this.launch
    const pressure=light&&sid&&stage?await this.chatPressure():undefined
    const fresh=source===this.active&&stage===this.stage&&launch===this.launch
    const info = this.refreshRoutes()
    const ramBytes=totalmem()
    const library = light ? undefined : this.cfg.library || defaultLibrary()
    const rows = [col, ...Object.keys(drivers)].map((k) => {
      const r = this.runs[k],
        d = r?.d || base,
        c = this.cfg[k] || {},
        a = this.installed(k)
      const waiting = this.waiting(k)
      const id = waiting || (r ? r.id : this.engine.child ? this.engine.id : null)
      const live =
        this.live(k) ||
        (k === col && this.active === col && !!this.engine.server?.listening && !this.engine.held)
      const catalog=this.list(k)
      const models = light&&k==='splash'?catalog.filter(m=>m.splash?.ready):catalog
      const known = k === col ? this.scanned === true : !!r.cfg.checked
      let sourceHint
      if (!light && [col, 'llamacpp', 'omlx','exo','splash'].includes(k)) {
        try {
          sourceHint = selectedSource(this,k,library)
        } catch {}
      }
      const active=live && this.active===k
      const audit=light&&sid&&active&&id&&!waiting&&this.engine.modeKey?
        delivery(r||this.engine,sessionKey(this.engine.modeKey,sid),id):undefined
      const names=light?models.filter(m=>m.label&&m.label!==m.id).map(m=>[m.id,m.label]):[]
      return {
        key: k,
        known,
        ...(active&&r?.unverified?{unverified:true}:{}),
        ...(audit?{audit}:{}),
        ...(names.length?{names:Object.fromEntries(names)}:{}),
        lazy: !!waiting || (k === 'omlx' && !!id && r.confirmed !== id),
        hasModels: models.length > 0,
        ...(k==='splash'&&!light?{prefixLimit:r.ready?r.prefixLimit:undefined,cacheInfo:r.cacheInfo}:{}),
        ...(k==='splash'&&catalog.length&&!catalog.some(m=>m.splash?.ready)?{draftRequired:true}:{}),
        ...(light && known ? { modelIds: models.map((m) => m.id) } : {}),
        needsModel: k === col || k==='strata' || (!!d.needsRoot&&k!=='exo'&&!(k==='llamacpp'&&this.cfg.rpc?.enabled&&this.cfg.rpc.role==='worker')),
        ...(k==='llamacpp'&&!light&&this.rpc?{rpc:{...this.rpc.view(),settings:this.cfg.rpc||defaults(),build:available(binary(a.exe))?protocol(a.exe):''}}:{}),
        ...(k==='exo'?{cluster:live?clusterDriver.summary(r.cluster):null,startup:c.startup,preferred:c.preferred,role:c.role,namespace:c.namespace||'LIM-Home',online:c.online!==false}:{}),
        ...(light&&sid&&live&&this.active===k?{chatInfo:this.chatInfo(k,id,waiting)}:{}),
        ...(light&&id?{modelName:models.find(m=>m.id===id)?.label}:{}),
        toolFlags:normalize(this.policy(k,id,sid).tools),
        toolScope:this.policy(k,id,sid).scope,
        autoLink:preferences(this,k).link,
        autoSync:preferences(this,k).sync,
        registered: info?.routes.has(d.provider) ?? false,
        fault:
          (this.activationError?.key === k ? this.activationError.message : null) ||
          (this.active === k && (r ? r.chatError || r.issue : this.engine.error)) ||
          null,
        dirty: !!r?.dirty,
        processing: this.active === k && (this.inflight || !!this.engine.forwarding),
        name: d.name,
        sourceHint,
        provider: info?.routes.get(d.provider)?.provider || d.provider,
        duplicate: !!info?.conflicts.has(d.provider),
        gateway: d.gateway,
        port: r?.port || 8000,
        ...a,
        live,
        id,
        external: this.remote[k],
        session: !light && this.remote[k] ? this.sessions[k]?.public : undefined,
        notice: r?.notice,
        gui: r?.gui,
        selected:
          k === col
            ? this.engine.models.find((m) => m.path === this.engine.cfg.selected && !m.error)?.id
            : c.selected,
        ...(light
          ? {}
          : {
              ...(k==='splash'&&r.ready?{splashStats:r.splashStats}:{}),
              ...(k==='strata'?{strataStatus:r.ready?r.strataState:null,strataIssues:r.strataIssues,authenticated:r.verified===true}:{}),
              ...(k === 'unsloth' ? { authentication: authSummary(r) } : {}),
              thinkingControl:
                ['ollama', 'unsloth'].includes(k) && id && r.thinkingControl?.id === id
                  ? r.thinkingControl
                  : undefined,
              ...(k==='llamacpp'?{expertRun:r.ready?r.expertRun:null,expertLast:r.expertLast,moeCaps:r.moeCaps,calibration:r.calibration?.exe===r.exe&&r.calibration&&models.some(m=>m.id===r.calibration.id&&m.bytes===r.calibration.bytes)?{...r.calibration,exe:undefined}:null}:{}),
              diskSupport:k==='llamacpp'?r.diskSupport:undefined,
              fields: r ? { ...common, ...d.fields } : null,
              connection:connection(this,k,info),
              libraryAvailable:folder(k===col?this.engine.cfg.root:c.root),
              sourceInfo:status(this,k),
              setup:inventory(this,k,library,a),
              models:models.map(m=>{
                const actual=k===col?this.engine.models.find(a=>a.id===m.id):m
                const profile=this.cfg.policies?.[policyId(k,m.id)]
                const settings=k===col?this.engine.cfg.profiles?.[actual?.path]:c.profiles?.[m.id]
                const history=this.protection.rows.get(fingerprint(k,m.id,settings))
                return {...m,history,communication:profile, capabilities:{
                  dense:actual?.dense,metal:actual?.canSelectMetal,efforts:actual?.efforts,
                  mtp:actual?.mtp?.available,arch:actual?.arch,
                  plan:estimate(k,actual,settings,ramBytes),
                  ...recommendation(k,actual,null,this.active===k?(k===col?this.engine.resources:this.resources):null)
                }}
              }),
              config: {
                exe: c.exe || '',
                python: c.python || '',
                ...(k === col ? { metalDir: c.metalDir || '', metalResolved: metalFolder(this.engine) } : {}),
                root: k === col ? this.engine.cfg.root : c.root || '',
                port: r?.port,
                profiles: c.profiles,
                tools: c.tools,
              },
              installs: (this.cfg.installs[k] || []).map(v=>({...v,title:displayVersion(k,v),missing:!!v.exe&&!existsSync(v.exe)})),
              diagnostic: this.diagnostics[k],
              last: k === col ? undefined : r.last,
              context: k === col ? this.engine.metrics?.context : r.id ? r.context : undefined,
              backend:
                k === col
                  ? this.engine.backend
                  : r.gui
                    ? 'Desktop'
                    : k==='exo'?'EXO · MLX':k === 'lmstudio'
                      ? (r.alive ? 'llmster' : 'Automatic')
                      : 'Background',
              results: this.benchmarks[k],
            }),
      }
    })
    return {
      library,
      ...(!light&&this.cfg.sharedLayout?{paths:dirs(this.cfg),libraryRows:this.libraryRows}:{}),
      libraryExists:!!library&&folder(library),
      ...(light && sid ? { firstModel: this.firstModel(sid, info) } : {}),
      ...this.progressSnapshot(),
      rows,
      active: this.active,
      busy: !!(this.busy || this.inflight || this.blocked()),
      automatic: this.cfg.automatic,
      protection:this.protection.mode(),
      deferred: this.cfg.deferred === true,
      ...(fresh&&pressure!=null?{memoryPressure:pressure}:{}),
      lastStop: this.lastStop,
      message: this.message,
      chip: cpus()[0]?.model,
      ram: Math.round(ramBytes / 2 ** 30),
      macCheck:light?undefined:this.macCheck,
      quietSeconds:light?undefined:silence(this),
      quietPhase:light?undefined:this.streamPhase,
      recovery:!light&&!this.active&&this.restorePoint&&this.restorePoint.until>Date.now()
        ?{key:this.restorePoint.key,name:this.runs[this.restorePoint.key]?.d.name||base.name,ticket:this.restorePoint.ticket}:undefined,
      resources: this.active === col ? this.engine.resources : this.resources,
    }
  }
  async exclusive(fn) {
    const e = this.engine
    check(!this.corrupt, 'Unable to read preferences. Verify local-inference-manager.json.')
    check(
      !this.busy &&
        !this.inflight &&
        !this.blocked() &&
        !e.forwarding &&
        !e.pending &&
        !e.receiving &&
        !e.control,
      'Wait for the end of the current operation.',
    )
    this.busy = true
    this.epoch = (this.epoch || 0) + 1
    this.message = ''
    try {
      return await fn()
    } catch (err) {
      this.message = err.exoChallenge ? '' : String(err.message || 'Operation failed').slice(0, 240)
      throw err
    } finally {
      if(this.runs?.exo)delete this.runs.exo.consent
      this.busy = false
      this.releaseAt = null
      this.stage = ''
    }
  }
  async release() {
    const k = this.active,
      e = this.engine
    if (!k) return
    if(k==='llamacpp'&&this.rpc?.server){
      check(!this.rpc.lease,'Worker in use by '+this.rpc.lease?.name+'. Stop sharing in Cluster before switching.')
      await this.rpc.stop()
    }
    const started = performance.now()
    const label = this.runs[k]?.d.name || base.name
    this.stage = 'Stopping · ' + label
    this.releaseAt = started
    if (k === col) {
      e.pendingModel = null
      e.held = true
      await e.dispatch('stop')
      await closeServer(e.server)
      e.server = null
    } else {
      const r = this.runs[k]
      await r.stop((phase) => { this.stage = phase + ' · ' + r.d.name })
      await closeServer(r.gateway)
      r.gateway = null
    }
    const warning=k==='exo'?this.runs.exo.stopWarning:null
    this.lastStop = { key: k, name: label, ms: performance.now() - started, ...(warning?{warning}:{}) }
    this.releaseAt = null
    this.sessions[k] = null
    this.remote[k] = false
    this.active = null
    this.resources = null
    this.previous = null
    this.at=0
    this.macCheck=null
  }
  async checkExternal(k) {
    const e = this.engine
    if (k !== this.active) {
      if(k!=='strata'&&this.active!=='strata'&&this.remote.strata&&await this.runs.strata.driver.external().catch(()=>false))
        throw Error('Quit Strata Desktop or stop its external session before switching.')
      if (k !== 'lmstudio' && this.active !== 'lmstudio' && this.remote.lmstudio) {
        await this.externalState('lmstudio', true)
        if (this.remote.lmstudio)
          throw Error('First manage the external LM Studio session from the Service tab.')
      }
      for (const [name, other] of Object.entries(this.runs)) {
        if (name !== this.active && name !== k && (await this.portInUse(other.port))) {
          const endpoint = {
            ollama: '/api/tags',
            lmstudio: '/api/v1/models',
            llamacpp: '/props',
            splash:'/v1/models',omlx: '/v1/models',
            exo:'/node_id',strata:'/health',
            unsloth: '/api/health',
          }[name]
          const probe = await other.api(endpoint, null, 1200).catch(() => null)
          if (
            probe &&
            ((name==='strata'&&probe.service==='strata')||(name==='exo'&&typeof probe==='string')||(name === 'unsloth' && /^Unsloth/i.test(probe.service)) ||
              Array.isArray(probe.models) ||
              Array.isArray(probe.data) ||
              probe.default_generation_settings)
          )
            throw Error('Close the external service on the port first ' + other.port + '.')
        }
      }
      if (k !== col && this.active !== col && e.port && (await this.portInUse(e.port))) {
        const checkRemote = await fetch('http://127.0.0.1:' + e.port + '/health', {
          redirect: 'error',
          signal: AbortSignal.timeout(1000),
        })
          .then((x) => x.json())
          .catch(() => null)
        if (checkRemote?.status === 'ok') throw Error('Close the external Colibrì first.')
      }
    }
    this.verifyingKey = k
    this.stage = k==='exo' && this.runs[k]?.autoJoinTarget ? clusterDriver.modelPhase(this.runs[k].cluster,this.runs[k].autoJoinTarget)+' · EXO' : 'Verification · ' + (this.runs[k]?.d.name || base.name)
  }
  async activate(k, id, defer = this.cfg.deferred === true) {
    this.activationError = null
    const old=this.active
    const previous=old&&old!==k&&old!=='exo'&&!this.cancel&&this.live(old)&&!this.waiting(old)&&
      (old===col?this.engine.id:this.runs[old]?.id)
    try {
      const result=await this.startEngine(k,id,defer)
      this.restorePoint=null
      if(!this.cancel)await connect(this,k)
      if(!this.cancel&&this.cfg.sharedLayout)verified(this,k)
      return result
    } catch (err) {
      if(err.exoChallenge||err.empty&&err.beforeRelease)throw err
      // Only offer the last confirmed model after a completed shutdown.
      // The session remains paused until an explicit selection. Never replay a turn.
      if(previous&&!this.active&&!this.closing)
        this.restorePoint={key:old,id:previous,ticket:randomUUID(),until:Date.now()+300000}
      if(err.code==='LIM_CANCELLED'){this.activationError=null;throw err}
      this.activationError = { key: k, ...(k==='exo'&&id?{model:id}:{}), message: String(err.message || 'Failed to start').slice(0, 200) }
      throw err
    }
  }
  async startEngine(k, id, defer = false) {
    check(!this.closing, 'Plugin shutting down.')
    const r = this.runs[k],
      e = this.engine
    if(k==='llamacpp'){
      r.rpc=this.rpc;r.rpcConfig=this.cfg.rpc
      if(r.rpcConfig?.enabled&&r.rpcConfig.role==='worker')throw Error('This Mac is a worker. Open Cluster to change roles.')
    }
    const issue = this.installed(k).issue
    check(!issue, issue)
    if (k === col && e.corrupt) throw Error('Check Colibrì\'s profile.')
    await this.checkExternal(k)
    if (!r) {
      check(e.server?.listening || !e.port || !(await this.portInUse(e.port)), 'Port 8000 occupied.')
      e.models = await e.panelCatalog(await e.scan(e.cfg.root, false))
      const m =
        e.models.find((x) => !x.error && (id ? x.id === id : x.path === e.cfg.selected)) ||
        (!id && e.models.find((x) => !x.error))
      this.scanned = true
      if(!m&&!e.models.some(x=>!x.error))throw Object.assign(Error('No compatible Colibrì model. Check the library and build.'),{code:'LIM_REMOVED',empty:true,beforeRelease:true})
      if (!m && id) throw Object.assign(Error('Model removed. Choose a model from the updated catalog.'), {code:'LIM_REMOVED',beforeRelease:true})
      check(m, 'Select a model available in Colibrì.')
      validated(m, e.cfg.profiles[m.path])
      await metalEnv(e, m, e.cfg.profiles[m.path])
      id = m.id
    } else {
      check(r.gateway?.listening || !(await this.portInUse(r.d.gateway)), 'Gateway port occupied.')
      // A server-only catalog cannot be refreshed while another engine owns the Mac.
      if(this.active&&this.active!==k&&['ollama','lmstudio'].includes(k)&&!r.alive&&r.cfg.checked&&!r.models.length)
        throw Object.assign(Error('Last catalog empty. Stop the active engine and refresh '+r.d.name+' in Overview.'),{empty:true,beforeRelease:true})
      try {
        id = await r.preflight(id)
      } catch (error) {
        if (error.code === 'LIM_REMOVED' && r.catalogRead){this.remember(k);error.beforeRelease=true}
        throw error
      }
    }
    if(k==='exo'&&!r.alive)check(this.exoJoining,'EXO requires explicit participation. Select EXO in chat or Start in Overview.')
    if (this.active !== k) await this.release()
    if(k==='exo')r.privateDir=join(dirs(this.cfg).engines,'exo','Node',r.cfg.namespace||'LIM-Home')
    this.active = k
    // Joining and resuming share one progress timeline, including the second preflight.
    const clusterPhase = k !== 'exo' ? '' : this.exoJoining ? 'Joining cluster' : id ? clusterDriver.modelPhase(r.cluster,id) : ''
    this.stage = (clusterPhase || 'Starting') + ' · ' + (r?.d.name || base.name)
    const job=this.launch
    if(job?.manual&&!job.done&&job.key===k){
      job.modelId=id
      job.started=clusterPhase ? (job.clusterStart ??= performance.now()) : performance.now()
    }
    try {
      if (r) {
        if (!r.gateway) r.gateway = await this.open(this, r)
        await r.activate(
          id,
          true,
          phase => {
            this.stage = ((k==='exo'&&phase) || clusterPhase || 'Loading') + ' · ' + r.d.name
          },
          defer,
        )
        r.dirty = false
        r.unverified = false
        r.cfg.selected = k==='exo' ? (id||r.id||r.cfg.selected||'') : id
        this.remember(k)
        if(k==='exo')this.watchCluster(r)
      } else {
        if (!e.server) await e.external()
        check(!e.externalServer, 'Port 8000 occupied.')
        e.held = false
        if (defer && e.child && e.id !== id) {
          await e.dispatch('stop')
          e.held = false
        }
        e.pendingModel = defer && !e.child ? id : null
        if (e.pendingModel && e.cfg.multi === false) {
          const selected = e.models.find((m) => m.id === id).path
          if (selected !== e.cfg.selected) e.save({ ...e.cfg, selected })
        }
        if (!defer) {
          this.stage = 'Loading · ' + base.name
          await e.dispatch('load', { selected: e.models.find((x) => x.id === id).path })
        }
      }
      this.remote[k] = false
      this.sessions[k] = null
      if (r?.notice) this.message = r.notice
    } catch (err) {
      if (r?.catalogRead && id && !r.models.some((x) => x.id === id)) this.remember(k)
      if (!this.live(k)) await this.release()
      throw err
    }finally{
      if(job){delete job.started;delete job.modelId}
    }
  }
  // The host directory selector also saves a global preference. Keep explicit
  // choices in the same private file as the session bindings instead.
  // Commit a per-chat interlock before provisioning or changing any service.
  // Leave the last confirmed owner intact for conflict checks, but never route to it.
  pauseChoice(token, key) {
    this.moves.delete(token)
    const previous = this.cfg.choices[token]
    if (previous?.paused && previous.key === key) return
    this.cfg.choices[token] = { key, paused: true }
    this.save()
  }
  // The request only retains a digest and the identity of its confirmed choice.
  // A late failure cannot invalidate a more recent selection.
  onLoadFailure(sid, key) {
    const token = digest(sid)
    const choice = this.cfg.choices[token]
    return () => {
      if (key && this.active === key && this.cfg.sessions[token] === key &&
          this.cfg.choices[token] === choice) this.pauseChoice(token, key)
    }
  }
  paused(sid) {
    return !!sid && this.cfg.choices[digest(sid)]?.paused === true
  }
  choice(sid) {
    if (!sid) return
    const token = digest(sid)
    const key = this.cfg.sessions[token]
    const item = this.cfg.choices[token]
    if (!item || item.paused || item.key !== key || !(key === col || Object.hasOwn(this.runs, key))) return
    const canonical = (this.runs[key]?.d || base).provider
    const provider = this.route(key)?.provider || canonical
    return { provider, model: item.model }
  }
  guardChoice(sid, selection) {
    const token = digest(sid)
    const target = this.cfg.choices[token]
    if (target?.paused)
      throw Error('Change not completed. Select an engine and model in Local Inference Manager to resume.')
    const k = this.active
    if (k && this.runs[k]?.ready && !this.waiting(k) && !this.runs[k].id && !this.runs[k].models.length)
      throw Error('No chat model available. Choose another engine or update the catalog.')
    if (!target || target.key !== this.cfg.sessions[token]) return
    if (!target.model) throw Error('Choose a model from the local selector before sending.')
    if (target.key !== this.key(selection?.provider) || target.model !== selection?.model)
      throw Error('The chat model is not confirmed. Select it again in Local Inference Manager.')
    const key = target.key
    // A cold Colibri catalogue is populated by preflight, before any inference.
    if (key === col && !this.scanned && !this.engine.models?.length) return
    const inventory = key === col ? this.engine.models : this.runs[key]?.models
    if (!inventory?.some(m => !m.error && m.id === target.model))
      throw Error('Model removed. Choose a model from the updated catalog.')
  }
  bindChoice(token, key, model, provider) {
    const prior = this.cfg.sessions[token], previous = this.cfg.choices[token]
    this.cfg.sessions[token] = key
    this.cfg.choices[token] = { key, model }
    try {
      this.save()
    } catch (error) {
      if (prior) this.cfg.sessions[token] = prior
      else delete this.cfg.sessions[token]
      if (previous) this.cfg.choices[token] = previous
      else delete this.cfg.choices[token]
      throw error
    }
    this.moves.delete(token)
    if (!model) return
    if (this.moves.size >= 128) this.moves.delete(this.moves.keys().next().value)
    this.moves.set(token, { provider, model })
  }
  destination(session) {
    const row = this.moves.get(digest(session.id)) || this.choice(session.id)
    return row?.model && this.key(row.provider) === this.active ? row : undefined
  }
  // Read only. No engine switch, provider provisioning, credentials or default writes.
  firstModel(sid, info = this.refreshRoutes()) {
    const k = this.active
    if (
      !k ||
      !sid ||
      this.paused(sid) ||
      this.cfg.sessions[digest(sid)] ||
      this.closing ||
      this.corrupt ||
      this.busy ||
      this.inflight ||
      this.blocked() ||
      this.remote[k]
    )
      return
    const r = this.runs[k],
      e = this.engine
    let model
    if (k === col) {
      if (!e.server?.listening || e.held || e.externalServer || e.closed) return
      model = e.child
        ? e.id
        : e.pendingModel || e.models.find((m) => !m.error && m.path === e.cfg.selected)?.id
    } else {
      if (!r?.gateway?.listening || (!(['splash','strata','llamacpp'].includes(k) && r.pendingModel) && (!r.alive || !r.ready))) return
      model = r.pendingModel || r.id
    }
    const canonical = (r?.d || base).provider
    const route = info?.routes.get(canonical)
    if (
      !route ||
      info.conflicts.has(canonical) ||
      !safeId(model) ||
      !this.list(k).some((m) => m.id === model) ||
      !Array.isArray(route.models) ||
      !route.models.some((m) => m?.id === model)
    )
      return
    return { provider: route.provider, model }
  }
  async ensure(provider, id, session) {
    const k = this.key(provider)
    if (!k) return
    check(safeId(id) && session?.id, 'Incomplete local selection.')
    const token = digest(session.id)
    if (this.cfg.choices[token]?.paused) throw Error('Change not completed. Select the model again.')
    let old = this.cfg.sessions[token]
    if (!old && this.history && session.seq > 0 && session.requestHeader?.()) {
      old = await this.history(session)
      if (old) {
        this.cfg.sessions[token] = old
        this.save()
      }
    }
    check(
      !old || old === k,
      'Change the engine from the Local Inference Manager selector or open a new chat.',
    )
    check(!this.busy, 'Engine change in progress.')
    if (
      this.active !== k ||
      (!this.live(k) && !(k === col && this.engine.server?.listening && !this.engine.held))
    ) {
      check(this.cfg.automatic, k==='exo' ? 'Start EXO from the chat engine menu or Overview.' :
        'Start ' + (this.runs[k]?.d.name || base.name) + ' in Overview or from the local selector.')
      await this.exclusive(async () => {
        try {
          await this.activate(k, id)
        } catch (error) {
          this.pauseChoice(token, k)
          throw error
        }
      })
    }
    if (!old) {
      this.cfg.sessions[token] = k
      this.save()
    }
  }
  async scan(k) {
    try {
      const result=await this.readCatalog(k)
      if(!this.cancel&&this.active===k)await connect(this,k)
      return result
    } catch (e) {
      throw Error('Catalog not available · ' + e.message.slice(0, 125))
    }
  }
  async readCatalog(k) {
    if (k === col) {
      const e = this.engine
      e.models = await e.panelCatalog(await e.scan(e.cfg.root, false))
      this.scanned = true
      return
    }
    const r = this.runs[k]
    if (!r.d.needsRoot && !r.d.offlineCatalog && !r.alive && k !== 'unsloth') return
    r.models = await r.driver.catalog(r)
    this.remember(k)
  }
  async installColibri(x, checked) {
    const e = this.engine
    check(!this.live(col) && !e.child && !this.remote[col], 'Turn off Colibrì before changing folders.')
    check(
      [x.root, x.exe ?? '', x.python ?? ''].every(allowed) && x.root && folder(x.root),
      'Select an existing models folder.',
    )
    const root = resolve(x.root)
    const previous = {
      capabilities: {
        metal: e.metal,
        metalReady: e.metalReady,
        metalCheck: e.metalCheck,
        scanned: e.scanned,
      },
      metalDir: e.metalDir,
      cfg: e.cfg,
      models: e.models,
      cache: e.scanCache,
      scanned: this.scanned,
      c: e.c,
      python: e.python,
      config: structuredClone(this.cfg),
    }
    try {
      this.paths(x)
      e.scanCache = {}
      const models = await e.panelCatalog(checked || (await e.scan(root, false)))
      const selected = models.some((m) => !m.error && m.path === e.cfg.selected) ? e.cfg.selected : ''
      if (root !== e.cfg.root || selected !== e.cfg.selected)
        e.save({ ...e.cfg, root, selected, chooseLater: !selected })
      this.configure(col, { ...x, root })
      e.models = models
      this.scanned = true
      this.message = models.some((m) => !m.error)
        ? 'Verified folder. Updated catalog.'
        : 'Saved folder. No chat model available.'
    } catch (error) {
      e.c = previous.c
      Object.assign(e, previous.capabilities)
      e.metalDir = previous.metalDir
      e.python = previous.python
      this.cfg = previous.config
      for(const [key,r] of Object.entries(this.runs))r.cfg=this.cfg[key]
      bindLibrary(this)
      this.scanned = previous.scanned
      e.models = previous.models
      e.scanCache = previous.cache
      if (e.cfg !== previous.cfg) e.save(previous.cfg)
      throw error
    }
  }
  configure(k, x) {
    check(!this.live(k), 'Turn off the engine before changing the installation.')
    check(
      [x.exe, x.python, x.root].every((v) => allowed(v ?? '')),
      'Use absolute routes.',
    )
    if (k !== col) {
      const c = this.cfg[k],
        p = Number(x.port)
      check(
        Number.isInteger(p) &&
          p >= 1024 &&
          p <= 65535 &&
          ![
            8000,
            ...Object.values(this.runs).flatMap((r) => (r.key === k ? [r.d.gateway] : [r.port, r.d.gateway])),
          ].includes(p),
        'Invalid or already assigned port.',
      )
      Object.assign(c, {
        exe: x.exe || '',
        root: x.root || '',
        port: p,
        catalog: [],
        checked: false,
        selected: '',
      })
      this.runs[k] = new Runtime(k, c)
      this.runs[k].protection=this.protection
      if (k === 'unsloth') this.runs[k].privateDir = join(dirname(this.file), 'lim-unsloth')
      this.remote[k] = false
      this.sessions[k] = null
    } else {
      this.remote[k] = false
      this.sessions[k] = null
      this.cfg.colibri = { modelRoot:x.root, exe: x.exe || '', python: x.python || '', metalDir: x.metalDir || '' }
      this.paths(this.cfg.colibri)
      this.engine.models = []
      this.engine.scanCache = {}
      this.scanned = false
    }
    bindLibrary(this)
    if (x.label?.trim()) {
      const label = x.label.trim().slice(0, 45)
      const items = (this.cfg.installs[k] ??= [])
      const index = items.findIndex((v) => v.label === label)
      const meta =
        index >= 0 && items[index].exe === x.exe
          ? { source: items[index].source, detail: items[index].detail,origin:items[index].origin, families:items[index].families }
          : {}
      items.splice(index < 0 ? items.length : index, index < 0 ? 0 : 1, {
        label,
        ...meta,
        exe: x.exe,
        root: x.root,
        python: x.python,
        ...(k === col ? { metalDir: x.metalDir || '' } : {}),
        port: x.port,
      })
    }
    this.save()
  }
  async export(k, id) {
    const c = this.cfg[k],
      kind = id ? 'model' : 'engine'
    const data = id
      ? { id, profile: fields(drivers[k].definition, c.profiles[id]) }
      : { port: c.port, tools: c.tools, root: c.root,...(k==='exo'&&c.role?{cluster:clusterDriver.settings(c)}:{}) }
    const name =
      'lim-' + k + '-' + (id ? id.replace(/[^\w.-]/g, '-').slice(0, 65) : kind) + '-' + Date.now() + '.json'
    writeFileSync(
      join(homedir(), 'Downloads', name),
      JSON.stringify({ format: 'lim/4', key: k, kind, ...data }, null, 2),
      { flag: 'wx', mode: 0o600 },
    )
    this.message = 'Saved in Download · ' + name
  }
  async test(k, id, signal, full = false) {
    const start = performance.now()
    await this.activate(k, id, false)
    const setup = performance.now() - start
    const r = this.runs[k],
      e = this.engine,
      rows = []
    const samples = [[], []]
    const prompts = ['Repeat only the word moon.', 'Write a JS function that sorts an array of numbers.']
    const name = r?.d.name || base.name
    const host = r || {
      auth: e.auth,
      d: base,
      port: Number(new URL(e.url).port),
      profile: { ctx: e.metrics?.context || 8192 },
      driver: { chat: (_, body) => ({ path: '/v1/chat/completions', body: benchmarkPayload(e, id, body) }) },
    }
    const probe = async (label, prompt, max, checkEnd = false) => {
      signal.throwIfAborted()
      this.stage = name + ' · ' + label
      let text = ''
      const m = await generate(
        host,
        {
          model: id,
          stream: true,
          temperature: 0,
          messages: [{ role: 'user', content: prompt }],
          max_tokens: max,
        },
        signal,
        async (delta) => {
          text += delta.content || ''
        },
        true,
      )
      check(text.trim(), 'Test with no visible response · ' + name + ' · ' + label)
      if (r) r.confirmed = id
      Object.assign(m, checkAnswer(label, text, m.reason))
      if (checkEnd) m.completed = m.passed
      if (!m.prefillRate && m.prefillMs > 0 && m.usage.prompt_tokens > 0 && m.cached === 0)
        m.prefillRate = (m.usage.prompt_tokens * 1000) / m.prefillMs
      return m
    }
    const cold = await probe('First request', 'Reply only OK.', 24)
    for (let n = 1; n <= 3; n++)
      for (const [i, prompt] of prompts.entries()) {
        const m = await probe((i ? 'Code' : 'Short') + ' · ' + n + '/3', prompt, i ? 96 : 24)
        samples[i].push(m)
      }
    for (const [i, group] of samples.entries())
      rows.push({ ...medianReport(group), setup, name: i ? 'Code' : 'Short', id, ...(!i ? { cold } : {}) })
    if (full) {
      const ctx = Math.min(host.profile.ctx, host.context || Infinity)
      const size = Math.max(6, Math.min(96, Math.floor((ctx - 240) / 16)))
      const table = Array.from({ length: size }, (_, i) => 'ID ' + i + ' | value ' + (100 + i)).join('\n')
      const prompt =
        'For ID 4 return only the digits of the value column. No other words.\n' +
        table
      for (const label of ['Reading', 'Rereading']) {
        const m = await probe(label, prompt, 24)
        rows.push({ ...m, name: label, id })
      }
      const label = 'Long response'
      if (ctx >= 1024 && (!host.profile.max || host.profile.max >= 512)) {
        const m = await probe(
          label,
          'Write ten tips for organizing a library. Write one short sentence per line, numbered 1. through 10. Then write only END409 on a separate line.',
          512,
          true,
        )
        rows.push({ ...m, name: label, id })
        const html = 'HTML structure'
        rows.push({
          ...(await probe(
            html,
            'Return exactly one fenced html code block. Inside, use only <html><body> followed by four buttons with ids b1 to b4 and short text labels, then </body></html>. No other attributes, tags or explanation. Close the Markdown fence.',
            256,
          )),
          name: html,
          id,
        })
      } else rows[0].skipped = 'Long tests and HTML excluded for context or response limit.'
      this.stage = name + ' · Resources at rest'
      const child = r ? { pid: r.child?.pid || r.daemon } : e.child
      const source = { python: e.python || '/usr/bin/python3', child }
      await delay(700, undefined, { signal })
      const before = await measureResources(source)
      if (before) {
        await delay(1300, undefined, { signal })
        const after = await measureResources(source, before)
        if (after) {
          delete after.raw
          rows[0].idle = after
        }
      }
    }
    if (!r) e.kvReset = 'Synthetic test. Previous reuse not verifiable.'
    return rows
  }
  // The HTTP request acknowledges a launch immediately. Polls never replay a command.
  async panelCommand(x) {
    if(x.action==='cancelChatLoad'){
      const job=this.launch
      const load=this.runs.strata.loadControl
      check(x.key==='strata'&&this.active==='strata'&&x.sessionId&&job?.sid===x.sessionId&&
        !job.done&&load?.id&&load.id===x.ticket,'This load has already ended.')
      load.cancelled=true
      return {accepted:true}
    }
    if(x.action==='rpcJob'){
      const job=this.launch
      check(job&&job.id===x.ticket&&job.sid===x.sessionId,'Load status expired. Refresh the panel.')
      if(!job.done)return {launchTicket:job.id}
      if(job.error)throw job.error
      return job.result
    }
    const cfg=this.cfg.rpc
    const manual=['start','restart','switchLocal','joinLocal','join','restoreEngine'].includes(x.action)
    const slow=manual||x.action==='calibrateExperts'||x.action==='libraryPrepare'||x.action==='libraryCompare'||x.key==='strata'&&['syncLocal','compareMtpStrata','compare'].includes(x.action)
    if(!x.background||(!slow&&(x.key!=='llamacpp'||!cfg?.enabled||cfg.role==='worker'||
      !['start','restart','switchLocal','syncLocal'].includes(x.action))))return this.command(x)
    check(!this.launch||this.launch.done,'Another model load is running.')
    const job=this.launch={id:randomUUID(),sid:x.sessionId,key:x.key,manual}
    this.command(x).then(result=>{job.result=result},err=>{job.error=err}).finally(()=>{
      job.done=true
      setTimeout(()=>{if(this.launch===job)this.launch=null},60000).unref()
    })
    return {launchTicket:job.id}
  }
  loadProgress(){
    const op=this.launch
    if(op?.started!=null&&!op.done&&this.active===op.key){
      const k=op.key,r=this.runs[k]||this.engine
      const transfer=k==='llamacpp'?this.rpc?.traffic():null
      const detail=k==='strata'?r.loadControl?.phase:null
      return {...transfer,rows:transfer?.rows||[],managed:true,key:k,modelId:op.modelId,
        phase:detail?'Strata · '+detail:this.stage,
        seconds:Math.floor((performance.now()-op.started)/1000),
        pressure:r.loadSample?.pressure,
        ...(k==='llamacpp'&&r.rpcTopology&&transfer?.rows?.length&&r.loadControl?.id?
          {cancelId:r.loadControl.id,cancelling:!!r.loadControl.cancelled}:{})}
    }
    const job=this.runs?.strata?.loadControl
    if(job&&this.active==='strata')return {strata:true,phase:job.phase,seconds:Math.floor((Date.now()-job.start)/1000),pressure:job.pressure,cancelId:job.id,rows:[]}
    if(this.active!=='llamacpp'||!this.stage)return
    const t=this.rpc?.traffic()
    if(t&&this.runs.llamacpp.rpcTopology)return {...t,key:'llamacpp',cancelId:this.runs.llamacpp.loadControl?.id,
      cancelling:!!this.runs.llamacpp.loadControl?.cancelled}
    return t
  }
  async command(x) {
    try{return await this.commandCore(x)}
    catch(e){if(e.exoChallenge)return {exoChallenge:e.exoChallenge};throw e}
  }
  async selectModel(k,id){
    if(k!=='exo'||!id)return this.activate(k,id)
    const r=this.runs.exo
    r.explicitModel=id
    try{return await this.activate(k,id)}finally{delete r.explicitModel}
  }
  async joinLocal(x,r){
    check(x.key==='exo'&&r&&!r.alive&&!x.id,'EXO state changed. Reopen the engine menu.')
    const token=digest(x.sessionId)
    check(!this.agentBusy?.()&&!this.closing&&this.active===x.expectedActive&&
      (this.cfg.sessions[token]||null)===x.expectedOwner,'Session changed. Reopen the selector.')
    const cfg=clusterDriver.settings(r.cfg)
    check(cfg.role===x.role&&cfg.namespace===x.namespace&&cfg.online===x.online&&
      (x.startup===undefined||x.startup===r.cfg.startup&&x.preferred===r.cfg.preferred),
      'EXO settings changed. Refresh the engine menu before joining.')
    return this.startCluster(r,token)
  }
  async startCluster(r,token){
    const cfg=r.cfg,previous=cfg.selected
    this.exoJoining=true
    try{await this.activate('exo','')}finally{this.exoJoining=false}
    const provider=()=>this.route('exo')?.provider||r.d.provider
    // Do not fall back to the former engine if the new selection needs attention.
    if(token)this.bindChoice(token,'exo','',provider())
    if(cfg.role==='worker'){this.message='Compute only. Chat runs on the coordinator.';return}
    if(!token&&cfg.startup==='ask'){
      this.message=r.models.length?'Choose an EXO model in chat.':'Check the EXO dashboard for downloads.'
      return
    }
    // resident() just read this node after catalog synchronization. Activation rechecks before writing.
    const state=r.cluster||await clusterDriver.status(r)
    const target=clusterDriver.startupTarget(state,r.models,previous,cfg)
    if(!target&&state.stable&&state.primary&&!state.active&&r.models.length){
      const saved=clusterDriver.savedState(state)
      if(!saved||state.deployments?.[0]?.hold==='Restored'){
        this.message=cfg.startup==='preferred'?
          (r.models.some(m=>m.id===cfg.preferred)?'Another deployment exists. Select the preferred model in chat to switch.':'Preferred model unavailable. Choose a model in chat.'):
          'Choose an EXO model in chat.'
        return
      }
    }
    if(!target||!safeId(target)){
      this.message=clusterDriver.savedState(state)?.reason||
        (state.active?'EXO is busy. Wait before selecting a model.':
        !state.primary||!state.stable?'Waiting for an elected coordinator.':
        r.models.length?'Select an EXO model.':'No downloaded chat models. Check the EXO dashboard.')
      return
    }
    if(token&&this.bridge?.()&&!this.route('exo')?.models?.some(m=>m.id===target)){
      this.message='Connect the model from Service → Harness connection.'
      return
    }
    r.autoJoinTarget=target
    try{await this.activate('exo',target)}finally{delete r.autoJoinTarget}
    check((this.waiting('exo')||r.id)===target,'EXO load was not confirmed. Select a model.')
    if(token)this.bindChoice(token,'exo',target,provider())
    return target
  }
  async commandCore(x) {
    const sid = x.sessionId
    if (['quick', 'joinLocal', 'switchLocal', 'syncLocal', 'beginLocal'].includes(x.action))
      check(sid !== undefined, 'Invalid session.')
    if (sid !== undefined) {
      check(typeof sid === 'string' && sid.length > 0 && sid.length <= 512, 'Invalid session.')
      check(
        ['view', 'start', 'quick', 'joinLocal', 'switchLocal', 'syncLocal', 'beginLocal'].includes(x.action),
        'Action not available from chat.',
      )
      const pinned = this.cfg.sessions[digest(sid)]
      if (x.action === 'start' || x.action === 'quick') {
        check(!pinned || pinned === x.key, 'To change the engine open a new chat.')
      }
      const result = await this.execute(x)
      return { ...result, paused: this.paused(sid), choice: this.choice(sid), pinned: this.cfg.sessions[digest(sid)] || null }
    }
    return this.execute(x)
  }
  async execute(x) {
    const k = x.key,
      r = Object.hasOwn(this.runs, k) ? this.runs[k] : null,
      id = x.id || ''
    check(!id || safeId(id), 'Invalid model ID.')
    if (k === 'unsloth' && ['keyShow', 'keyCheck', 'keyManual', 'keyAuto', 'keyRotate'].includes(x.action)) {
      check(x.sessionId === undefined, 'Open the plugin panel.')
      return this.exclusive(() => manageKey(r, x))
    }
    if(['libraryScan','libraryPrepare','libraryAlias','libraryCompare','libraryPaths','libraryOpen','libraryProbe'].includes(x.action)){
      check(x.sessionId===undefined,'Open Overview first.')
      await this.exclusive(()=>libraryAction(this,x))
      return this.view(false)
    }
    if (x.action === 'modelsFolder') {
      if(this.cfg.sharedLayout)return {path:dirs(this.cfg).models}
      check(['colibri', 'llamacpp', 'omlx','exo','splash'].includes(k), 'Library not available.')
      const selected =
        x.exe ||
        (k === col
          ? dirname(this.engine.c)
          : join(this.cfg.library || defaultLibrary(), k === 'llamacpp' ? 'llama.cpp' : k))
      check(allowed(selected), 'Choose a local folder.')
      const link = this.cfg.installs[k]?.find((i) => i.exe === selected && i.source)
      let dir = link?.source || selected
      if (!folder(dir) && available(dir)) dir = dirname(dir)
      check(folder(dir), 'Choose the engine folder.')
      if (k === col && basename(dir) === 'c' && existsSync(join(dir, 'coli'))) dir = dirname(dir)
      if (k === 'llamacpp' && basename(dir) === 'bin' && basename(dirname(dir)) === 'build')
        dir = resolve(dir, '../..')
      if (
        ['omlx','exo'].includes(k) &&
        basename(dir) === 'bin' &&
        ['venv', '.venv', 'env'].includes(basename(dirname(dir)))
      )
        dir = resolve(dir, '../..')
      if (basename(dirname(dir)) === 'Builds' && existsSync(join(dir, 'lim-build.json')))
        dir = resolve(dir, '../..')
      dir=managedHome(dir)||dir
      const target = join(dir, 'LLMs')
      check(
        dir !== '/' &&
          (folder(selected) ||
            link || managedHome(selected)===dir ||
            [join(dir, 'c/coli'), join(dir, 'CMakeLists.txt'), join(dir, 'omlx/cli.py'),join(dir,'src/exo/main.py')].some(existsSync)),
        'Choose the project folder first.',
      )
      if (!existsSync(target)) {
        if (x.create !== target) return { missing: target }
        mkdirSync(target, { mode: 0o700 })
      }
      check(folder(target), 'LLMs is not a folder.')
      return { path: target }
    }
    if (x.action === 'pick') {
      const file = x.kind === 'file'
      try {
        const { stdout } = await promisify(execFile)(
          '/usr/bin/osascript',
          [
            '-e',
            file
              ? 'POSIX path of (choose file with prompt "Choose a local executable")'
              : 'POSIX path of (choose folder with prompt "Choose a local folder")',
          ],
          { timeout: 90000 },
        )
        return { path: stdout.trim().replace(/\/$/, '') }
      } catch {
        return {}
      }
    }
    if(k==='splash'&&['prefixInfo','prefixClear'].includes(x.action)){
      check(!x.sessionId&&id&&r.models.some(m=>m.id===id),'Choose a Splash model in the dashboard.')
      if(x.action==='prefixClear'){
        check(x.confirm===true&&!this.remote[k]&&this.active!==k,'Stop Splash before clearing cached conversation state.')
        await this.exclusive(async()=>{
          check(!await r.taken(),'Stop the service on the Splash port first.')
          await clearCache(r,id)
        })
      }
      r.cacheInfo={id,...await inspectCache(r,id,r.cfg.profiles[id]||{}),at:Date.now()}
      return this.view()
    }
    if (x.action === 'view') {
      if(x.libraryCheck===true)await this.checkLibrary().catch(()=>{this.message='Catalog check incomplete. Open Model Library and refresh.'})
      if(x.openDashboard&&!x.light&&this.active==='splash'&&!this.busy&&!this.inflight)
        await this.runs.splash.driver.refresh(this.runs.splash).catch(()=>{})
      if(x.inspect&&!x.light&&!x.sessionId&&!this.inflight)this.cleanBuildLinks()
      if (x.progressOnly && !x.sessionId)
        return this.progressSnapshot()
      if (x.resident && x.sessionId && !this.busy && !this.inflight) {
        const r = this.runs[this.active]
        if(this.active==='exo')await this.syncCluster(r)
        else if (r?.ready && r.driver.resident) {
          await this.refreshResident(r)
        }
      }
      if (x.menu && x.light && !this.busy && !this.inflight) {
        await Promise.all([this.upgradeStrata(),...[col, ...Object.keys(drivers)].map((key) => this.externalState(key,true))])
      } else if (x.inspect && !this.busy && !this.inflight) await this.inspect()
      return this.view(x.light, x.sessionId)
    }
    if(x.action==='splashMetrics'){
      check(k==='splash'&&this.active===k&&r.ready&&!this.busy&&!this.inflight,'Load a Splash model and wait for an idle service.')
      await r.driver.refresh(r)
      return this.view()
    }
    if(x.action==='splashDraft'){
      check(k==='splash'&&x.confirm===true&&typeof x.repo==='string'&&r.models.some(m=>m.splash?.repo===x.repo&&!m.splash.ready),'Refresh Splash and confirm the draft download.')
      check(!this.active&&!this.live(k)&&!this.busy&&!this.closing&&!this.corrupt&&!this.inflight&&!this.agentBusy?.(),'Stop the active engine before downloading.')
      const controller=new AbortController()
      this.buildTask=this.exclusive(async()=>{
        this.cancel=controller
        this.stage='Downloading DFlash2 · '+x.repo
        try{
          await r.driver.prepare(r,x.repo,controller.signal)
          this.remember(k)
          this.libraryRows=undefined
          this.message='DFlash2 ready · '+x.repo
        }finally{this.cancel=null}
      }).catch(e=>{this.message=e.message.slice(0,240)}).finally(()=>{this.buildTask=null})
      return this.view()
    }
    if(['requirements','upstream','download'].includes(x.action)){
      startInstall(this,k,x)
      return this.view()
    }
    if (x.action === 'buildVersion') {
      this.cleanBuildLinks()
      const cfg = this.versionConfig(k, x.config)
      check(x.confirm === true && cfg.exe && cfg.label, 'Confirm the preparation from the source.')
      check(!this.cfg.installs[k]?.some((v) => v.label === cfg.label), 'Name already used. Choose another one.')
      check(!this.live(k) && !this.remote[k] && !this.closing, 'Turn off the engine before compiling.')
      check(
        !this.busy && !this.inflight && !this.blocked() && !this.agentBusy?.(),
        'Wait for the end of the turn.',
      )
      check(
        allowed(x.config.output || '') && (!x.config.output || folder(x.config.output)),
        'Select an existing destination folder.',
      )
      const controller = new AbortController()
      this.buildTask = this.exclusive(async () => {
        this.cancel = controller
        try {
          const version = await buildSource(
            k,
            { ...cfg, privateRust:k==='exo'&&x.privateRust===true, python: x.config.python || '', basic: x.basic === true, selective:k==='colibri'&&x.selective===true },
            x.config.output || '',
            (s) => {
              this.stage = s
            },
            controller.signal,
          )
          controller.signal.throwIfAborted()
          this.stage = 'Verification of the new version'
          await this.saveVersion(k, version, version)
          if(k==='colibri'&&x.apply===true){
            controller.signal.throwIfAborted()
            await this.useVersion(k,version)
          }else this.message = cfg.label + ' · ' + version.detail + ' · Ready. Select Use this version.'
        } finally {
          this.cancel = null
        }
      })
        .catch((e) => {
          this.message = String(e.message).slice(0, 320)
        })
        .finally(() => {
          this.buildTask = null
        })
      return this.view()
    }
    if (x.action==='cancelRpcLoad'){
      const load=r?.loadControl
      check(['llamacpp','strata'].includes(k)&&!x.sessionId&&load&&x.ticket===load.id,'This load has already ended.')
      load.cancelled=true
      if(k==='strata')this.cancel?.abort()
      return {accepted:true}
    }
    if (x.action === 'cancel') {
      this.cancel?.abort()
      return this.view()
    }
    check(k === col || r, 'Engine not available.')
    let cardReport,keptActive
    await this.exclusive(async () => {
      if(this.runs.exo)this.runs.exo.consent=x.exoConsent
      if(k==='llamacpp'&&this.rpc){
        const rpc=this.rpc,c=this.cfg.rpc||defaults()
        const worker=c.enabled&&c.role==='worker'
        if(x.action==='rpcSave'){
          check(this.active!==k&&!rpc.server&&!rpc.pending,'Stop llama.cpp and finish pairing first.')
          const next=rpcValidate(x.settings)
          if(next.enabled)check(protocol(r.detect().exe)&&available(binary(r.exe)),'Rebuild llama.cpp with RPC in Installation.')
          this.cfg.rpc=next;r.rpcConfig=next;rpc.cancel();rpc.found=[];this.save();return
        }
        if(x.action==='clearWorkerCache'){
          check(!x.sessionId&&worker&&!rpc.server&&x.confirm===true,'Stop sharing and confirm first.')
          rpc.clearCache();return
        }
        if(x.action==='rpcForget'){rpc.forget(x.peer);return}
        if(c.enabled){
          if(x.action==='rpcCancel'){rpc.cancel();return}
          if(worker){
            if(x.action==='rpcOpen'){rpc.open();return}
            if(x.action==='rpcApprove'){rpc.resolve(x.code,x.allow===true);return}
            if(x.action==='start'){
              check(!x.sessionId&&!rpc.server,'Start sharing explicitly in the panel.')
              const exe=r.detect().exe
              check(protocol(exe)&&available(binary(exe)),'Rebuild llama.cpp with RPC.')
              await this.checkExternal(k);await this.release()
              await rpc.start(binary(exe),c.device,undefined,undefined,c.cache===true)
              this.active=k;this.activationError=null;return
            }
            if(x.action==='stop'&&rpc.server){
              check(!rpc.lease||x.confirmOwner===rpc.lease.token.slice(-12),'Worker in use. Confirm Stop in Cluster.')
              await rpc.stop(true);return this.release()
            }
          }else if(!rpc.links){
            if(x.action==='rpcDiscover'){await rpc.discover();await rpc.relocate(protocol(r.detect().exe));return}
            if(x.action==='rpcConfirm'){rpc.confirmPair(x.code);await rpc.refresh(protocol(r.detect().exe));return}
            if(x.action==='rpcPair'){await rpc.pair(x.host);return}
            if(x.action==='rpcRefresh'){await rpc.refresh(protocol(r.detect().exe));return}
          }
        }
      }
      if(x.action==='restoreEngine'){
        const point=this.restorePoint
        check(!this.active&&!this.agentBusy?.()&&!this.closing&&point&&point.key===k&&k!=='exo'&&
          point.ticket===x.ticket&&point.until>Date.now(),'Recovery expired. Select an engine again.')
        this.restorePoint=null
        await this.activate(k,point.id,false)
        this.message='Previous service restored. Select the model in chat before sending. No message was replayed.'
        return
      }
      if(x.action==='exportHealth'){
        const name='lim-health-'+Date.now()+'.json'
        writeFileSync(join(homedir(),'Downloads',name),JSON.stringify(report(this),null,2),{flag:'wx',mode:0o600})
        this.message='Saved to Downloads · '+name
        return
      }
      if(x.action==='inspectMac'){
        this.macCheck=await inspectMac(this)
        return
      }
      if(k==='exo'&&x.action==='cluster'){
        check(!r.alive&&!this.remote.exo,'Turn off EXO before modifying the node.')
        const cfg=clusterDriver.settings(x)
        const reset=cfg.namespace!==r.cfg.namespace
        const startup=reset?'ask':(x.startup??r.cfg.startup)
        const preferred=reset?'':(x.preferred??r.cfg.preferred)
        check(['ask','resume','preferred'].includes(startup),'Choose a startup policy.')
        check(typeof preferred==='string'&&(!preferred||safeId(preferred)),'Invalid preferred model.')
        if(startup==='preferred'&&cfg.role!=='worker')
          check(preferred&&r.models.some(m=>m.id===preferred),'Choose an available EXO model.')
        Object.assign(r.cfg,cfg,{startup,preferred})
        if(reset){Object.assign(r.cfg,{selected:'',catalog:[],checked:false});r.models=[];this.libraryRows=undefined}
        this.save()
        return
      }
      if(x.action==='joinLocal')return this.joinLocal(x,r)
      if(k==='exo'&&x.action==='join'){
        check(!r.alive,'Node already active.')
        // The plugin page has no originating chat. Never broadcast a model
        // change to other conversations or overwrite a different engine.
        const sid=x.dashboardChat
        const token=typeof sid==='string'&&sid.length>0&&sid.length<=512?digest(sid):null
        const previous=token&&this.cfg.choices[token]
        const follow=previous?.key==='exo'&&!previous.paused&&this.cfg.sessions[token]==='exo'&&
          r.cfg.role!=='worker'&&r.cfg.startup!=='ask'&&!this.agentBusy?.()
        const target=await this.startCluster(r)
        if(follow&&target&&this.active==='exo'&&this.cfg.choices[token]===previous&&
           this.cfg.sessions[token]==='exo'&&!this.agentBusy?.()&&
           (!this.bridge?.()||this.route('exo')?.models?.some(m=>m.id===target))){
          this.bindChoice(token,'exo',target,this.route('exo')?.provider||r.d.provider)
        }
        return
      }
      if(k==='exo'&&x.action==='exoManifest'){
        check(r.alive,'Start this EXO node.')
        const data=clusterDriver.manifest((await clusterDriver.status(r)).compatibility)
        check(data,'EXO version not detected.')
        const name='lim-exo-build-'+Date.now()+'.json'
        writeFileSync(join(homedir(),'Downloads',name),JSON.stringify(data,null,2),{flag:'wx',mode:0o600})
        this.message='Saved in Download · '+name
        return
      }
      if(['omlx','llamacpp'].includes(k)&&['cacheUsage','cachePurge'].includes(x.action)){
        check(id&&r.models.some(m=>m.id===id),'Model not available.')
        const clear=x.action==='cachePurge'
        check(!clear||(x.confirm===true&&!r.alive&&!this.remote[k]&&!this.agentBusy?.()&&!await r.taken()),'Turn off the engine and confirm the removal.')
        const {inspectCache}=k==='omlx'?await import('./drivers/omlx-cache.js'):await import('./drivers/llama-cache.js')
        const info=await inspectCache(r.cfg.cacheHome||r.cfg.root,id,clear?'purge':'info')
        this.message=r.d.name+' · '+(clear?'Cache removed · '+info.removed:'Persistent cache · '+(info.bytes/1048576).toLocaleString('en-US',{maximumFractionDigits:1})+' MiB · Profiles '+info.count)
        return
      }
      if(x.action==='workspace'){await makeRoot(this,x);bindLibrary(this);this.libraryRows=undefined;return}
      if(x.action==='prune')return prune(this,k,x)
      if(x.action==='connection'){
        check(typeof x.link==='boolean'&&typeof x.sync==='boolean','Invalid preferences.')
        ;(this.cfg.linkPrefs??={})[k]={link:x.link,sync:x.sync}
        this.save()
        return
      }
      if(x.action==='policy'){
        check(id&&this.list(k).some(m=>m.id===id)&&!this.agentBusy?.(),'Select a model available in still chat.')
        check(['inherit','local','auto','native'].includes(x.strategy),'Invalid strategy.')
        const tools=x.profile==='inherit'?undefined:profileFlags(x.profile,x.tools)
        const policies=(this.cfg.policies??={})
        const token=policyId(k,id)
        if(!tools&&x.strategy==='inherit')delete policies[token]
        else policies[token]={tools,strategy:x.strategy==='inherit'?undefined:x.strategy}
        this.save()
        this.message='Communication profile saved for '+id
        return
      }
      if (['switchLocal', 'syncLocal', 'beginLocal'].includes(x.action)) {
        const token = digest(x.sessionId)
        const owner = this.cfg.sessions[token] || null
        check(!this.agentBusy?.() && !this.closing, 'Wait for the end of the turn.')
        check(
          this.active === x.expectedActive && owner === x.expectedOwner,
          'Session changed. Reopen the selector.',
        )
        // Only a rejected catalog check can leave an existing confirmed chat intact.
        // Keep the interlock for exceptions after shutdown or during provisioning.
        const old=this.active
        const confirmed=()=>old&&old!==k&&this.active===old&&this.live(old)&&!this.waiting(old)&&
          (old===col?this.engine.id:this.runs[old]?.id)
        const prior=this.cfg.choices[token]
        if (x.action !== 'syncLocal'&&old!=='exo'&&k!=='exo'){
          this.pauseChoice(token,k)
          if(confirmed()&&prior&&!prior.paused&&prior.key===old&&prior.model===confirmed()){
            this.preflightChoices??=new WeakMap()
            this.preflightChoices.set(this.cfg.choices[token],prior)
          }
        }
        if (x.action === 'beginLocal') return
        if (x.action === 'syncLocal') {
          check(!x.id || this.list(k).some((m) => m.id === x.id), 'Catalog changed.')
          check(!x.implicit||preferences(this,k).link&&(!this.route(k)||preferences(this,k).sync),'Use Link to Harness or Sync Models.')
          await this.sync(k)
          return
        }
        check(!id || this.list(k).some((m) => m.id === id), 'Model not available. Update the catalog.')
        const route = this.route(k)
        if (id && route) await provision(this.bridge(), (r?.d || base).provider)
        try{await this.selectModel(k,id)}catch(err){
          const paused=this.cfg.choices[token]
          const saved=this.preflightChoices?.get(paused)
          if(!err.beforeRelease||!confirmed())throw err
          if(saved&&saved.model===confirmed()&&owner===old)
            this.bindChoice(token,old,saved.model,this.route(old)?.provider||this.runs[old]?.d.provider||base.provider)
          else if(!owner&&paused?.paused&&!prior) {
            delete this.cfg.choices[token]
            this.save()
          }else if(old!=='exo'||paused?.paused)throw err
          this.activationError=null
          this.message=err.message+' Previous model still active.'
          keptActive=true
          return
        }
        const target = this.waiting(k) || (r ? r.id : this.engine.id) || ''
        if (id) check(target === id, 'Loading not confirmed. Check the service.')
        this.bindChoice(token, k, target, route?.provider || r?.d.provider || base.provider)
        return
      }
      if (x.action === 'forgetInstall') {
        check([col, 'llamacpp', 'omlx','exo','splash'].includes(k), 'Connection not available.')
        const list = this.cfg.installs[k] || []
        const target = list.find((i) => i.label === x.label)
        check(target && (target.exe || '') === (x.exe || ''), 'Connection changed. Reopen Installation.')
        this.cfg.installs[k] = list.filter((i) => i !== target)
        try {
          this.save()
        } catch (e) {
          this.cfg.installs[k] = list
          throw e
        }
        this.message = 'Connection removed. Path in use and unchanged file.'
        return
      }
      if (x.action === 'externalCheck') return this.externalState(k, true)
      if (['externalStop', 'externalStart'].includes(x.action)) {
        check(!this.live(k) && this.active !== k && !this.agentBusy?.(), 'Engine managed or turn in progress.')
        const start = x.action === 'externalStart'
        if (start) {
          const issue = this.installed(k).issue
          check(!issue, issue)
          const models = this.list(k)
          check(!id || models.some((v) => v.id === id), 'Please update your catalog before continuing.')
          check(!(k === col || r.d.needsRoot) || models.length, 'Please choose a model before continuing.')
          await this.checkExternal(k)
        }
        try {
          this.stage = 'Shutting down the external session'
          await stopExternal(this, k, this.sessions[k], x)
        } finally {
          await this.externalState(k, true)
        }
        this.activationError = null
        if (start) return this.activate(k, id)
        this.message = 'External session closed.'
        return
      }
      if (['cardSearch', 'cardApply', 'cardUnload'].includes(x.action))
        throw Error('This action is no longer available. Reopen the panel and check compatibility.')
      if (x.action === 'cardCheck') {
        check(
          k === 'lmstudio' && this.active === k && r.alive && r.ready,
          'Start LM Studio from the panel first.',
        )
        check(!this.agentBusy?.(), 'Wait for the end of the turn.')
        check(id && r.models.some((m) => m.id === id), 'Update the catalog and choose the model.')
        cardReport = await compatibility(r, x)
        return
      }
      if (x.action === 'quick') {
        check(!this.agentBusy?.(), 'Wait for the end of the turn.')
        const tools = profileFlags(x.profile, x.tools)
        const activeId=this.waiting(k)||(r?r.id:this.engine.id)
        const effective=this.policy(k,activeId,x.sessionId)
        if(x.scope){
          check(['turn','session','model','clear','engine'].includes(x.scope)&&x.id===activeId&&activeId&&this.active===k,'Model changed. Reopen the menu.')
          check(Object.entries(normalize(effective.tools)).every(([key,v])=>x.expected?.[key]===v),'Profile changed. Reopen the selector.')
          const token=digest(x.sessionId)
          if(x.scope==='turn'||x.scope==='session'){
            this.temporary.set(token,{key:k,id:activeId,tools,scope:x.scope})
            return
          }
          if(x.scope==='engine')check(effective.scope==='engine','Restore the inherited profile first.')
          this.temporary.delete(token)
          if(x.scope==='clear')return
          if(x.scope==='model'){
            const pid=policyId(k,activeId)
            const policies=(this.cfg.policies??={})
            policies[pid]={...policies[pid],tools}
            this.save()
            return
          }
        }
        const cfg = r ? r.cfg : this.engine.cfg
        check(
          Object.entries(normalize(cfg.tools ?? none())).every(([key, v]) => x.expected?.[key] === v),
          'Profile changed. Reopen the selector.',
        )
        if (r) {
          const old = cfg.tools
          cfg.tools = tools
          try {
            this.save()
          } catch (err) {
            cfg.tools = old
            throw err
          }
        } else this.engine.save({ ...cfg, tools })
        return
      }
      if(x.action==='protection'){
        check(modes.includes(x.value),'Unknown memory protection mode.')
        this.cfg.protection=x.value
        this.save()
        this.message='Memory protection saved for the next load.'
        return
      }
      if (x.action === 'deferred') {
        check(typeof x.value === 'boolean', 'Invalid loading preference.')
        this.cfg.deferred = x.value
        this.save()
        this.message = this.active
          ? 'Saved. Valid from the next activation or selection.'
          : 'Preference saved.'
        return
      }
      if (x.action === 'automatic') {
        this.cfg.automatic = x.value === true
        this.save()
        return
      }
      if (x.action === 'stop') {
        check(k === this.active, 'Engine changed.')
        this.activationError = null
        this.restorePoint=null
        return this.release()
      }
      if (x.action === 'start') return this.selectModel(k, id)
      if (x.action === 'restart') {
        check(this.active === k, 'Turn on the engine first.')
        if (r) await r.preflight(id)
        else {
          const m = this.engine.models.find((x) => x.id === id)
          if (m) await metalEnv(this.engine, m, this.engine.cfg.profiles[m.path])
        }
        check(k!=='exo','Exit the cluster and reactivate the node.')
        await this.release()
        return this.activate(k, id)
      }
      if (x.action === 'verify') {
        const status = this.installed(k)
        check(!status.issue, status.issue)
        delete this.diagnostics[k]
        if(r&&k!=='lmstudio')await r.driver.check(r,fields(r.d,r.cfg.profiles?.[r.id||r.cfg.selected]))
        const info = r
          ? await r.cli(['--version'], 12000).catch(()=>k==='lmstudio'?r.cli(['--help'],12000):'Verified composition')
          : (await promisify(execFile)(this.engine.python, ['-IB', '--version'], { timeout: 5000 })).stdout
        if (!r || r.d.needsRoot || r.d.offlineCatalog) await this.scan(k)
        const label =
          info
            .split('\n')
            .filter(Boolean)
            .map((s) => s.trim())
            .find((s) => /version|[0-9]+\.[0-9]+|commit/i.test(s)) || 'Executable reachable'
        this.diagnostics[k] =
          (!r?'Colibrì · bed catalog · '+label:'Command verified · '+label.replace(/^Warning: client version is /i, 'Ollama ')).slice(0,100) +
          (k === 'lmstudio' ? ' · lms CLI found' : '')
        return
      }
      if (x.action === 'library') {
        check(allowed(x.root) && (!x.root || folder(x.root)), 'Select an existing folder.')
        const previous = this.cfg.library
        this.cfg.library = x.root
        try {
          this.save()
        } catch (err) {
          this.cfg.library = previous
          throw err
        }
        this.message = 'Updated search. Version paths unchanged.'
        return
      }
      if (x.action === 'saveVersion') return this.saveVersion(k, x.config)
      if (x.action === 'install') {
        delete this.diagnostics[k]
        if (k === this.active) {
          check(!this.live(k), 'Turn off the engine first.')
          await this.release()
        }
        return [col, 'llamacpp', 'omlx','exo','splash'].includes(k)
          ? this.useVersion(k, x.config)
          : this.configure(k, x.config)
      }
      if (x.action === 'scan') return this.scan(k)
      if (x.action === 'sync') {
        await this.sync(k)
        if(this.linkErrors)delete this.linkErrors[k]
        this.message = 'Catalog synchronized with Harness.'
        return
      }
      if(x.action==='calibrateExperts'){
        check(k==='llamacpp','Select llama.cpp.')
        await calibrate(this,r,id,undefined,undefined,undefined,x.depth==='complete'?'complete':'quick')
        this.message='Calibration complete. Review the results in Models.'
        return
      }
      if(x.action==='compareMtpStrata'){
        check(k==='strata'&&id&&r.ready&&r.id===id&&!r.dirty&&this.active===k&&!this.inflight&&!this.agentBusy?.(),'Load the saved Strata model before comparing.')
        check(this.list(k).find(m=>m.id===id)?.strata?.mtp,'No draft layer detected.')
        this.cancel=new AbortController()
        r.cancelSignal=this.cancel.signal
        const results=[]
        delete this.benchmarks[k]
        try{
          for(const mtp of [false,true]){
            await this.release()
            this.cancel.signal.throwIfAborted()
            r.strataOverride={mtp}
            const rows=await this.test(k,id,AbortSignal.any([this.cancel.signal,AbortSignal.timeout(600000)]))
            check(!mtp||r.strataState?.mtp==='Active','MTP was not confirmed. No comparison reported.')
            results.push(...rows.map(row=>({...row,name:'MTP '+(mtp?'on':'off')+' · '+row.name})))
          }
          this.benchmarks[k]=results
        }finally{
          delete r.strataOverride
          delete r.cancelSignal
          this.cancel=null
          if(!this.closing){await this.release();await this.activate(k,id,false)}
        }
        return
      }
      if (x.action === 'compare') {
        this.benchmarks = {}
        const results = {}
        const picks = x.picks
        check(this.active!=='exo'&&!picks?.some?.(p=>p.key==='exo'),'Leave EXO before the local confrontation.')
        check(!Object.values(this.remote).some(Boolean), 'Manage external sessions before comparison.')
        check(
          Array.isArray(picks) && picks.length > 0 && picks.length <= Object.keys(this.runs).length + 1,
          'Select the models.',
        )
        for (const t of picks) {
          check(
            (t.key === col || Object.hasOwn(drivers, t.key)) &&
              safeId(t.id) &&
              this.list(t.key).some((m) => m.id === t.id),
            'Check the test model catalog.',
          )
          check(!this.installed(t.key).issue, 'Check the installations to be compared first.')
        }
        this.cancel = new AbortController()
        const before = this.active,
          old = this.waiting(before) || this.runs[before]?.id || (before === col ? this.engine.id : '')
        try {
          await this.release()
          for (const t of picks) {
            check((t.key === col || Object.hasOwn(drivers, t.key)) && safeId(t.id), 'Invalid choice.')
            this.cancel.signal.throwIfAborted()
            await this.release()
            this.cancel.signal.throwIfAborted()
            results[t.key] = await this.test(
              t.key,
              t.id,
              AbortSignal.any([this.cancel.signal, AbortSignal.timeout(600000)]),
              x.full === true,
            )
            this.cancel.signal.throwIfAborted()
          }
        } finally {
          this.cancel = null
          if (!this.closing) {
            if (before) await this.activate(before, old)
            else await this.release()
          }
        }
        this.benchmarks = results
        return
      }
      check(r, 'Use the Colibrì panel.')
      const c = r.cfg
      if (x.action === 'export') return this.export(k, id)
      if (x.action === 'import') {
        const doc = x.doc
        check(
          doc?.format === 'lim/4' &&
            doc.key === k &&
            doc.kind === (id ? 'model' : 'engine') &&
            (!id || doc.id === id),
          'Incompatible configuration.',
        )
        if (!id) {
          check(k !== this.active, 'Turn off the engine first.')
          const node=k==='exo'&&doc.cluster?clusterDriver.settings(doc.cluster):null
          this.configure(k, { ...c, root: doc.root, port: doc.port })
          if(node)Object.assign(c,node)
          c.tools = normalize({ ...none(), ...doc.tools })
          this.save()
          return
        }
        x.action = 'profile'
        x.profile = doc.profile
      }
      if (x.action === 'profile') {
        check(safeId(id) && this.list(k).some((m) => m.id === id), 'Select a model.')
        const profile = fields(r.d, x.profile)
        if(k==='strata'&&profile.singleChat){
          const m=r.models.find(m=>m.id===id)
          const file=m.file||(await r.driver.catalog(r)).find(item=>item.id===id)?.file
          check(file,'Update the Strata catalog before enabling Single-chat cache.')
          const row={...m,file}
          await r.driver.verifySingle(r,row,await r.driver.validateModel(row,profile),profile)
        }
        if(k==='strata')r.driver.checkResources(r.models.find(m=>m.id===id)?.strata?.resources,profile)
        if(k==='strata'&&profile.mtp)check(r.models.find(m=>m.id===id)?.strata?.mtp,'No draft layer detected. Disable MTP or refresh the catalog.')
        check(
          !(r.models.find((m) => m.id === id)?.cap < profile.ctx),
          'The context exceeds the maximum of the model.',
        )
        if(k==='splash')delete r.cacheInfo
        if(k==='llamacpp'){
          const m=r.models.find(item=>item.id===id)
          if(profile.moeMode==='custom'){
            check(m?.moe?.experts>1,'Refresh the GGUF catalog and select a confirmed expert model.')
            check(profile.moeMiB==null||profile.moeMiB<totalmem()/2**20,'Leave room for the rest of the model and macOS.')
            if(profile.moePlacement==='partial')check(profile.moeLayers<=(m.moe.layers||4096),'Too many CPU expert layers.')
          }
          delete r.calibration
        }
        c.profiles[id] = profile
        this.message = 'Profile saved.'
        if (r.id === id) r.dirty = true
      } else if (x.action === 'tools') {
        check(!this.agentBusy?.(), 'Wait for the end of the turn.')
        if (x.expected)
          check(
            Object.entries(normalize(c.tools ?? none())).every(([key, v]) => x.expected[key] === v),
            'Profile changed. Undo the changes and try again.',
          )
        c.tools = normalize({ ...none(), ...x.tools })
        this.message = 'Saved tools.'
      } else throw Error('Unknown action.')
      this.save()
    })
    const result = await this.view(x.light, x.sessionId)
    if(keptActive)return {...result,keptActive:true}
    return cardReport ? { ...result, cardReport } : result
  }
  async close() {
    this.closing = true
    await this.rpc?.stop(true);this.rpc?.close()
    this.cancel?.abort()
    await this.buildTask
    await this.libraryWrite
    for (const r of Object.values(this.runs)) {
      r.closing = true
      await closeServer(r.gateway)
      if (r.alive) await r.stop()
    }
  }
}

export function medianReport(group) {
  check(group.length === 3, 'Incomplete tests.')
  function median(get) {
    const values = group.map(get)
    if (values.every(Number.isFinite)) return values.sort((a, b) => a - b)[1]
  }
  return {
    first: median((x) => x.first),
    ms: median((x) => x.ms),
    rate: median((x) => x.rate),
    decodeRate: median((x) => x.decodeRate),
    nativeRate: median((x) => x.nativeRate),
    prefillMs: median((x) => x.prefillMs),
    prefillRate: median((x) => x.prefillRate),
    cached: median((x) => x.cached),
    usage: {
      prompt_tokens: median((x) => x.usage?.prompt_tokens),
      completion_tokens: median((x) => x.usage?.completion_tokens),
    },
    reasoning: group.some((x) => x.reasoning),
    reasoningTokens: median((x) => x.reasoningTokens),
    reason: group.some((x) => x.reason === 'length') ? 'length' : group[1].reason,
    trials: group.map((x) => ({ ms: x.ms, first: x.first, rate: x.rate })),
  }
}
