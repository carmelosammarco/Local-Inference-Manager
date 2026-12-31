// Runs from a private copy outside node_modules after Harness exits.
import { readFileSync, writeFileSync, renameSync, existsSync, unlinkSync, statSync, rmSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { spawn, execFileSync } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'

export const name = '@local/local-inference-manager'
export const versionPattern = /^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/
export const hash = (data) => createHash('sha256').update(data).digest('hex')
export const json = (file) => JSON.parse(readFileSync(file, 'utf8'))
export function atomic(file, data) {
  const tmp = file + '.' + randomUUID()
  writeFileSync(tmp, data, { mode: 0o600, flag: 'wx' })
  renameSync(tmp, file)
}
export function archiveInfo(file, version) {
  const tar = (args) =>
    execFileSync('/usr/bin/tar', args, {
      encoding: 'utf8',
      timeout: 12000,
      maxBuffer: 2 ** 20,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { PATH: '/usr/bin:/bin', LC_ALL: 'C' },
    })
  const paths = tar(['-tzf', file]).trim().split('\n')
  const listing = tar(['-tvzf', file]).trim().split('\n')
  if (
    listing.length !== paths.length ||
    listing.some((x) => !/^[-d]/.test(x)) ||
    paths.some((x) => !/^package\/[\w./@+-]*$/.test(x) || x.split('/').includes('..')) ||
    new Set(paths).size !== paths.length ||
    !['index.js', 'client.js', 'package.json', 'cordis.patch.yml'].every((x) =>
      paths.includes('package/' + x),
    )
  )
    throw Error('Invalid plugin archive.')
  const pkg = JSON.parse(tar(['-xOzf', file, 'package/package.json']))
  if (
    pkg.name !== name ||
    !versionPattern.test(version) ||
    pkg.version !== version ||
    pkg.dsh?.bundle?.patch !== './cordis.patch.yml' ||
    pkg.type !== 'module' ||
    pkg.exports?.['.'] !== './index.js' ||
    pkg.exports?.['./client'] !== './client.js' ||
    [
      'scripts',
      'dependencies',
      'optionalDependencies',
      'peerDependencies',
      'bundledDependencies',
      'bundleDependencies',
      'engines',
      'os',
      'cpu',
    ].some((key) => pkg[key] && Object.keys(pkg[key]).length)
  )
    throw Error('This package needs manual review in Harness.')
  return pkg
}
export function profileInfo(root, version) {
  const profile = resolve(root, '../../..')
  if (
    join(profile, 'node_modules', name) !== root ||
    basename(dirname(profile)) !== 'profiles' ||
    !/^[a-zA-Z0-9][\w.-]*$/.test(basename(profile))
  )
    throw Error('Unrecognized profile.')
  const manifest = json(join(profile, 'package.json'))
  const pkg = json(join(root, 'package.json'))
  if (
    pkg.name !== name ||
    pkg.version !== version ||
    !manifest.dependencies?.[name]?.startsWith('file:') ||
    manifest.dsh?.profile?.bundles?.filter((b) => b === name).length !== 1
  )
    throw Error('Check the installed profile.')
  return profile
}
export function fingerprint(profile) {
  return ['package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', 'cordis.patch.yml']
    .map((f) => {
      const p = join(profile, f)
      return existsSync(p) ? hash(readFileSync(p)) : '-'
    })
    .join(':')
}
export function install({ root, cli, previous, next, backup, pkg, original }, run = execFileSync) {
  const profile = profileInfo(root, previous)
  if (original !== fingerprint(profile)) throw Error('Profile changed before installation.')
  for (const [item, version] of [
    [backup, previous],
    [pkg, next],
  ]) {
    if (hash(readFileSync(item.file)) !== item.digest) throw Error('Archive changed before installation.')
    archiveInfo(item.file, version)
  }
  const add = (file, v) => {
    run(cli, ['plugin', '--profile', basename(profile), 'add', file, '--offline', '--ignore-scripts'], {
      cwd: dirname(file),
      timeout: 120000,
      stdio: 'ignore',
      env: {
        HOME: process.env.HOME,
        USER: process.env.USER,
        PATH: '/usr/bin:/bin:/usr/sbin:/sbin',
        DSH_HOME: resolve(profile, '../..'),
        CI: 'true',
        COPYFILE_DISABLE: '1',
      },
    })
    profileInfo(root, v)
    for (const entry of ['index.js', 'client.js', 'cordis.patch.yml']) {
      const bytes = execFileSync('/usr/bin/tar', ['-xOzf', file, 'package/' + entry], {
        maxBuffer: 8 * 2 ** 20,
        timeout: 10000,
      })
      if (!bytes.equals(readFileSync(join(root, entry)))) throw Error('Installed file mismatch.')
    }
  }
  try {
    add(pkg.file, next)
    return 'installed'
  } catch {
    try {
      add(backup.file, previous)
      return 'restored'
    } catch {
      return 'manual'
    }
  }
}
function alive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    return e.code !== 'ESRCH'
  }
}
// macOS can run the app and Desktop Host from the same executable.
export function snapshot() {
  const lines = execFileSync('/bin/ps', ['-axo', 'pid=,ppid=,comm='], {
    encoding: 'utf8',
    timeout: 5000,
    maxBuffer: 8 * 1024 * 1024,
  })
  return lines.split('\n').flatMap((line) => {
    const m = line.trim().match(/^(\d+)\s+(\d+)\s+(.+)$/)
    return m ? [{ pid: +m[1], parent: +m[2], path: m[3] }] : []
  })
}
export function desktopTree(rows, host, caller) {
  const parents = new Map(rows.map((r) => [r.pid, r.parent]))
  const ids = new Set(rows.filter((r) => r.path === host).map((r) => r.pid))
  function owner(pid) {
    const seen = new Set()
    let main
    while (pid > 1 && !seen.has(pid)) {
      seen.add(pid)
      if (ids.has(pid)) main = pid
      pid = parents.get(pid)
    }
    return main
  }
  const main = owner(caller)
  if (!main || [...ids].some((pid) => owner(pid) !== main))
    throw Error('Cannot identify a single Harness session.')
  return { main, pids: [...new Set([main, ...ids, caller])] }
}
export function requestQuit(job) {
  // A synchronous, PID-addressed quit event lets macOS report user cancellation.
  const script = `ObjC.import('AppKit')
    const pid = ${Number(job.main)}
    const app = $.NSRunningApplication.runningApplicationWithProcessIdentifier(pid)
    if (!app || ObjC.unwrap(app.executableURL.path) !== ${JSON.stringify(job.app + '/Contents/MacOS/DeepSeek Harness')})
      throw Error('Session changed')
    const ae = $.NSAppleEventDescriptor
    const event = ae.appleEventWithEventClassEventIDTargetDescriptorReturnIDTransactionID(
      0x61657674, 0x71756974, ae.descriptorWithProcessIdentifier(pid), -1, 0)
    const err = Ref()
    const reply = event.sendEventWithOptionsTimeoutError(3, 40, err)
    const code = Number(err[0]?.code) || Number(reply.paramDescriptorForKeyword(0x6572726e).int32Value)
    String(code)`
  const code = execFileSync('/usr/bin/osascript', ['-l', 'JavaScript', '-e', script], {
    timeout: 45000,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
  if (code === '-128') return 'cancelled'
  if (code === '-1743') return 'permission'
  if (code !== '0' && !(['-600', '-609'].includes(code) && !alive(job.main))) return 'declined'
  return 'accepted'
}
export function discard(job, dir) {
  const folder = dirname(job.pkg?.file || '.')
  if (dirname(folder) !== dir || !/^release-[a-zA-Z0-9]{6}$/.test(basename(folder))) return
  // Only discard the uninstalled job. Installed archives can be referenced by Harness.
  try {
    rmSync(folder, { recursive: true, force: true })
  } catch {}
}
// Also runs inside macOS JavaScript for Automation. Keep independent of Node.
export function launchPolicy(io) {
  let attempts = 0
  let observed = false
  let since = 0
  const started = io.now()
  const finish = (status) => ({ status, attempts })
  while (io.parentAlive()) {
    if (io.now() - started >= 10000) return finish('helper-timeout')
    io.wait(200)
  }
  io.wait(600)
  const ready = io.now()
  while (io.now() - ready < 30000) {
    if (!io.current()) return finish('superseded')
    const state = io.state()
    if (state === 'ready') return finish('verified')
    if (state === 'starting') observed = true
    if (state === 'absent' && !observed && attempts < 2 && (!attempts || io.now() - since >= 10000)) {
      attempts++
      since = io.now()
      io.launch()
    }
    if (!observed && attempts === 2 && io.now() - since >= 10000) break
    io.wait(400)
  }
  return finish(observed ? 'unverified' : 'failed')
}

// LaunchServices may route open back to a running Electron helper. This
// short-lived observer has a different executable and no Electron environment.
function macObserver(policy, args) {
  ObjC.import('AppKit')
  ObjC.bindFunction('getppid', ['int', []])
  const [app, dir, id, parent] = args
  const path = dir + '/result.json'
  const read = () =>
    JSON.parse(
      ObjC.unwrap($.NSString.stringWithContentsOfFileEncodingError(path, $.NSUTF8StringEncoding, null)),
    )
  const current = () => {
    try {
      return read().id === id && !$.NSFileManager.defaultManager.fileExistsAtPath(dir + '/pending.json')
    } catch (_) {
      return false
    }
  }
  const io = {
    parentAlive: () => $.getppid() === Number(parent),
    now: () => Date.now(),
    current,
    wait: (ms) => {
      $.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(ms / 1000))
    },
    state: () => {
      const apps = $.NSWorkspace.sharedWorkspace.runningApplications
      for (let i = 0; i < apps.count; i++) {
        const a = apps.objectAtIndex(i)
        if (!a.terminated && ObjC.unwrap(a.executableURL.path) === app + '/Contents/MacOS/DeepSeek Harness')
          return a.finishedLaunching ? 'ready' : 'starting'
      }
      return 'absent'
    },
    launch: () => {
      // Never use -n: an already launching instance must be reused.
      try {
        $.NSTask.launchedTaskWithLaunchPathArguments('/usr/bin/open', $([app]))
      } catch (_) {}
    },
  }
  let outcome
  try {
    outcome = policy(io)
  } catch (_) {
    outcome = { status: 'unverified' }
  }
  if (current()) {
    const data = JSON.stringify({ id, status: outcome.status, attempts: outcome.attempts })
    $(data).writeToFileAtomicallyEncodingError(dir + '/reopen.json', true, $.NSUTF8StringEncoding, null)
  }
}
export async function reopenDesktop(app, dir, id) {
  const script =
    'function run(args){return (' + macObserver.toString() + ')(' + launchPolicy.toString() + ',args)}'
  const observer = spawn(
    '/usr/bin/osascript',
    ['-l', 'JavaScript', '-e', script, app, dir, id, String(process.pid)],
    {
      detached: true,
      stdio: 'ignore',
      cwd: dir,
      env: { HOME: process.env.HOME, USER: process.env.USER, PATH: '/usr/bin:/bin:/usr/sbin:/sbin' },
    },
  )
  await once(observer, 'spawn')
  observer.unref()
}

export async function afterQuit(dir, job, reopen = true, hooks = {}) {
  const pending = join(dir, 'pending.json')
  const current = () => existsSync(pending) && json(pending).id === job.id
  const pause = hooks.sleep || sleep
  const running = () => job.pids.some(hooks.alive || alive)
  const host = job.app + '/Contents/MacOS/DeepSeek Harness'
  const rows = hooks.snapshot || snapshot
  let result = 'expired'
  try {
    if (job.main && current() && Date.now() < job.until) {
      await pause(900)
      if (!current()) return
      if (!(hooks.alive || alive)(job.main)) result = 'cancelled'
      else if (Date.now() < job.until) {
        const session = rows().filter((r) => r.pid !== process.pid)
        const fresh = desktopTree(session, host, job.main)
        if (fresh.main !== job.main) throw Error('Session changed.')
        job.pids = [...new Set([...job.pids, ...fresh.pids])]
        if (!current()) return
        try {
          const outcome = (hooks.quit || requestQuit)(job)
          if (outcome !== 'accepted') result = outcome || 'declined'
        } catch {
          result = 'declined'
        }
      }
    }
    while (result === 'expired' && Date.now() < job.until) {
      if (!current()) return
      if (!running()) {
        const clear = () => !job.app || !rows().some((r) => r.pid !== process.pid && r.path === host)
        if (!clear()) {
          result = 'reopened'
          break
        }
        await pause(500)
        if (!current()) return
        if (Date.now() >= job.until) break
        if (running() || !clear()) {
          result = 'reopened'
          break
        }
        result = (hooks.install || install)(job)
        break
      }
      await pause(500)
    }
  } catch (e) {
    result = /archive|package/i.test(e.message)
      ? 'integrity'
      : /profile/i.test(e.message)
        ? 'changed'
        : 'process'
  }
  if (!current()) return
  const receipt = {
    id: job.id,
    result,
    version: job.next,
    ...(result === 'manual' ? { backup: job.backup.file } : {}),
  }
  if (result === 'installed' && job.pkg && job.backup) {
    try {
      atomic(join(dirname(job.pkg.file),'lim-installed.json'), JSON.stringify({
        id:job.id,time:Date.now(),profile:profileInfo(job.root,job.next),
        files:[{version:job.previous,digest:job.backup.digest},{version:job.next,digest:job.pkg.digest}]
      }))
    } catch {} // Untagged history is always kept.
  }
  const file = join(dir, 'result.json')
  atomic(file, JSON.stringify(receipt))
  unlinkSync(pending)
  if (!['installed', 'restored', 'manual'].includes(result)) discard(job, dir)
  if (reopen && ['installed', 'restored', 'manual', 'changed', 'integrity'].includes(result)) {
    try {
      if (hooks.open) await hooks.open()
      else await reopenDesktop(job.app, dir, job.id)
    } catch {
      atomic(file, JSON.stringify({ ...receipt, reopenFailed: true }))
    }
  }
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url) &&
  process.argv[2] === '--after-quit'
) {
  const dir = dirname(fileURLToPath(import.meta.url))
  const job = json(join(dir, 'pending.json'))
  if (job.id === process.argv[3] && statSync(dir).uid === process.getuid())
    await afterQuit(dir, job, job.reopen !== false)
}
