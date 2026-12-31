import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  mkdtempSync,
  writeFileSync,
} from 'node:fs'
import { pruneHistory } from './core/recovery-store.js'
import { join, dirname, basename } from 'node:path'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { execFileSync, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import {
  atomic,
  discard,
  snapshot,
  desktopTree,
  json,
  hash,
  archiveInfo,
  profileInfo,
  fingerprint,
  versionPattern,
} from './update-install.mjs'

const repo = 'carmelosammarco/Local-Inference-Manager'
const releases = 'https://github.com/' + repo + '/releases'
const api = 'https://api.github.com/repos/' + repo + '/releases/latest'
const day = 86400000
const here = dirname(fileURLToPath(import.meta.url))
const current = json(join(here, 'package.json')).version
const fileName = (v) => 'local-inference-manager-' + v + '.tgz'
const sumName = 'SHA256SUMS'
export function newer(a, b) {
  if (![a, b].every((v) => typeof v === 'string' && versionPattern.test(v))) return false
  const rhs = b.split('.')
  for (const [i, n] of a.split('.').entries()) if (+n !== +rhs[i]) return +n > +rhs[i]
  return false
}
export function candidate(r) {
  const v = r.tag_name?.replace(/^lim-v/, '')
  if (
    r.draft !== false ||
    r.prerelease !== false ||
    !r.published_at ||
    !versionPattern.test(v) ||
    r.tag_name !== 'lim-v' + v
  )
    return null
  const prefix = releases + '/download/lim-v' + v + '/'
  const asset = (name, max) => {
    const matches = r.assets.filter((a) => a.name === name)
    const a = matches[0]
    if (
      matches.length !== 1 ||
      a.state !== 'uploaded' ||
      a.browser_download_url !== prefix + name ||
      !Number.isSafeInteger(a.size) ||
      a.size < 1 ||
      a.size > max ||
      !/^sha256:[a-f0-9]{64}$/.test(a.digest)
    )
      throw Error('Incomplete release.')
    return { url: prefix + name, size: a.size, digest: a.digest.slice(7) }
  }
  return {
    version: v,
    notes: String(r.body || '').slice(0, 6000),
    pkg: asset(fileName(v), 16 * 1024 * 1024),
    sums: asset(sumName, 65536),
  }
}
async function download(url, max, signal, fetcher, apiRequest = false) {
  let target = new URL(url)
  for (let i = 0; i < 4; i++) {
    const response = await fetcher(target.href, {
      redirect: 'manual',
      signal,
      credentials: 'omit',
      headers: {
        'User-Agent': 'Local-Inference-Manager',
        Accept: apiRequest ? 'application/vnd.github+json' : 'application/octet-stream',
      },
    })
    if (!apiRequest && [301, 302, 303, 307, 308].includes(response.status)) {
      await response.body?.cancel()
      target = new URL(response.headers.get('location'), target)
      if (
        !['release-assets.githubusercontent.com', 'objects.githubusercontent.com', 'github.com'].includes(
          target.hostname,
        ) ||
        target.protocol !== 'https:' ||
        target.username ||
        target.password ||
        target.port
      )
        throw Error('Unexpected redirect.')
      continue
    }
    if (response.status !== 200 || Number(response.headers.get('content-length')) > max) {
      await response.body?.cancel()
      throw Error('Download unavailable.')
    }
    const chunks = []
    let size = 0
    for await (const b of response.body) {
      size += b.length
      if (size > max) throw Error('Download too large.')
      chunks.push(b)
    }
    return Buffer.concat(chunks)
  }
  throw Error('Too many redirects.')
}
export async function latest(signal, fetcher = fetch) {
  const r = JSON.parse((await download(api, 1024 * 1024, signal, fetcher, true)).toString())
  if (r.tag_name?.startsWith('worker-v') && !r.draft && !r.prerelease) {
    // Worker-only releases can become GitHub's latest. Find the newest stable LIM tag.
    const all = JSON.parse(
      (
        await download(api.replace('/latest', '?per_page=30'), 4 * 1024 * 1024, signal, fetcher, true)
      ).toString(),
    )
    const lim = all.find(
      (a) => !a.prerelease && !a.draft && a.published_at && /^lim-v\d+\.\d+\.\d+$/.test(a.tag_name),
    )
    return lim ? candidate(lim) : null
  }
  return candidate(r)
}
export async function verified(c, signal, fetcher = fetch) {
  async function get(asset) {
    const data = await download(asset.url, asset.size, signal, fetcher)
    if (data.length !== asset.size || hash(data) !== asset.digest) throw Error('Integrity check failed.')
    return data
  }
  const lines = (await get(c.sums))
    .toString()
    .split(/\r?\n/)
    .map((x) => x.trim().split(/\s+/))
    .filter((x) => x[1]?.replace(/^\*?(\.\/)?/, '') === fileName(c.version))
  if (lines.length !== 1 || lines[0][0] !== c.pkg.digest) throw Error('Checksum mismatch.')
  return get(c.pkg)
}
export function backup(root, dir, version) {
  const file = join(dir, fileName(version))
  execFileSync(
    '/usr/bin/tar',
    ['-czf', file, '-s', '|^local-inference-manager|package|', '-C', dirname(root), basename(root)],
    { stdio: 'ignore', timeout: 15000, env: { PATH: '/usr/bin:/bin', COPYFILE_DISABLE: '1' } },
  )
  archiveInfo(file, version)
  return { file, digest: hash(readFileSync(file)) }
}
function desktop(root, version) {
  const profile = profileInfo(realpathSync(root), version)
  const app =
    process.execPath.match(/^(.+\/DeepSeek Harness\.app)\/Contents\//)?.[1] ||
    process.resourcesPath?.match(/^(.+\/DeepSeek Harness\.app)\/Contents\//)?.[1] ||
    '/Applications/DeepSeek Harness.app'
  if (!app || process.platform !== 'darwin' || basename(profile) !== 'desktop') throw Error('Desktop only.')
  const cli = join(app, 'Contents/Resources/runtime/cli/bin/dsh')
  const host = join(app, 'Contents/MacOS/DeepSeek Harness')
  if (!existsSync(cli) || !existsSync(host)) throw Error('Missing CLI.')
  return { app, cli, profile, host }
}
export async function schedule({ root, dir, version, c, bytes, target }, reopen = true) {
  const { app, cli, profile, host } = target
  let session
  try {
    session = desktopTree(snapshot(), host, process.pid)
  } catch {
    throw Error('Desktop unavailable.')
  }
  const folder = mkdtempSync(join(dir, 'release-'))
  try {
    const pkg = { file: join(folder, fileName(c.version)), digest: c.pkg.digest }
    atomic(pkg.file, bytes)
    archiveInfo(pkg.file, c.version)
    const previous = backup(root, folder, version)
    const job = {
      root,
      cli,
      app,
      reopen,
      previous: version,
      next: c.version,
      backup: previous,
      pkg,
      original: fingerprint(profile),
      id: randomUUID(),
      until: Date.now() + 60000,
      ...session,
    }
    const helper = join(dir, 'update-install.mjs')
    atomic(helper, readFileSync(join(here, 'update-install.mjs')))
    const pending = join(dir, 'pending.json')
    writeFileSync(pending, JSON.stringify(job), { mode: 0o600, flag: 'wx' })
    try {
      const child = spawn(host, [helper, '--after-quit', job.id], {
        cwd: dir,
        stdio: 'ignore',
        detached: true,
        env: {
          ELECTRON_RUN_AS_NODE: '1',
          HOME: homedir(),
          USER: process.env.USER,
          PATH: '/usr/bin:/bin:/usr/sbin:/sbin',
        },
      })
      await once(child, 'spawn')
      child.unref()
    } catch (e) {
      rmSync(pending, { force: true })
      throw e
    }
  } catch (e) {
    try {
      rmSync(folder, { recursive: true, force: true })
    } catch {}
    throw e
  }
}
export function updater({
  busy,
  root = here,
  version = current,
  fetcher = fetch,
  now = Date.now,
  dir = join(homedir(), '.dsh', 'lim-updates', hash(root).slice(0, 16)),
  detect = desktop,
  queue = schedule,
}) {
  const prefs = join(dir, 'preferences.json'),
    pending = join(dir, 'pending.json'),
    receipt = join(dir, 'result.json')
  const read = (p) => {
    try {
      return existsSync(p) ? json(p) : {}
    } catch {
      return {}
    }
  }
  const cfg = read(prefs)
  let info = null,
    stage = '',
    fault = '',
    timer,
    controller,
    disposed = false,
    target
  const save = () => {
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    atomic(prefs, JSON.stringify(cfg))
  }
  if (versionPattern.test(cfg.latest) && /^[a-f0-9]{64}$/.test(cfg.digest))
    info = { version: cfg.latest, notes: cfg.notes, pkg: { digest: cfg.digest } }
  const available = () => info && newer(info.version, version)
  const due = () => (cfg.attempt ? Math.min(day, Math.max(0, day - (now() - cfg.attempt))) : 0)
  function plan(delay = due()) {
    clearTimeout(timer)
    if (disposed || cfg.auto === false) return
    timer = setTimeout(
      () => {
        if (busy() || stage || read(pending).until > now()) return plan(60000)
        act('check')
          .catch(() => {})
          .finally(() => plan(Math.max(60000, due())))
      },
      Math.max(1000, delay),
    )
    timer.unref?.()
  }
  let acknowledged=false
  function confirmReady(){
    if (acknowledged || !target) return
    const result=read(receipt)
    if(existsSync(pending))return
    acknowledged=true
    if (!result.id || result.result!=='installed'||result.version!==version)return
    try {
      if(!result.ready)atomic(receipt,JSON.stringify({...result,ready:true}))
      if(busy()){acknowledged=false;return}
      pruneHistory(dir,root,version,result.id)
    } catch {acknowledged=false}
  }
  // The menu badge only needs the release already held in memory.
  function badge(){
    return {version,notify:!!available()&&cfg.skip!==info.version&&
      !(cfg.later===info.version&&cfg.remind>now())&&!(scheduledUntil>now())}
  }
  let scheduledUntil=read(pending).until||0
  function status() {
    const job = read(pending)
    const receiptData = read(receipt)
    const restart = receiptData.id ? read(join(dir, 'reopen.json')) : {}
    scheduledUntil=job.until||0
    const scheduled = job.until > now()
    const result = scheduled
      ? ''
      : job.id
        ? 'expired'
        : receiptData.result === 'installed' && receiptData.version !== version
          ? 'changed'
          : receiptData.result
    const skip = available() && cfg.skip === info.version
    const later = available() && cfg.later === info.version && cfg.remind > now()
    return {
      version,
      auto: cfg.auto !== false,
      checked: cfg.checked || 0,
      latest: info?.version || cfg.latest || '',
      available: !!available(),
      notify: !!available() && !skip && !later && !scheduled,
      skip: !!skip,
      later: !!later,
      notes: info?.notes || '',
      stage,
      fault,
      manual: !target,
      scheduled,
      until: scheduled ? job.until : 0,
      result,
      ready:result==='installed' && receiptData.ready===true,
      reopenFailed:
        !!receiptData.reopenFailed ||
        !!(receiptData.id && receiptData.id === restart.id && restart.status !== 'verified'),
      recovery: result === 'manual' ? receiptData.backup : undefined,
    }
  }
  async function act(action, value) {
    if (action === 'view') return status()
    if (stage || disposed) throw Error('Please wait for the current update check.')
    if (action === 'dismiss') {
      if (read(pending).until <= now()) rmSync(pending, { force: true })
      rmSync(receipt, { force: true })
      return status()
    }
    if (action === 'cancel') {
      if (!status().scheduled) throw Error('The update is no longer pending.')
      const job = read(pending)
      rmSync(pending, { force: true })
      discard(job, dir)
      atomic(receipt, JSON.stringify({ result: 'cancelled' }))
      return status()
    }
    if (existsSync(pending)) {
      if (read(pending).until > now()) throw Error('An update is already scheduled.')
      rmSync(pending, { force: true })
    }
    if (action === 'auto' && typeof value === 'boolean') {
      cfg.auto = value
      save()
      plan()
      return status()
    }
    if (['skip', 'later', 'undo'].includes(action) && available() && value === info.version) {
      cfg.skip = action === 'skip' ? value : ''
      cfg.later = action === 'later' ? value : ''
      cfg.remind = now() + day
      save()
      return status()
    }
    const install = action === 'install'
    if (action !== 'check' && !(install && available() && value === info.version && target))
      throw Error('Check for updates first.')
    if (busy()) throw Error('Wait for the current request or engine operation to finish.')
    fault = ''
    stage = install ? 'Verifying release…' : 'Checking GitHub…'
    controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(install ? 90000 : 15000)])
    try {
      cfg.attempt = now()
      save()
      const release = await latest(signal, fetcher)
      if (!release || disposed || signal.aborted) throw Error('No stable plugin release.')
      const previous = info
      info = release
      cfg.checked = now()
      cfg.latest = info.version
      cfg.digest = info.pkg.digest
      cfg.notes = info.notes
      save()
      if (install) {
        if (info.version !== value || info.pkg.digest !== previous.pkg.digest) throw Error('Release changed.')
        stage = 'Downloading and checking SHA-256…'
        const bytes = await verified(info, signal, fetcher)
        if (disposed || busy() || signal.aborted) throw Error('Busy.')
        stage = 'Preparing recovery copy…'
        await queue({ root, dir, version, c: info, bytes, target })
      }
    } catch (err) {
      const reason = err.message || ''
      fault = !install
        ? 'Could not verify a stable release. Check your connection or try again later.'
        : reason === 'Desktop unavailable.'
          ? 'Cannot identify one Harness session. Close extra instances and retry.'
          : reason === 'Release changed.'
            ? 'Release changed. Review the latest version before confirming again.'
            : reason === 'Busy.'
              ? 'Harness is busy. Finish your current operation and retry.'
              : /integrity|checksum|archive|manual review|redirect/i.test(reason)
                ? 'Package verification failed. Installation stopped. Check the official release.'
                : stage.startsWith('Preparing')
                  ? 'Could not prepare recovery or start the updater. Check disk space and profile permissions.'
                  : 'Release download failed. Check your connection and try again.'
    } finally {
      stage = ''
      controller = null
      plan()
    }
    return status()
  }
  function start() {
    try {
      target = detect(root, version)
    } catch {}
    plan(Math.max(12000, due()))
  }
  return {
    start,
    confirmReady,
    badge,
    status,
    act,
    stop() {
      disposed = true
      clearTimeout(timer)
      controller?.abort()
    },
  }
}
