import {cacheInfo,clearCache,enableCache} from './rpc-cache.js'
import {estimate,linkMedian} from './rpc-layout.js'
import {sample,normalize,offered,planWeights,probeSize,meter} from './rpc-metrics.js'
import tls from 'node:tls'
import net from 'node:net'
import { spawn } from 'node:child_process'
import { randomUUID, X509Certificate } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync, renameSync, existsSync } from 'node:fs'
import { hostname, networkInterfaces, totalmem } from 'node:os'
import { join, dirname, isAbsolute } from 'node:path'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'

const local = '127.0.0.1',
  port = 50491
const need = (v, msg) => {
  if (!v) throw Error(msg)
}
const label = (s) =>
  String(s || 'Worker')
    .replace(/[^a-zA-Z0-9 ._-]/g, '')
    .slice(0, 55)
export const privateIP = (s) =>
  net.isIPv4(s) && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|127\.)/.test(s)
const ips = () =>
  Object.values(networkInterfaces())
    .flat()
    .filter((i) => !i.internal && privateIP(i.address))
    .map((i) => i.address)
const send = (s, o) => s.write(JSON.stringify(o) + '\n')
function line(s, ms = 6000) {
  return new Promise((ok, fail) => {
    let buf = Buffer.alloc(0)
    const end = () => finish(Error('Connection closed. Check sharing, trust and firewall.'))
    const t = setTimeout(() => finish(Error('Worker timed out.')), ms)
    function finish(e, v) {
      clearTimeout(t)
      s.off('close', end)
      s.off('data', read)
      s.pause()
      if (e) {
        s.destroy()
        fail(e)
      } else ok(v)
    }
    function read(b) {
      buf = Buffer.concat([buf, b])
      const n = buf.indexOf(10)
      if (n > 4096 || (n < 0 && buf.length > 4096)) return finish(Error('Invalid Worker message.'))
      if (n < 0) return
      s.pause()
      if (buf.length > n + 1) s.unshift(buf.subarray(n + 1))
      try {
        const x = JSON.parse(buf.subarray(0, n))
        need(x && typeof x === 'object', 'Invalid response')
        finish(null, x)
      } catch (e) {
        finish(e)
      }
    }
    s.once('close', end)
    s.on('data', read)
    s.resume()
  })
}
const pin = (s) => s.getPeerCertificate()?.fingerprint256
const compare = (s) =>
  s.exportKeyingMaterial(6, 'EXPORTER-LIM-pair-v1').toString('hex').toUpperCase().match(/..../g).join(' ')
function guard(s) {
  s.on('error', () => s.destroy())
  s.setNoDelay(true)
  s.setKeepAlive(true, 10000)
  return s
}
function pipe(a, b) {
  a.once('close', () => b.destroy())
  b.once('close', () => a.destroy())
  a.pipe(b).pipe(a)
}
async function listen(s, host, p) {
  s.listen(p, host)
  await once(s, 'listening')
  return s.address().port
}
async function free() {
  const s = net.createServer()
  const n = await listen(s, local, 0)
  s.close()
  await once(s, 'close')
  return n
}
export function binary(exe) {
  return exe ? join(dirname(exe), 'ggml-rpc-server') : ''
}
export function protocol(exe) {
  try {
    return readFileSync(join(dirname(exe), 'lim-rpc-version'), 'utf8').trim()
  } catch {
    return ''
  }
}
const validDevice = (v) =>
  typeof v === 'string' &&
  /^([a-zA-Z0-9_-]{1,32})(,[a-zA-Z0-9_-]{1,32}){0,7}$/.test(v) &&
  new Set(v.toUpperCase().split(',')).size === v.split(',').length
// Startup metadata is collected only until readiness. Never retain raw backend logs.
export function rpcStartup(requested = '') {
  const ids = requested ? requested.toUpperCase().split(',') : []
  const rows = new Map(), legacy = new Map()
  let version = '', count = 0
  function line(text) {
    const s = text.replace(/\x1b\[[0-9;]*m/g, '').trim()
    const record = s.match(/^LIM_RPC_V1 (\d+\.\d+\.\d+) (\d+) (\d+) ([\w-]+) (\d+) (\d+)$/)
    if (record) {
      const [, v, index, size, id, total, free] = record
      need(+size <= 8 && +index < +size && (!count || count === +size && version === v), 'Invalid RPC inventory.')
      count = +size
      version = v
      rows.set(+index, {id, name: legacy.get(id)?.name || id, total: +total, free: +free})
      return
    }
    // Independently compiled llama.cpp servers still emit the human-readable inventory.
    if (!count) version ||= s.match(/\bRPC\s+(?:server|protocol)(?:\s+version)?\s*[:=]?\s*v?(\d+\.\d+\.\d+)\b/i)?.[1] || ''
    const m = s.match(/(?:^|\s)([\w-]{1,32})\s*:\s*(.*?)\s*\(\s*(\d+)\s*MiB\s*,\s*(\d+)\s*MiB\s+free\s*\)/i)
    if (m && legacy.size < 9) legacy.set(m[1], {id:m[1], name:label(m[2] || m[1]), total:+m[3], free:+m[4]})
  }
  function reader() {
    let tail = ''
    return chunk => {
      const lines = (tail + chunk.toString()).split(/[\r\n]/)
      tail = lines.pop().slice(-4096)
      for (const l of lines) line(l.slice(-4096))
    }
  }
  function inventory() {
    const devices = count ? Array.from({length:count}, (_,i)=>rows.get(i)) : [...legacy.values()]
    if (!version || !devices.length || devices.includes(undefined)) return
    need(validDevice(devices.map(d=>d.id).join(',')), 'Invalid RPC device list.')
    need(devices.every(d=>Number.isSafeInteger(d.total) && d.total>0 && Number.isSafeInteger(d.free)), 'Invalid RPC memory report.')
    if (ids.length && !count && devices.length < ids.length) return
    need(!ids.length || (devices.length===ids.length && devices.every((d,i)=>d.id.toUpperCase()===ids[i])), 'RPC device mismatch.')
    return {version,devices}
  }
  function report(tcp) {
    const devices = [...(count ? rows : legacy).values()]
    return 'requested=' + (requested || 'auto') + ', TCP=' + (tcp?'open':'not ready') +
      ', protocol=' + (version || 'unknown') + ', devices=' +
      (devices.map(d=>d.id+' '+d.free+'/'+d.total+' MiB free/total').join('; ') || 'unreported')
  }
  return {reader, inventory, report}
}

function probeRPC(port) {
  return new Promise(resolve => {
    const socket = net.connect(port, local)
    const finish = ready => { socket.destroy(); resolve(ready) }
    socket.once('error', () => finish(false))
    socket.once('connect', () => finish(true))
    socket.setTimeout(500, () => finish(false))
  })
}

export function validate(c) {
  need(['both', 'remote', 'worker'].includes(c.role), 'Choose a role.')
  need(['auto', 'selected', 'advanced'].includes(c.mode), 'Choose distribution.')
  need(typeof c.enabled === 'boolean', 'Invalid RPC switch.')
  need(!c.device || validDevice(c.device), 'Enter distinct device IDs separated by commas.')
  need(
    Array.isArray(c.selected) &&
      c.selected.length <= 16 &&
      new Set(c.selected).size === c.selected.length &&
      c.selected.every((s) => typeof s === 'string' && s.length === 95),
    'Invalid device selection.',
  )
  if (c.mode === 'advanced' && c.role !== 'worker') {
    const parts = String(c.split).split(',')
    need(
      parts.length <= 16 &&
        parts.length >= c.selected.length + Number(c.role === 'both') &&
        parts.every((x) => /^\d{1,5}(\.\d{1,4})?$/.test(x.trim()) && Number(x) > 0),
      'Enter one positive weight per remote device, then one for local Metal if enabled.',
    )
  }
  const picks = {}
  for (const id of c.selected)
    if (c.picks?.[id]) {
      const list = c.picks[id]
      need(Array.isArray(list) && validDevice(list.join(',')), 'Select at least one device per worker.')
      picks[id] = list
    }
  return {
    picks,
    enabled: c.enabled,
    role: c.role,
    mode: c.mode,
    selected: c.selected,
    split: String(c.split || '').slice(0, 220),
    cache:c.cache===true,device: c.device || '',
  }
}
export const defaults = () => ({
  enabled: false,
  role: 'both',
  mode: 'auto',
  selected: [],
  split: '',
  device: '',
})
export class Cluster {
  constructor(dir, name = hostname()) {
    this.dir = dir
    this.name = label(name)
    this.peers = []
    this.found = []
    this.sockets = new Set()
    this.advertised = false
    this.file = join(dir, 'trusted.json')
    try {
      if (existsSync(this.file))
        this.peers = JSON.parse(readFileSync(this.file, 'utf8')).map((p) => ({ ...p, state: 'Unchecked' }))
    } catch {
      this.error = 'Unreadable trust list. Restore trusted.json before pairing.'
      this.corrupt = true
    }
  }
  save() {
    mkdirSync(this.dir, { recursive: true, mode: 0o700 })
    const tmp = this.file + '.' + randomUUID()
    writeFileSync(tmp, JSON.stringify(this.peers.map(({id,name,host,port,client})=>({id,name,host,port,client}))), { flag: 'wx', mode: 0o600 })
    renameSync(tmp, this.file)
  }
  async identity() {
    if (!this.creds) {
      mkdirSync(this.dir, { recursive: true, mode: 0o700 })
      const file = join(this.dir, 'identity.json')
      if (!existsSync(file)) {
        const { generate } = (await import('./rpc-deps.js')).default
        const cert = await generate([{ name: 'commonName', value: 'LIM-' + randomUUID() }], {
          keyType: 'ec',
          curve: 'P-256',
          algorithm: 'sha256',
          notAfterDate: new Date(Date.now() + 315360000000),
        })
        writeFileSync(file, JSON.stringify({ key: cert.private, cert: cert.cert }), {
          flag: 'wx',
          mode: 0o600,
        })
      }
      this.creds = JSON.parse(readFileSync(file, 'utf8'))
      this.id = new X509Certificate(this.creds.cert).fingerprint256
    }
    return { ...this.creds, minVersion: 'TLSv1.3', rejectUnauthorized: false }
  }
  trust(peer) {
    need(!this.corrupt, 'Invalid trust list.')
    this.peers = this.peers.filter((x) => x.id !== peer.id || !!x.client !== !!peer.client).concat(peer)
    this.save()
  }
  forget(id) {
    need(!this.corrupt, 'Invalid trust list.')
    need(!this.lease && !this.links, 'Stop sharing or inference first.')
    this.peers = this.peers.filter((x) => x.id !== id)
    this.save()
  }
  clearCache(){clearCache(this)}
  traffic(){
    if(!this.links?.length)return
    const rows=this.links.map(l=>({...meter(l),id:l.peer.id,cache:l.cache}))
    const sent=rows.reduce((n,x)=>n+x.sent,0)
    const received=rows.reduce((n,x)=>n+x.received,0)
    const rate=rows.reduce((n,x)=>n+x.up,0)
    const elapsed=(performance.now()-this.began)/1000
    const expected=rows.some(x=>x.cache==='warm')?0:this.estimate
    const remaining=expected-sent
    const eta=elapsed>4&&sent>8388608&&rate>0&&remaining>0?Math.ceil(remaining/(sent/elapsed)):null
    return {rows,sent,received,rate,eta,expected,percent:expected?Math.min(99,Math.floor(100*sent/expected)):null,weights:this.weights}
  }
  view() {
    return {
      name: this.name,
      ips: this.server ? ips() : [],
      sharing: !!this.server?.listening,
      advertised: this.advertised,
      error: this.error,
      devices: this.server?offered(this.devices,sample(this)):[],
      traffic:this.traffic(),cache:cacheInfo(this),
      version: this.version,
      ram: totalmem(),
      owner: this.lease?.name,
      confirmation: this.lease?.token.slice(-12),
      linked: this.links?.map((x) => x.peer.name),
      linkedIds: this.links?.map((x) => x.peer.id),
      confirm: this.confirm?.until > Date.now() ? { name: this.confirm.name, code: this.confirm.code } : null,
      pairing: this.until > Date.now(),
      pending: this.pending && {
        name: this.pending.name,
        code: this.pending.code,
        incoming: this.pending.incoming,
      },
      peers: this.peers.map(p=>{
        const link=this.links?.find(x=>x.peer===p)
        const stats=link?meter(link).stats:p.state==='Ready'||p.state==='Busy'?p.stats:null
        return {...p,stats,devices:offered(p.devices,stats)}
      }),
      found: this.found,
    }
  }
  open() {
    need(this.server && !this.lease && !this.pending, 'Start idle sharing first.')
    this.until = Date.now() + 120000
  }
  resolve(code, allow) {
    const p = this.pending
    need(p && p.code === code && p.incoming, 'Pairing expired.')
    this.until = 0
    if (allow) {
      this.trust({ id: p.id, name: p.name, client: true })
      send(p.s, { ok: true })
    }
    p.s.end()
    this.pending = null
  }
  confirmPair(code) {
    const a = this.confirm
    need(a && a.until > Date.now() && a.code === code, 'Code expired.')
    this.trust({ id: a.id, name: a.name, port: a.port, host: a.host })
    this.confirm = null
  }
  cancel() {
    this.confirm = null
    this.pending?.s.destroy()
    this.pending = null
    this.until = 0
  }
  async accept(s) {
    const id = pin(s)
    need(id && id !== this.id && privateIP(s.remoteAddress), 'Local network only.')
    const q = await line(s)
    if (q.op === 'pair') {
      need(this.until > Date.now() && !this.pending && !this.lease, 'Pairing closed.')
      const p = (this.pending = { id, s, code: compare(s), name: label(q.name), incoming: true })
      send(s, { name: this.name, ok: true })
      s.setTimeout(90000, () => s.destroy())
      s.once('close', () => {
        if (this.pending === p) this.pending = null
      })
      s.resume()
      return
    }
    const peer = this.peers.find((x) => x.id === id && x.client)
    need(peer, 'Unpaired coordinator.')
    if (q.op === 'status' || q.op === 'lease') {
      const stats=sample(this)
      const data = { version: this.version, devices: offered(this.devices,stats), ram: totalmem(), busy: !!this.lease, stats, telemetry:1, samples:3,cache:this.cacheEnabled?(cacheInfo(this).count?'warm':'enabled'):'off' }
      if (q.op === 'status' || q.telemetry!==1 || this.lease || q.version !== this.version) {
        send(s, data)
        s.end()
        return
      }
      const lease = (this.lease = { id, name: peer.name, s, token: randomUUID(), pipes: new Set() })
      s.once('close', () => {
        if (this.lease === lease) {
          this.lease = null;this.diskReport=null
          for (const p of lease.pipes) p.destroy()
        }
      })
      s.setTimeout(25000, () => s.destroy())
      let rounds=q.probe===1?(q.samples===3?3:1):0,remaining=rounds?probeSize:0
      s.on('data', chunk=>{
        if(remaining>0){
          remaining-=chunk.length
          if(remaining>0)return
          if(--rounds>0)remaining=probeSize
          send(s,{probe:true})
          return
        }
        if(q.telemetry===1)send(s,{stats:sample(this)})
        else s.write('!')
      })
      send(s, { ...data, token: lease.token })
      s.resume()
      return
    }
    const l = this.lease
    need(q.op === 'stream' && l && l.id === id && l.token === q.token && l.pipes.size < 32, 'Lease required.')
    l.pipes.add(s)
    s.once('close', () => l.pipes.delete(s))
    const b = guard(net.connect(this.raw, local))
    b.once('error', () => s.destroy())
    s.once('close', () => b.destroy())
    await once(b, 'connect')
    send(s, { ok: true })
    pipe(s, b)
  }
  async start(exe, device = '', host = '0.0.0.0', p = port, cache=false) {
    need(
      !this.server && !this.child && isAbsolute(exe) && existsSync(exe),
      'Select an installed RPC runtime.',
    )
    need(!device || validDevice(device), 'Check device IDs.')
    const creds = await this.identity()
    this.error = ''
    this.devices = []
    this.raw = await free()
    const args = ['-H', local, '-p', String(this.raw), ...(device ? ['--device', device] : [])]
    const envCache=cache?enableCache(this,exe):{}
    if(cache)args.push('--cache')
    this.cacheEnabled=cache
    const env = { ...process.env, ...envCache, GGML_RPC_NO_RDMA: '1', GGML_RPC_NO_COMM: '1' }
    delete env.LIM_RPC_CPU_ONLY
    if (process.platform === 'darwin' && device.toUpperCase() === 'CPU') env.LIM_RPC_CPU_ONLY = '1'
    const child = (this.child = spawn(exe, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      env,
    }))
    const metadata = rpcStartup(device)
    let invalid = '', tcp = false, started = false
    const capture = stream => {
      const read = metadata.reader()
      stream.on('data', chunk => {
        if (started || invalid) return
        try { read(chunk) } catch (e) { invalid = e.message }
      })
    }
    capture(child.stdout)
    capture(child.stderr)
    const failed = reason => {
      if (this.child !== child) return
      this.error = reason + ' (' + metadata.report(tcp) + ')'
      if (started) this.stop(true)
    }
    child.on('error', e => failed('RPC launch failed: ' + (e.code || 'unknown')))
    child.on('exit', (code, signal) => failed('RPC exited: ' + (signal || code)))
    try {
      const begin = performance.now()
      const base = process.env.CI === 'true' ? 60000 : 30000
      let deadline = begin + base
      for (;;) {
        need(this.child === child && !this.error, this.error || 'RPC stopped.')
        need(!invalid, invalid)
        const inventory = metadata.inventory()
        if (!tcp) tcp = await probeRPC(this.raw)
        need(this.child === child && !this.error, this.error || 'RPC stopped.')
        if (tcp && inventory) {
          this.version = inventory.version
          this.devices = inventory.devices
          break
        }
        const now = performance.now()
        if (tcp || inventory) deadline = begin + base + 15000
        need(now < deadline, 'RPC startup timed out after ' + Math.round((now-begin)/1000) + 's.')
        await wait(now-begin < 2000 ? 80 : 250)
      }
      started = true
      const server = (this.server = tls.createServer(
        { ...creds, requestCert: true, handshakeTimeout: 5000 },
        (s) => {
          guard(s)
          this.accept(s).catch(() => s.destroy())
        },
      ))
      server.maxConnections = 64
      server.on('connection', (s) => {
        this.sockets.add(s)
        s.once('close', () => this.sockets.delete(s))
      })
      await listen(server, host, p)
      need(this.child === child && !this.error, this.error || "RPC stopped.")
      if (host !== local) {
        const { Bonjour } = (await import('./rpc-deps.js')).default
        try {
          this.mdns = new Bonjour({}, () => {
            this.advertised = false
          })
          const pub = this.mdns.publish({
            name: 'LIM ' + this.name.slice(0, 36) + ' ' + this.id.slice(0, 8).replaceAll(':', ''),
            type: 'limworker',
            port: p,
            txt: { version: this.version },
          })
          pub.on('error', () => {
            this.advertised = false
          })
          pub.on('up', () => {
            if (this.server === server) this.advertised = true
          })
        } catch {
          this.advertised = false
        }
      }
    } catch (e) {
      if (this.child === child) await this.stop(true)
      if (!started && !e.message.includes('TCP=')) throw Error(e.message + ' (' + metadata.report(tcp) + ')')
      throw e
    }
  }
  async stop(force = false) {
    need(!this.lease || force, 'Worker in use. Confirm disconnect first.')
    this.cancel()
    this.server?.close()
    this.server = null;this.diskReport=null
    for (const s of this.sockets) s.destroy()
    this.lease = null
    this.advertised = false
    const mdns = this.mdns
    this.mdns = null
    if (mdns) mdns.unpublishAll(() => mdns.destroy())
    const c = this.child
    this.child = null
    if (c && c.exitCode === null && c.signalCode === null && c.pid) {
      const ended = once(c, 'exit').catch(() => {})
      c.kill()
      await Promise.race([ended, wait(1800, null, { ref: false })])
      if (c.exitCode === null && c.signalCode === null) c.kill('SIGKILL')
    }
  }
  async discover() {
    const { Bonjour } = (await import('./rpc-deps.js')).default
    const found = new Map(),
      mdns = new Bonjour({}, () => {})
    const b = mdns.find({ type: 'limworker' }, (svc) => {
      for (const host of svc.addresses || [])
        if (privateIP(host) && svc.port === port && found.size < 32)
          found.set(host, { host, name: label(svc.name) })
    })
    try {
      await wait(2300)
    } finally {
      b.stop()
      mdns.destroy()
    }
    this.found = [...found.values()]
  }
  async dial(peer, q) {
    need(privateIP(peer.host), 'Enter a private IPv4 address.')
    const s = guard(tls.connect({ ...(await this.identity()), host: peer.host, port: peer.port || port }))
    s.setTimeout(5000, () => s.destroy())
    try {
      await once(s, 'secureConnect')
      const id = pin(s)
      need(
        id && id !== this.id && (!peer.id || peer.id === id),
        'Worker identity changed. Check the address and pair again.',
      )
      send(s, q)
      const data = await line(s)
      s.setTimeout(0)
      return { s, id, data }
    } catch (e) {
      s.destroy()
      throw e
    }
  }
  async pair(host, p = port) {
    this.error = ''
    this.confirm = null
    need(!this.pending, 'Finish the pending pairing first.')
    const { s, data, id } = await this.dial({ host, port: p }, { op: 'pair', name: this.name })
    const name = label(data.name)
    const pending = (this.pending = { name, code: compare(s), incoming: false, s })
    line(s, 91000)
      .then((x) => {
        if (this.pending === pending && x.ok) {
          this.confirm = { id, host, port: p, name, code: pending.code, until: Date.now() + 90000 }
        }
      })
      .catch(() => {
        this.error = 'Pairing cancelled or expired.'
      })
      .finally(() => {
        s.destroy()
        if (this.pending === pending) this.pending = null
      })
  }
  async relocate(version) {
    await this.refresh(version)
    for (const peer of this.peers.filter((x) => !x.client && x.state === 'Offline')) {
      for (const item of this.found
        .filter((x) => x.name.endsWith(peer.id.slice(0, 8).replaceAll(':', '')))
        .slice(0, 2)) {
        try {
          const { s } = await this.dial({ ...peer, host: item.host }, { op: 'status' })
          s.destroy()
          peer.host = item.host
          this.save()
          break
        } catch {}
      }
    }
    await this.refresh(version)
  }
  async refresh(version) {
    await Promise.all(
      this.peers
        .filter((x) => !x.client)
        .map(async (peer) => {
          try {
            const { s, data } = await this.dial(peer, { op: 'status' })
            s.destroy()
            peer.state = data.version !== version ? 'Incompatible' : data.telemetry!==1?'Update Worker':data.busy ? 'Busy' : 'Ready'
            peer.version = label(data.version)
            peer.devices = Array.isArray(data.devices)
              ? data.devices
                  .filter((d) => d && typeof d.id === 'string' && Number.isFinite(d.total))
                  .slice(0, 8)
              : []
            peer.ram = Number(data.ram)
            peer.stats=normalize(data.stats)
            peer.modern=data.telemetry===1
          } catch {
            peer.state = 'Offline'
          }
        }),
    )
  }
  close() {
    const links = this.links
    this.links = null;this.weights=null;this.estimate=0
    for (const l of links || []) {
      l.peer.state = 'Unchecked';delete l.peer.stats
      clearInterval(l.timer)
      l.server?.close()
      for (const s of l.sockets) s.destroy()
      l.s.destroy()
    }
  }
  async connect(config, version, lost,bytes=0,layout={}) {
    const c = validate(config)
    need(
      c.enabled && version && c.role !== 'worker' && !this.links,
      'RPC requires an enabled coordinator and a verified build.',
    )
    if (c.mode === 'auto') await this.refresh(version)
    if(c.mode==='auto'&&this.peers.some(p=>!p.client&&p.state==='Update Worker'))
      throw Error('Update LIM Worker to 1.0.1 before using Automatic.')
    const peers =
      c.mode === 'auto'
        ? this.peers.filter((x) => !x.client && x.state === 'Ready')
        : c.selected.map((id) => this.peers.find((x) => !x.client && x.id === id))
    need(
      peers.length > 0 && peers.length <= 16 && peers.every(Boolean),
      'No compatible worker ready. Check Cluster or disable distributed inference.',
    )
    const links = (this.links = [])
    try {
      for (const peer of peers) {
        const probe=c.mode==='auto'
        const { s, data } = await this.dial(peer, { op: 'lease', version,telemetry:1,probe:probe?1:0,samples:3 })
        if(data.telemetry!==1){
          s.destroy()
          throw Error('Update LIM Worker to 1.0.1 or LIM to 4.9.2 on '+peer.name+'.')
        }
        if (
          !data.token ||
          data.version !== version ||
          !Array.isArray(data.devices) ||
          !data.devices.length ||
          data.devices.length > 8
        ) {
          s.destroy()
          throw Error(peer.name + ' is busy or incompatible.')
        }
        peer.devices = data.devices
        if (this.links !== links) {
          s.destroy()
          throw Error('Connection interrupted.')
        }
        const l = { s, peer, sockets: new Set(),sent:0,received:0,stats:normalize(data.stats),modern:data.telemetry===1,updated:performance.now() }
        l.cache=['enabled','warm','off'].includes(data.cache)?data.cache:undefined
        links.push(l)
        s.on('close', () => {
          if (this.links === links) {
            this.close()
            lost(peer.name)
          }
        })
        s.setTimeout(25000, () => s.destroy())
        if(probe){
          const rates=[],payload=Buffer.alloc(probeSize)
          for(let round=0;round<(data.samples===3?3:1);round++){
            const start=performance.now()
            s.write(payload)
            const ack=await line(s,15000)
            need(ack.probe===true,'Worker link check failed.')
            rates.push(probeSize/1048576*1000/Math.max(1,performance.now()-start))
          }
          l.speed=linkMedian(rates)
        }
        {
          let buffer=''
          s.on('data',chunk=>{
            buffer+=chunk.toString()
            if(buffer.length>4096)return s.destroy()
            let end
            while((end=buffer.indexOf('\n'))>=0){
              try{l.stats=normalize(JSON.parse(buffer.slice(0,end)).stats);l.updated=performance.now()}catch{l.stats=null}
              buffer=buffer.slice(end+1)
            }
          })
        }
        s.resume()
        l.timer = setInterval(() => s.write('.'), 6000)
        l.timer.unref()
        l.server = net.createServer({ pauseOnConnect: true }, (a) => {
          guard(a)
          l.sockets.add(a)
          a.once('close', () => l.sockets.delete(a))
          this.dial(peer, { op: 'stream', token: data.token })
            .then(({ s: b, data: d }) => {
              if (!d.ok || a.destroyed || this.links !== links) {
                b.destroy()
                a.destroy()
                return
              }
              a.on('data',chunk=>{l.sent+=chunk.length})
              b.on('data',chunk=>{l.received+=chunk.length})
              pipe(a, b)
            })
            .catch(() => a.destroy())
        })
        l.server.maxConnections = 32
        l.port = await listen(l.server, local, 0)
        need(this.links === links, 'Worker disconnected.')
      }
      const args = ['--rpc', links.map((l) => local + ':' + l.port).join(','), '--split-mode', 'layer']
      const devices = [],entries=[]
      let index = 0
      for (const link of links) {
        const {peer}=link
        const picks = c.mode === 'auto' ? null : c.picks[peer.id]
        need(
          !picks || picks.every((id) => peer.devices.some((d) => d.id === id)),
          'Worker devices changed. Refresh and select again.',
        )
        for (const d of peer.devices) {
          if (!picks || picks.includes(d.id)){devices.push('RPC' + index);entries.push({link,device:d})}
          index++
        }
      }
      if (c.role === 'both') devices.push(this.metal || 'MTL0')
      need(devices.length <= 16, 'Select at most 16 devices.')
      args.push('--device', devices.join(','))
      if (c.mode === 'advanced') {
        need(
          c.split.split(',').length === devices.length,
          'Provide ' + devices.length + ' weights for ' + devices.join(', '),
        )
        args.push('--tensor-split', c.split.replaceAll(' ', ''))
      }
      if(c.mode==='auto'){
        this.weights=planWeights(entries,c.role==='both',bytes)
        args.push('--tensor-split',this.weights.join(','))
      }else if(c.mode==='advanced')this.weights=c.split.split(',').map(Number)
      need(this.links===links,'Worker disconnected during link check.')
      this.began=performance.now()
      this.estimate=estimate(layout.sizes,this.weights,c.role==='both',layout.gpu)
      this.traffic()
      return {
        args,
        topology: [
          version,
          devices,
          c.role,
          c.mode,
          c.mode==='auto'?this.weights:c.split,
          ...links.map((l) => [l.peer.id, l.peer.devices.map((d) => d.id)]),
        ],
      }
    } catch (e) {
      this.close()
      throw e
    }
  }
}
