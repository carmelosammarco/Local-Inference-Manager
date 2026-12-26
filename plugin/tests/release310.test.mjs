import { test } from 'node:test'
import assert from 'node:assert/strict'
import { args, validated } from '../engine.js'
import { mtpEnv, observeMtp, compareMtp } from '../mtp.js'
import { exported, planImport } from '../profiles.js'
const m = { id: 'tiny', path: '/demo', arch: 'qwen36', dense: true, mtp: { kind: 'embedded' } }
const p = { mtpMode: 1, mtpDepth: 0 }
const cfg = { selected: m.path, profiles: { '/demo': p } }
test('MTP stays local to compatible profiles and out of CLI flags', () => {
  assert.deepEqual(mtpEnv(m, {}, {}), {})
  assert.deepEqual(mtpEnv(m, p, { Q36_MTP: '0' }), {})
  assert.deepEqual(mtpEnv(m, p, {}), { Q36_MTP: '1', QWEN36_MTP: '1', Q36_MTP_DRAFTS: 'auto' })
  assert.equal(mtpEnv(m, { mtpMode: 2 }, {}).QWEN36_MTP, '0')
  assert.equal(
    args('/engine', cfg).some((k) => String(k).includes('mtp')),
    false,
  )
  for (const x of [{ mtpDepth: 3 }, { ...p, mtpDepth: 8 }, { ...p, compute: 2 }, { ...p, 'kv-slots': 2 }])
    assert.throws(() => validated(m, x))
  for (const x of [
    { ...m, arch: 'other' },
    { ...m, mtp: { kind: 'unlinked' } },
  ])
    assert.throws(() => validated(x, p))
  assert.doesNotThrow(() =>
    validated({ ...m, dense: false, mtp: { kind: 'container' } }, { compute: 2, mtpMode: 1 }),
  )
})
test('MTP profile round trip including zero adaptive depth', () => {
  const doc = exported(cfg, [m], 'model', m.path)
  const result = planImport({ profiles: {} }, [m], { kind: 'model', path: m.path, doc }, validated)
  assert.deepEqual(result.next.profiles, cfg.profiles)
})
const log =
  '[qwen36 mtp] turn 72: 1.20 tokens/forward (80 forwards per 96 tokens) | acceptance 50.0% (16/32 drafts) | gate open'
test('loading is not a measured acceptance rate', () => {
  const e = { mtp: {} }
  observeMtp(e, "[mtp] the checkpoint's head: a dense MLP 17408 wide")
  assert.equal(e.mtp.loaded, true)
  observeMtp(e, log.replace('16/32', '33/32'))
  assert.equal(e.mtp.last, undefined)
  observeMtp(e, log)
  assert.deepEqual(e.mtp.last, { tokens: 96, accepted: 16, drafts: 32 })
  observeMtp(e, '[mtp] Q36_MTP=1: the head stays off')
  assert.equal(e.mtp.last, undefined)
})
const body = { modelId: m.id, confirm: true }
function engine() {
  return {
    cfg,
    running: cfg,
    id: m.id,
    child: {},
    models: [m],
    async stop() {
      this.child = null
    },
    async start(c) {
      this.running = c
      this.child = {}
      this.mtp = { mode: c.profiles[m.path].mtpMode }
    },
  }
}
test('two trials, restore original profile and require comparable output', async () => {
  for (const same of [true, false]) {
    const e = engine()
    await compareMtp(
      e,
      body,
      new AbortController().signal,
      async (e, s, i, n) => {
        const on = e.mtp.mode === 1
        if (on && n === 96) observeMtp(e, log)
        return { input: 22, hash: same ? 'same' : String(on), ms: on ? 75 : 100 }
      },
      () => 1,
    )
    assert.equal(e.running, cfg)
    assert.equal(e.mtpReport.restored, true)
    assert.equal(e.mtpReport.saving, same ? 25 : undefined)
  }
})
test('high pressure stops trial without heavy reload', async () => {
  const e = engine()
  let probes = 0
  await assert.rejects(
    compareMtp(
      e,
      body,
      new AbortController().signal,
      async () => {},
      () => (++probes === 1 ? 1 : 2),
    ),
    /pressure/,
  )
  assert.equal(e.child, null)
  assert.equal(e.held, true)
  assert.equal(e.mtpReport.paused, true)
})
test('cancellation restores profile', async () => {
  const e = engine(),
    c = new AbortController()
  await compareMtp(
    e,
    body,
    c.signal,
    async () => c.abort(),
    () => 1,
  )
  assert.equal(e.running, cfg)
  assert.equal(e.mtpReport.restored, true)
  assert.equal(e.mtpReport.interrupted, true)
})
test('311 only extends short trial timeouts for the selected dense model', async () => {
  const { trialTimeout } = await import('../experts.js')
  const e = engine()
  assert.equal(trialTimeout(e, 96), 600000)
  e.models = [
    { ...m, dense: false },
    { ...m, path: '/second' },
  ]
  assert.equal(trialTimeout(e, 96), 120000)
  assert.equal(trialTimeout(e, 256), 600000)
})
test('311 timeout restores model, clears live progress and explains interruption', async () => {
  const e = engine()
  await assert.rejects(
    compareMtp(
      e,
      body,
      new AbortController().signal,
      async (e, s, i, n, progress) => {
        if (n === 96) {
          assert.equal(progress.characters, 0)
          throw new DOMException('timeout', 'TimeoutError')
        }
      },
      () => 1,
    ),
    /Comparison timed out/,
  )
  assert.equal(e.mtpReport.progress, undefined)
  assert.equal(e.mtpReport.restored, true)
})
test('311 short comparison only accepts fixed lengths and ignores warm-up', async () => {
  const e = engine(),
    signal = new AbortController().signal
  await assert.rejects(compareMtp(e, { ...body, tokens: 9999 }, signal), /24 or 96/)
  const seen = []
  await compareMtp(
    e,
    { ...body, tokens: 24 },
    signal,
    async (e, s, i, n, progress) => {
      seen.push(n)
      if (progress) {
        progress.characters = 9
        if (e.mtp.mode === 1) observeMtp(e, log.replace('96 tokens', '23 tokens'))
      }
      return { ms: 250, hash: 'identical', input: 60 }
    },
    () => 1,
  )
  assert.deepEqual(seen, [10, 24, 10, 24])
  assert.equal(e.mtpReport.tokens, 24)
  assert.equal(e.mtpReport.saving, 0)
})
