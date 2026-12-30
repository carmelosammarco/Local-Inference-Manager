import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { candidate, newer, updater, verified, latest } from '../updates.js'
import { hash, install, archiveInfo } from '../update-install.mjs'
import { execFileSync } from 'node:child_process'
const repo = 'https://github.com/carmelosammarco/Local-Inference-Manager/releases/download/'
const data = Buffer.from('fixture')
function release(v = '6.2.2') {
  const tag = 'lim-v' + v
  const tgz = 'local-inference-manager-' + v + '.tgz'
  const asset = (name, b) => ({
    name,
    browser_download_url: repo + tag + '/' + name,
    state: 'uploaded',
    size: b.length,
    digest: 'sha256:' + hash(b),
  })
  return {
    tag_name: tag,
    published_at: '2026-01-01',
    draft: false,
    prerelease: false,
    body: 'Changes',
    assets: [asset(tgz, data), asset('SHA256SUMS', Buffer.from(hash(data) + '  ./' + tgz + '\n'))],
  }
}
function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'lim-updates-'))
  const env = { r: release(), now: Date.now(), count: 0, queued: 0 }
  const fetcher = async (url) => {
    env.count++
    if (env.offline) throw Error('offline')
    if (url.includes('api.github.com')) return Response.json(env.r)
    if (url.endsWith('SUMS')) return new Response(hash(data) + '  ./' + env.r.assets[0].name + '\n')
    return new Response(env.bytes || data)
  }
  function make() {
    const u = updater({
      dir,
      version: '6.2.1',
      fetcher,
      now: () => env.now,
      busy: () => env.busy,
      detect: () => ({}),
      queue: async () => env.queued++,
    })
    u.start()
    t.after(() => u.stop())
    return u
  }
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return { env, make, dir, u: make() }
}
test('stable versions compare numerically and exclude invalid tags', () => {
  for (const a of ['6.2.1', '6.2.0', '6.2.2-beta', '6.02.2', '6.2.x', '../7.0.0'])
    assert.equal(newer(a, '6.2.1'), false)
  assert.ok(newer('6.10.0', '6.9.9'))
  for (const diff of [
    { draft: true },
    { prerelease: true },
    { published_at: null },
    { tag_name: 'worker-v9.0.0' },
    { tag_name: 'other' },
  ])
    assert.equal(candidate({ ...release(), ...diff }), null)
})
test('worker-only latest release resolves the stable plugin independently', async () => {
  const worker = { ...release(), tag_name: 'worker-v2.0.0' }
  const a = await latest(undefined, async (url) =>
    Response.json(
      url.endsWith('latest') ? worker : [worker, { ...release(), draft: true }, release('6.2.1')],
    ),
  )
  assert.equal(a.version, '6.2.1')
})
test('invalid origin, missing checksums, oversized packages and duplicate assets are rejected', () => {
  for (const mutate of [
    (r) => r.assets.pop(),
    (r) => r.assets.push(r.assets[0]),
    (r) => (r.assets[0].size = 99e6),
    (r) => (r.assets[0].digest = null),
    (r) => (r.assets[0].browser_download_url = 'https://example.org/evil.tgz'),
  ]) {
    const r = release()
    mutate(r)
    assert.throws(() => candidate(r))
  }
})
test('unsafe redirect and truncated response never reach installation', async () => {
  const c = candidate(release())
  for (const res of [
    Response.redirect('https://example.org/a'),
    new Response('short'),
    new Response('x'.repeat(999)),
    new Response('', { status: 404 }),
  ])
    await assert.rejects(verified(c, undefined, async () => res))
})
test('mismatched checksum list rejected even when its GitHub digest matches', async () => {
  const c = candidate(release())
  const bytes = Buffer.from('0'.repeat(64) + '  ./local-inference-manager-6.2.2.tgz\n')
  c.sums.digest = hash(bytes)
  await assert.rejects(
    verified(c, undefined, async () => new Response(bytes)),
    /Checksum/,
  )
})
test('skip survives relaunch and only suppresses that version', async (t) => {
  const { env, u, make } = setup(t)
  assert.ok((await u.act('check')).notify)
  assert.equal(env.queued, 0)
  await u.act('skip', '6.2.2')
  const second = make()
  assert.equal(second.status().notify, false)
  assert.ok(second.status().skip)
  env.r = release('6.3.0')
  assert.ok((await second.act('check')).notify)
})
test('reminders expire after 24 hours and can be restored early', async (t) => {
  const { env, u } = setup(t)
  await u.act('check')
  assert.equal((await u.act('later', '6.2.2')).notify, false)
  env.now += 86400000
  assert.ok(u.status().notify)
  await u.act('skip', '6.2.2')
  assert.ok((await u.act('undo', '6.2.2')).notify)
})
test('disabled automatic checks persist, manual checks work offline and recover', async (t) => {
  const { env, u, make } = setup(t)
  await u.act('auto', false)
  assert.equal(make().status().auto, false)
  env.offline = true
  assert.ok((await u.act('check')).fault)
  env.offline = false
  env.r = release('6.2.1')
  assert.equal((await u.act('check')).notify, false)
  env.r = release('6.2.0')
  assert.equal((await u.act('check')).notify, false)
})
test('concurrent checks and active requests cannot stage updates', async (t) => {
  const { u, env } = setup(t)
  env.busy = true
  await assert.rejects(u.act('check'))
  assert.equal(env.count, 0)
  env.busy = false
  const first = u.act('check')
  await assert.rejects(u.act('check'))
  await first
  env.busy = true
  await assert.rejects(u.act('install', '6.2.2'))
  assert.equal(env.queued, 0)
})
test('explicit consent binds to the displayed release, rejects tampering', async (t) => {
  const { env, u } = setup(t)
  await u.act('check')
  await assert.rejects(u.act('install', '8.0.0'))
  env.bytes = Buffer.from('tamper!')
  assert.ok((await u.act('install', '6.2.2')).fault)
  env.bytes = null
  env.r = release('6.3.0')
  assert.ok((await u.act('install', '6.2.2')).fault)
  assert.equal(env.queued, 0)
  await u.act('install', '6.3.0')
  assert.equal(env.queued, 1)
})
test('profile identity checked before invoking CLI', () => {
  assert.throws(() => install({ root: '/tmp/wrong', previous: '6.2.1' }), /profile/)
})
test('reject malformed archives, dependencies, foreign identity and version', (t) => {
  const { dir } = setup(t),
    root = join(dir, 'package')
  mkdirSync(root)
  for (const f of ['client.js', 'index.js', 'cordis.patch.yml']) writeFileSync(join(root, f), '')
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)))
  for (const diff of [
    { name: 'other' },
    { version: '0.0.1' },
    { scripts: { install: 'test' } },
    { dependencies: { foo: '*' } },
    {},
  ]) {
    writeFileSync(join(root, 'package.json'), JSON.stringify({ ...pkg, ...diff }))
    const tgz = join(dir, 'test.tgz')
    execFileSync('tar', ['-czf', tgz, '-C', dir, 'package'], {
      env: { ...process.env, COPYFILE_DISABLE: '1' },
    })
    if (Object.keys(diff).length) assert.throws(() => archiveInfo(tgz, pkg.version))
    else assert.equal(archiveInfo(tgz, pkg.version).name, pkg.name)
  }
})
test('daily checks wait for idle, respect opt-out and never auto-install', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { env, u } = setup(t)
  const tick = async (ms) => {
    env.now += ms
    t.mock.timers.tick(ms)
    await new Promise((r) => setImmediate(r))
  }
  env.busy = true
  await tick(12000)
  assert.equal(env.count, 0)
  env.busy = false
  await tick(60000)
  assert.ok(u.status().notify)
  assert.equal(env.count, 1)
  await tick(86399999)
  assert.equal(env.count, 1)
  await tick(1)
  assert.equal(env.count, 2)
  await u.act('auto', false)
  await tick(86400000)
  assert.equal(env.count, 2)
  assert.equal(env.queued, 0)
})
test('manual-only profile, pending cancellation and expired helper recovery', async (t) => {
  const { dir, u, env } = setup(t)
  const pending = join(dir, 'pending.json')
  writeFileSync(pending, JSON.stringify({ id: 'testing', until: env.now + 30000 }))
  assert.ok(u.status().scheduled)
  assert.equal((await u.act('cancel')).scheduled, false)
  writeFileSync(pending, JSON.stringify({ id: 'testing', until: env.now - 1 }))
  assert.equal(u.status().result, 'expired')
  assert.equal((await u.act('dismiss')).result, undefined)
  const manual = updater({
    dir,
    version: '6.2.1',
    busy: () => false,
    detect() {
      throw Error('linked')
    },
    fetcher: async () => Response.json(release()),
  })
  manual.start()
  t.after(() => manual.stop())
  assert.equal((await manual.act('check')).manual, true)
  await assert.rejects(manual.act('install', '6.2.2'))
})

import { desktopTree, afterQuit } from '../update-install.mjs'
import { existsSync } from 'node:fs'
const app = '/Test/DeepSeek Harness.app'
const host = app + '/Contents/MacOS/DeepSeek Harness'
const processes = [
  { pid: 1001, parent: 1, path: host },
  { pid: 1002, parent: 1001, path: host },
  { pid: 1003, parent: 1002, path: '/other' },
  { pid: 1004, parent: 1003, path: host },
]
test('Desktop Host and app form one tree even with intermediate processes', () => {
  assert.deepEqual(desktopTree(processes, host, 1002), { main: 1001, pids: [1001, 1002, 1004] })
  assert.equal(desktopTree(processes, host, 1003).main, 1001)
  assert.equal(desktopTree(processes.slice(0, 1), host, 1001).main, 1001)
})
test('unrelated sessions, missing host or unrecognized caller block restart', () => {
  assert.throws(() => desktopTree([...processes, { pid: 1005, parent: 1, path: host }], host, 1002))
  assert.throws(() => desktopTree([], host, 1002))
  assert.throws(() => desktopTree(processes, host, 9999))
})
function session(t) {
  const { dir } = setup(t)
  const pending = join(dir, 'pending.json'),
    receipt = join(dir, 'result.json')
  const folder = join(dir, 'release-123456')
  mkdirSync(folder)
  const job = {
    id: 'test',
    main: 1001,
    pids: [1001, 1002],
    app,
    until: Date.now() + 60000,
    next: '6.2.2',
    pkg: { file: join(folder, 'new.tgz') },
    backup: { file: join(folder, 'old.tgz') },
  }
  writeFileSync(pending, JSON.stringify(job))
  let active = processes
  const calls = []
  let waits = 0
  const hooks = {
    snapshot: () => active,
    alive: (pid) => active.some((r) => r.pid === pid),
    sleep: async () => {
      if (++waits > 10) throw Error('unexpected wait')
    },
    quit: () => {
      calls.push('quit')
      active = []
      return 'accepted'
    },
    install: () => {
      calls.push('install')
      return 'installed'
    },
    open: () => calls.push('open'),
  }
  return {
    dir,
    job,
    pending,
    folder,
    hooks,
    calls,
    set: (rows) => (active = rows),
    run: async () => {
      await afterQuit(dir, job, true, hooks)
      assert.equal(existsSync(pending), false)
      return existsSync(receipt) ? JSON.parse(readFileSync(receipt)).result : null
    },
  }
}
for (const outcome of ['cancelled', 'declined', 'permission']) {
  test(outcome + ' quit removes the staged update; a later quit cannot install', async (t) => {
    const f = session(t)
    f.hooks.quit = () => outcome
    assert.equal(await f.run(), outcome)
    assert.equal(existsSync(f.folder), false)
    f.set([])
    await f.run()
    assert.deepEqual(f.calls, [])
  })
}
test('cancel before quit prevents any macOS request', async (t) => {
  const f = session(t)
  f.hooks.sleep = async () => rmSync(f.pending, { force: true })
  assert.equal(await f.run(), null)
  assert.deepEqual(f.calls, [])
})
test('wait for late Desktop Host exit, then install and reopen exactly once', async (t) => {
  const f = session(t)
  let waited = false
  f.hooks.quit = () => {
    f.set(processes.slice(-1))
    return 'accepted'
  }
  f.hooks.sleep = async (ms) => {
    if (ms === 500 && !waited) {
      waited = true
      f.set([])
    }
  }
  assert.equal(await f.run(), 'installed')
  assert.ok(waited)
  assert.deepEqual(f.calls, ['install', 'open'])
})
test('relaunch before commit never replaces a running plugin', async (t) => {
  const f = session(t)
  f.hooks.quit = () => {
    f.set([{ pid: 12345, parent: 1, path: host }])
    return 'accepted'
  }
  assert.equal(await f.run(), 'reopened')
  assert.deepEqual(f.calls, [])
})
test('shutdown timeout expires rather than installing on a later quit', async (t) => {
  const f = session(t)
  f.hooks.quit = () => {
    f.job.until = 0
    return 'accepted'
  }
  assert.equal(await f.run(), 'expired')
  assert.deepEqual(f.calls, [])
})
test('installation failure restores and reopens when recovery succeeds', async (t) => {
  const f = session(t)
  f.hooks.install = () => 'restored'
  assert.equal(await f.run(), 'restored')
  assert.deepEqual(f.calls, ['quit', 'open'])
})

import { launchPolicy } from '../update-install.mjs'
function simulateLaunch(state, options = {}) {
  let ms = 0
  const launches = []
  const outcome = launchPolicy({
    parentAlive: () => ms < (options.parent ?? 500),
    now: () => ms,
    wait: (duration) => {
      ms += duration
    },
    current: () => ms < (options.expire ?? Infinity),
    state: () => state(ms, launches.length),
    launch: () => launches.push(ms),
  })
  return { ...outcome, launches }
}
test('observer waits for Electron exit before asking macOS to launch', () => {
  const r = simulateLaunch((ms, n) => (n ? 'ready' : 'absent'))
  assert.equal(r.status, 'verified')
  assert.deepEqual(r.launches, [1200])
  assert.equal(simulateLaunch(() => 'absent', { parent: 20000 }).status, 'helper-timeout')
})
test('silent first launch failure causes exactly one retry', () => {
  const r = simulateLaunch((ms, n) => (n === 2 ? 'ready' : 'absent'))
  assert.equal(r.status, 'verified')
  assert.deepEqual(r.launches, [1200, 11200])
  const failed = simulateLaunch(() => 'absent')
  assert.equal(failed.status, 'failed')
  assert.equal(failed.attempts, 2)
})
test('a slow or manually opened app never receives a second request', () => {
  assert.equal(simulateLaunch(() => 'ready').attempts, 0)
  const r = simulateLaunch((ms, n) => (!n ? 'absent' : ms < 20000 ? 'starting' : 'ready'))
  assert.equal(r.status, 'verified')
  assert.equal(r.attempts, 1)
  assert.equal(simulateLaunch((ms) => (ms < 3000 ? 'starting' : 'absent')).attempts, 0)
  assert.equal(simulateLaunch(() => 'starting').status, 'unverified')
})
test('superseding the receipt suppresses later launch requests', () => {
  const r = simulateLaunch(() => 'absent', { expire: 5000 })
  assert.equal(r.status, 'superseded')
  assert.equal(r.attempts, 1)
})
test('a stale restart report cannot mark another installation as failed', (t) => {
  const { dir, u } = setup(t)
  writeFileSync(
    join(dir, 'result.json'),
    JSON.stringify({ result: 'installed', version: '6.2.1', id: 'current' }),
  )
  const file = join(dir, 'reopen.json')
  writeFileSync(file, JSON.stringify({ id: 'older', status: 'failed' }))
  assert.equal(u.status().reopenFailed, false)
  writeFileSync(file, JSON.stringify({ id: 'current', status: 'failed' }))
  assert.equal(u.status().reopenFailed, true)
  assert.equal(u.status().result, 'installed')
})
