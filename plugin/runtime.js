import {checkAllocation} from './health.js'
import {randomUUID} from 'node:crypto'
import {watchLoad} from './drivers/rpc-metrics.js'
import { spawn, execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { homedir, tmpdir } from 'node:os'
import { accessSync, constants, statSync } from 'node:fs'
import { mkdtemp, symlink, rm, mkdir } from 'node:fs/promises'
import { join, basename, isAbsolute } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { connect } from 'node:net'
import * as ollama from './drivers/ollama.js'
import * as lmstudio from './drivers/lmstudio.js'
import * as llamacpp from './drivers/llamacpp.js'
import * as unsloth from './drivers/unsloth.js'
import * as omlx from './drivers/omlx.js'
import * as exo from './drivers/exo.js'
import * as strata from './drivers/strata.js'
import * as splash from './drivers/splash.js'
export const drivers = { ollama, lmstudio, llamacpp, omlx, unsloth, exo, strata, splash }
export const common = {
  ctx: ['Context · token', 512, 1048576],
  max: ['Response limit · token', 16, 262144],
  temperature: ['Temperature', 0, 2, 0.05],
  top_p: ['Top P', 0.01, 1, 0.01],
  thinking: ['Thinking if supported', 'toggle'],
  continuation: ['Continue long answers', 'toggle'],
}
export const defaults = { ctx: 8192, thinking: false, continuation: true }
export function fields(d, p = {}) {
  const x = { ...defaults, ...(d.fields?.mtp?{mtp:false}:{}) }
  // An absent choice is full native half precision. Never lower precision on memory pressure.
  if(d.fields?.kv?.[1]?.includes('f16'))x.kv='f16'
  for (const [k, [label, lo, hi, step]] of Object.entries({ ...common, ...d.fields })) {
    const v = p[k]
    if (v == null || v === '') continue
    if (
      lo === 'toggle'
        ? typeof v !== 'boolean'
        : Array.isArray(lo)
          ? !lo.includes(v)
          : !Number.isFinite(v) || (!step && !Number.isInteger(v)) || v < lo || v > hi
    )
      throw Error('Check ' + label)
    x[k] = v
  }
  if(d.name==='Splash'&&x.prefixMode){
    if(x.prefixMode==='custom'&&!x.diskGiB)throw Error('Choose a positive custom quota.')
    if(x.prefixMode!=='custom')delete x.diskGiB
  }
  d.validate?.(x)
  if (x.max >= x.ctx) throw Error('Reduce the response limit with respect to the context.')
  return x
}
export function available(path) {
  try {
    accessSync(path, constants.X_OK)
    return statSync(path).isFile()
  } catch {
    return false
  }
}
export function folder(path) {
  try {
    return isAbsolute(path) && statSync(path).isDirectory()
  } catch {
    return false
  }
}
export function findExe(def, path) {
  const paths = path
    ? [path]
    : [
        ...(def.extra || []),
        '/opt/homebrew/bin',
        '/usr/local/bin',
        join(homedir(), '.local/bin'),
        ...String(process.env.PATH || '').split(':'),
      ]
  for (const v of paths) {
    if (!isAbsolute(v)) continue
    for (const x of folder(v)
      ? [
          '',
          'bin',
          'build/bin',
          'build/bin/Release',
          '.venv/bin',
          'venv/bin',
          'env/bin',
          ...(def.exe==='strata'?['Contents/Resources/control/bin']:[]),
          'Contents/Resources',
          'Contents/MacOS',
        ].map((k) => join(v, k, def.exe))
      : [v])
      if (basename(x) === def.exe && available(x)) return x
  }
}
export function occupied(port) {
  return new Promise((resolve) => {
    const s = connect(port, '127.0.0.1')
    const end = (v) => {
      s.destroy()
      resolve(v)
    }
    s.once('connect', () => end(true))
      .once('error', (e) => end(e.code !== 'ECONNREFUSED'))
      .setTimeout(600, () => end(true))
  })
}
export class Runtime {
  constructor(key, cfg, driver = drivers[key]) {
    this.key = key
    this.driver = driver
    this.d = driver.definition
    this.cfg = cfg
    this.models = cfg.catalog || []
    this.port = cfg.port || this.d.port
    this.profile = defaults
  }
  detect() {
    if (!this.alive) this.exe = findExe(this.d, this.cfg.exe)
    const issue = !this.exe
      ? this.d.note
      : this.driver.ready?.(this.exe) ||
        ((this.d.needsRoot || this.cfg.root) && !folder(this.cfg.root)
          ? 'Select the model folder.'
          : null)
    return { exe: this.exe, issue, desktop: !!this.driver.desktop?.() }
  }
  taken() {
    return occupied(this.port)
  }
  get alive() {
    return !!(this.daemon || this.child)
  }
  async cli(args, timeout = 8000) {
    try {
      const { stdout } = await promisify(execFile)(this.exe, args, { timeout, maxBuffer: 1024 * 1024 })
      return stdout.trim()
    } catch (err) {
      throw Error(
        this.d.name +
          ' · ' +
          args[0] +
          ' ' +
          (err.killed ? 'The CLI timed out.' : 'Failed. Verify CLI and version.'),
      )
    }
  }
  async isolate(m) {
    this.temp = await mkdtemp(join(tmpdir(), 'lim-omlx-'))
    const dir = join(this.temp, 'models')
    await mkdir(dir)
    await symlink(m.file, join(dir, m.id), 'dir')
    return dir
  }
  async spawn(args, env = {}, executable=this.exe) {
    this.firstInference=true
    const child = spawn(executable, args, {
      env: this.key==='strata'?env:['exo','splash'].includes(this.key)?{PATH:process.env.PATH,HOME:homedir(),USER:process.env.USER,TMPDIR:tmpdir(),LANG:'en_US.UTF-8',...env}:{ ...process.env, ...env },
      detached: true,
      stdio: ['ignore', this.key==='strata'?'pipe':'ignore', 'pipe'],
    })
    this.child = child
    if(this.key==='strata')child.stdout.on('data',x=>{if(this.child===child)strata.observe(this,x.toString())})
    this.issue = null
    child.stderr.on('data', (x) => {
      if(this.child===child&&(this.key==='strata'||this.expertRun||this.observing||this.profile?.storage==='persist'))this.driver.observe?.(this,x.toString())
      if(this.key==='omlx'&&this.child===child&&this.profile.compression?.startsWith('affine')){
        const match=/\b(affine[48]): converted (\d+)\/(\d+) cache layers/.exec(x.toString())
        if(match&&match[1]===this.profile.compression&&+match[2]>0&&+match[2]<=+match[3])
          this.kvReport=match[2]+'/'+match[3]
      }
      if (/out of memory|failed to allocate/i.test(x.toString()))
        this.issue = 'Insufficient memory. Reduce the context.'
    })
    this.done = new Promise((resolve) => {
      const end = () => {
        if (this.child === child) {
          if(this.ready&&!this.stopping&&!this.closing){
            this.issue ||= 'Service exited unexpectedly. Check the last response before restarting. No request was replayed.'
            if(this.key==='strata'&&this.temp){
              const dir=this.temp
              this.temp=null
              rm(dir,{recursive:true,force:true}).catch(()=>{})
            }
            this.pendingModel=null
          }
          this.rpc?.close();delete this.rpcTopology
          this.child = null
          delete this.confirmed
          delete this.prefixState
          delete this.attentionReport
          delete this.kvReport
          delete this.precisionReport
          delete this.diskEntries
          delete this.pagedRead
          delete this.diskRead
          this.verified = false
          delete this.auth
          this.id = ''
          this.ready = false
        }
        resolve()
      }
      child.once('error', end)
      // llama.cpp prints final MoE counters while closing stderr.
      if(this.key==='llamacpp'&&this.expertRun){
        child.once('close',()=>{
          if(this.child===child){
            this.expertLast=this.expertRun
            this.expertRun=null
            this.expertTail=''
          }
          end()
        })
      }else child.once('exit', end)
    })
    await new Promise((ok, fail) => {
      child.once('spawn', ok)
      child.once('error', fail)
    })
  }
  async api(path, body, timeout = body ? 240000 : 3500) {
    const res = await fetch('http://127.0.0.1:' + this.port + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', ...this.auth },
      redirect: 'error',
      body: body ? JSON.stringify(body) : undefined,
      signal:this.loadAbort&&!this.stopping?AbortSignal.any([this.loadAbort,AbortSignal.timeout(timeout)]):AbortSignal.timeout(timeout),
    })
    if (!res.ok) {
      if (this.key === 'lmstudio' && path === '/api/v1/models/load' && ![401, 403].includes(res.status)) {
        const error = Error('The engine replied HTTP ' + res.status)
        // Keep only a category, never display arbitrary local paths or server logs.
        const reader = res.body?.getReader()
        try {
          const chunk = await reader?.read()
          if (chunk?.value) error.loadKind = lmstudio.classifyLoadError(new TextDecoder().decode(chunk.value.subarray(0, 8192)))
        } catch {} finally { await reader?.cancel().catch(() => {}) }
        throw error
      }
      await res.body?.cancel()
      if (['strata','unsloth'].includes(this.key) && [401, 403].includes(res.status)) this.verified = false
      throw Error(
        [401, 403].includes(res.status)
          ? 'Authentication required for the local server. Check your server settings.'
          : 'The engine replied HTTP ' + res.status,
      )
    }
    return res.json()
  }
  async ok(path) {
    try {
      await this.api(path, null, 1400)
      return true
    } catch (e) {
      if (e.message.startsWith('Authentication')) throw e
      return false
    }
  }
  async wait(path) {
    const end = Date.now() + 180000
    const watch=this.key==='llamacpp'&&this.rpcTopology?watchLoad(performance.now()):null
    const control=watch?{id:randomUUID(),cancelled:false}:null
    if(control)this.loadControl=control
    const checkCancel=()=>{
      this.loadAbort?.throwIfAborted()
      if(control?.cancelled)throw Object.assign(Error('Distributed load cancelled.'),{code:'LIM_CANCELLED'})
    }
    try{
    while (this.alive && (watch||Date.now()<end) && !this.closing) {
      checkCancel()
      if(watch){
        const fault=watch(performance.now(),this.rpc?.traffic()?.sent||0)
        if(fault)throw Error(this.issue||fault)
      }
      if (await this.ok(path)){checkCancel();return}
      await delay(350)
    }
    checkCancel()
    throw Error(this.issue || 'Startup failed. Check version, port and parameters.')
    }finally{if(control&&this.loadControl===control)delete this.loadControl}
  }
  async preflight(id) {
    const { issue } = this.detect()
    if (issue) throw Error(issue)
    if (id && this.models.find((x) => x.id === id)?.cap < this.cfg.profiles?.[id]?.ctx)
      throw Error('Context exceeds the declared model limit.')
    if(this.key==='exo'){
      exo.settings(this.cfg)
      if(!this.alive&&(this.port===52414||await occupied(52414)))
        throw Error('Transport port EXO 52414 occupied. Close the other EXO instances or change the API port.')
    }
    if (!this.alive) {
      if (await occupied(this.port))
        throw Error('Port ' + this.port + ' Busy. Close the external service.')
      if (!this.d.needsRoot) await this.driver.check?.(this, fields(this.d, this.cfg.profiles?.[id]))
    }
    if (this.d.offlineCatalog || this.d.needsRoot || this.key === 'unsloth' || (this.alive && this.ready && !this.pendingModel)) {
      this.models = await this.driver.catalog(this)
      this.catalogRead = true
      if(!this.models.length&&this.key!=='exo'&&(id||this.d.needsRoot||this.d.offlineCatalog||this.key==='unsloth')){
        const advice={strata:this.strataIssues?.[0]||'Download a model in Strata Desktop.',unsloth:'Download a model in Unsloth Studio.',ollama:'Download a model in Ollama.',lmstudio:'Download a model in LM Studio.'}
        throw Object.assign(Error('No chat models available. '+(advice[this.key]||'Add a compatible model to the folder and refresh the catalog.')),{code:'LIM_REMOVED',empty:true})
      }
    }
    if (id && !this.models.some((x) => x.id === id)) throw Object.assign(Error('Model not found. Updated catalog. Choose an available model.'), {code:'LIM_REMOVED'})
    if (this.key==='exo') {
      await exo.check(this)
      return id
    }
    if(this.key==='strata'){
      const pick=id||this.models.find(m=>m.id===this.cfg.selected)?.id||this.models[0]?.id
      const model=this.models.find(m=>m.id===pick),profile=this.strataProfile(pick)
      const config=await strata.validateModel(model,profile)
      if(profile.singleChat)await strata.verifySingle(this,model,config,profile)
      return pick
    }
    if (this.d.needsRoot && !id && !this.models.length)
      throw Error('No compatible model in the folder.')
    const first=this.key==='splash'?this.models.find(m=>m.splash?.ready)||this.models[0]:this.models[0]
    const pick = id || (this.d.needsRoot || (this.key === 'unsloth' && this.models.length === 1) ? first.id : '')
    if (this.d.needsRoot) await this.driver.check?.(this, fields(this.d, this.cfg.profiles?.[pick]),pick)
    return pick
  }
  async activate(id = '', checked = false, loading = () => {}, defer = false) {
    let start, load, finish, failure, ok=false
    const controller=new AbortController()
    const phase = label => {
      if(load==null && this.protection){
        const model=id||this.requested||this.cfg.selected
        const local=['splash','strata','llamacpp','omlx','ollama','unsloth'].includes(this.key)
        if(!model)return loading()
        if(local)this.loadAbort=controller.signal
        finish=this.protection.begin(this,this.key,model,this.moeTrial||this.cfg.profiles?.[model],
          this.models.find(m=>m.id===model),local?error=>{
            failure=error
            controller.abort(error)
          }:null)
      }
      load ??= performance.now()
      loading(this.key==='exo'?label:undefined)
    }
    const starting = () => { start = performance.now() }
    try{
      await this.activateCore(id, checked, phase, defer, starting)
      controller.signal.throwIfAborted()
      ok=true
    }catch(error){
      if(failure&&this.alive&&this.child)await this.stop()
      throw failure||error
    }finally{
      if(this.loadAbort===controller.signal)delete this.loadAbort
      finish?.(ok)
    }
    const end = performance.now()
    if (start != null || load != null) {
      this.phases = {
        service: start != null ? (load ?? end) - start : undefined,
        load: load != null ? end - load : undefined,
      }
    }
  }
  strataProfile(id){
    return fields(this.d,{...this.cfg.profiles?.[id],...this.strataOverride})
  }
  async activateCore(id, checked, loading, defer, starting) {
    if (!checked) id = await this.preflight(id)
    if(this.key==='exo'){
      const oldProfile=this.profile
      this.profile=fields(this.d,this.cfg.profiles?.[id])
      const cap=this.models.find(m=>m.id===id)?.cap
      if(Number.isSafeInteger(cap)&&cap>=512)this.profile.ctx=Math.min(cap,this.profile.ctx)
      const previous=this.context
      try{
        await exo.activate(this,id,loading,defer,starting)
        this.context=this.profile.ctx
        this.backend='EXO · MLX'
        return
      }catch(e){this.profile=oldProfile;this.context=previous;throw e}
    }
    // A llama-server process always opens its GGUF. Only the gateway waits.
    if (
      defer &&
      id &&
      ['splash','strata','llamacpp'].includes(this.key) &&
      !(this.alive && this.ready && this.id === id && !this.dirty)
    ) {
      if (this.alive) await this.stop()
      this.pendingModel = id
      return
    }
    const profile = this.moeTrial || (this.key==='strata'?this.strataProfile(id):fields(this.d, this.cfg.profiles?.[id]))
    const cap = this.models.find((x) => x.id === id)?.cap
    if (Number.isSafeInteger(cap) && cap >= 512) profile.ctx = Math.min(profile.ctx, cap)
    if (
      !this.dirty &&
      this.alive &&
      this.ready &&
      this.requested === id &&
      (this.key !== 'unsloth' || this.id === id) &&
      !this.pendingModel &&
      (this.key !== 'omlx' || this.confirmed === id || defer) &&
      JSON.stringify(profile) === JSON.stringify(this.profile) &&
      (!id || !this.driver.resident || (await this.driver.resident(this)) === id)
    )
      return
    if (this.key === 'unsloth' && this.driver.unload && this.alive && this.ready && id) {
      if (this.pendingModel === id && defer && !this.dirty) return
      await this.driver.unload(this)
      this.requested = id
      this.profile = profile
      this.context = profile.ctx
      this.pendingModel = defer ? id : null
      this.chatError = null
      this.dirty = false
      if (!defer) {
        loading()
        await checkAllocation(undefined,this.protection?.mode())
        await this.driver.load(this, id)
        this.id = id
      }
      return
    }
    if (
      this.alive &&
      this.ready &&
      !this.d.needsRoot &&
      !defer &&
      id &&
      (this.key === 'lmstudio' ||
        (this.key === 'ollama' && this.profile.flash === profile.flash && this.profile.kv === profile.kv))
    ) {
      this.profile = profile
      this.chatError = null
      this.requested = id
      this.id = ''
      this.context = profile.ctx
      loading()
      await checkAllocation(undefined,this.protection?.mode())
      await this.driver.load(this, id)
      this.pendingModel = null
      this.id = id
      this.dirty = false
      return
    }
    if (this.alive) await this.stop()
    if (this.closing) throw Error('Plugin shutting down.')
    this.chatError = null
    this.requested = id
    this.catalogRead = false
    this.profile = profile
    this.context = profile.ctx
    this.instance = null
    try {
      starting()
      if (id && !defer) await checkAllocation(undefined,this.protection?.mode())
      if (this.closing) throw Error('Plugin shutting down.')
      await this.driver.start(this, loading)
      if (!this.d.needsRoot) {
        try {
          if (!this.d.offlineCatalog && this.key !== 'unsloth') this.models = await this.driver.catalog(this)
          this.catalogRead = true
          if (id && !this.models.some((m) => m.id === id))
            throw Object.assign(Error(this.models.length ? 'Model removed. Select a model from the updated catalog.' : 'No chat model available.'), {code:'LIM_REMOVED'})
        } catch (e) {
          if (e.code === 'LIM_REMOVED') throw e
          throw Error('Catalog not available · ' + e.message)
        }
      }
      if (id && !defer) {
        loading()
        await this.driver.load(this, id)
      }
      this.pendingModel = defer && id && this.key !== 'omlx' ? id : null
      this.id = this.pendingModel ? '' : id
      this.ready = true
      this.dirty = false
    } catch (err) {
      if (err.code === 'LIM_REMOVED' && this.catalogRead && this.alive) {
        this.requested = this.id = ''
        this.pendingModel = null
        this.ready = true
        this.dirty = false
        this.phases = undefined
      } else await this.stop()
      throw err
    }
  }
  async stop(progress) {
    this.stopping=true
    try{return await this.stopManaged(progress)}finally{this.stopping=false}
  }
  async stopManaged(progress) {
    if(this.key==='exo'){
      this.stopWarning=await exo.leave(this,progress)
      if(this.stopWarning)console.warn(this.stopWarning)
      delete this.pendingRemoval
      this.cluster=null
      this.owned=null
      this.challenge=null
    }
    this.pendingModel = null
    this.verified = false
    if (this.daemon) await this.driver.stop(this, progress)
    const child = this.child
    if (child) {
      const pid = child.pid
      for (const sig of (this.key==='strata'?['SIGTERM','SIGTERM','SIGKILL']:['SIGINT','SIGTERM','SIGKILL'])) {
        if (!this.child || !pid) break
        try {
          if(this.key==='exo'&&sig==='SIGINT')child.kill(sig)
          else process.kill(-pid, sig)
        } catch {
          child.kill(sig)
        }
        progress?.(sig === 'SIGINT' ? 'Stopping' : 'Waiting for shutdown')
        await Promise.race([this.done, delay(this.key==='strata'?12000:sig==='SIGINT'&&(this.key==='exo'||this.key==='splash'&&this.prefixLimit>0||this.profile?.storage==='persist')?15000:4500, null, { ref: false })])
      }
      if (this.child) throw Error('Process still active.')
    }
    this.rpc?.close();delete this.rpcTopology
    delete this.auth
    delete this.prefixState
    delete this.prefixNote
    if (this.temp) {
      await rm(this.temp, { recursive: true, force: true })
      this.temp = null
    }
    this.id = ''
    this.ready = false
    this.notice = ''
    if ((child || this.key === 'lmstudio') && (await occupied(this.port)))
      throw Error('The previous service is still active.')
  }
}
