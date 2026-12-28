import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { Engine } from '../engine.js'

function panel() {
  const e = new Engine({ file: '/nonexistent/file' })
  const x = { id: 'flash', label: 'Flash', path: '/demo', family: 'demo', bytes: 8e10 }
  const snapshot = {
    ...e.view(),
    registered: [{ id: 'flash', contextWindow: 4096 }],
    modelRevision: 8,
    limits: [{ id: 'flash', capacity: 4096, declared: 4096, reserve: 0, source: 'engine', explicit: true }],
    models: [x],
    activePath: x.path,
    id: x.id,
    owned: true,
    metrics: { context: 8192, tierRam: 516, tierDisk: 5160 },
    resources: {
      footprint: 14.2,
      rss: 4,
      pressure: 2,
      readRate: 1842,
      peak: 2100,
      reads: 45,
      compressed: 10,
    },
    mode: { adaptive: true, adaptiveModel: x.id, adaptiveCapacity: 4096, checkpoint: true },
  }
  const state = { snapshot, requests: [] }
  let panel,
    idx = 0,
    tab
  const react = {
    createElement: (tag, props, ...kids) => ({ tag, props, kids }),
    useEffect: () => {},
    useRef: (value) => ({ current: value }),
    useState(value) {
      const i = idx++
      return [
        i === 0 ? snapshot : i === 1 ? state.draft : i === 2 ? state.path || '' : value,
        (v) => {
          if (i === 1) state.draft = v
          if (i === 2) state.path = v
        },
      ]
    },
  }
  const win = {
    confirm: () => state.confirm,
    __ModuleLoader__: {
      load: ({ factory }) =>
        factory(() => react).apply({
          slots: {
            inject: (_, f) => f(),
            register: (info, component) => {
              if (info.name === 'settings.section') panel = component
            },
          },
        }),
    },
  }
  runInNewContext(
    readFileSync(new URL('../client.js', import.meta.url), 'utf8').replace(/\bDashboard,\s*\)/, 'Panel,)'),
    {
      window: win,
      fetch: async (url, opts) => {
        state.requests.push(opts.body ? JSON.parse(opts.body) : null)
        if (state.respond) return { ok: true, json: async () => state.respond(state.requests.at(-1)) }
        return { ok: true, json: async () => snapshot }
      },
    },
  )
  state.render = (name) => {
    idx = 0
    tab = name
    const labels = [],
      files = [],
      buttons = []
    function walk(t) {
      if (Array.isArray(t)) t.forEach(walk)
      else if (typeof t === 'string') labels.push(t)
      else if (t?.tag) {
        if (t.tag === 'input' && t.props?.type === 'file') files.push(t)
        if (t.tag === 'button') buttons.push(t)
        walk(t.kids)
      }
    }
    walk(
      panel({
        tab,
        go: (next) => {
          tab = next
        },
        guard: { current: {} },
      }),
    )
    return { files, buttons, text: labels.join(' ') }
  }
  return state
}
test('panel requires explicit confirmation, exposes only the intended alignment operation', async () => {
  const state = panel()
  const { text, buttons } = state.render('Models')
  assert.match(text, /Local summary ready/)
  const button = buttons.find((b) => String(b.kids[0]).startsWith('Align Models'))
  assert.equal(button.props.disabled, false)
  await button.props.onClick()
  assert.deepEqual(state.requests, [])
  state.confirm = true
  await button.props.onClick()
  assert.deepEqual(state.requests, [
    { op: 'alignContext', modelId: 'flash', previous: 4096, context: 8192, revision: 8, confirm: true },
  ])
  state.snapshot.metrics.context = 4096
  assert.doesNotMatch(state.render('Models').text, /Align Models/)
})
test('performance panel shows projected metrics and pressure warning', () => {
  const state = panel()
  const { text } = state.render('Performance')
  assert.match(text, /SSD reads/)
  assert.match(text, /High pressure/)
  assert.match(text, /90\.9%/)
  assert.match(text, /Compressed/)
  assert.ok(!text.includes('NaN'))
})
test('strategy preview requires explicit save, performance reports only committed savings', async () => {
  const state = panel()
  assert.equal(state.snapshot.cfg.strategy, 'local')
  assert.equal(state.snapshot.cfg.noThinking, true)
  assert.ok(Object.values(state.snapshot.cfg.tools).every((x) => !x))
  const button = (label) => state.render('Assistant').buttons.find((b) => b.kids[0] === label)
  assert.equal(button('Local').props.className, 'primary')
  button('Automatic').props.onClick()
  assert.equal(button('Automatic').props.className, 'primary')
  assert.deepEqual(state.requests, [])
  await button('Save').props.onClick()
  assert.equal(state.requests[0].strategy, 'auto')
  const row = {
    before: 400,
    after: 200,
    method: 'Local',
    status: 'Rejected',
    ms: 4,
    calls: 0,
    model: 'future',
  }
  state.snapshot.mode.compactions = [row]
  assert.doesNotMatch(state.render('Performance').text, /200 · 50%/)
  row.status = 'Applied'
  assert.match(state.render('Performance').text, /200 · 50%/)
})
test('3.0.4 performance panel exposes the number of filtered notices only when present', () => {
  const state = panel()
  const row = {
    before: 460,
    after: 210,
    calls: 0,
    method: 'Local',
    status: 'Applied',
    ms: 4,
    model: 'future',
  }
  state.snapshot.mode.compactions = [row]
  assert.doesNotMatch(state.render('Performance').text, /Computer Use reminders excluded/)
  row.ptcRemoved = 1
  assert.match(state.render('Performance').text, /Computer Use reminder excluded · 1/)
})
test('profile shows KV settings and requires consent before building Metal', async () => {
  const state = panel()
  Object.assign(state.snapshot.models[0], { arch: 'qwen36', canSelectMetal: true })
  state.snapshot.models.push({
    error: 'GGUF da preparare',
    ggufFile: '/raw/c.gguf',
    path: '/raw',
    label: 'Coder',
  })
  const tab = state.render('Models')
  assert.match(tab.text, /Import and sync/)
  tab.buttons.find((b) => b.kids[0] === 'Profile →').props.onClick()
  const profile = state.render('Models')
  assert.match(profile.text, /KV diagnostics/)
  assert.doesNotMatch(profile.text, /Prepare Metal|Recompile Metal/)
  const build = state.render('Installation').buttons.find((b) => b.kids[0] === 'Prepare Metal')
  await build.props.onClick()
  assert.equal(state.requests.length, 0)
  state.confirm = true
  await build.props.onClick()
  assert.equal(state.requests[0].op, 'buildMetal')
  assert.equal(state.requests[0].confirm, true)
  assert.match(state.render('Performance').text, /KV cache test/)
})
test('pending GGUF has one import action and sends source and folder together', async () => {
  const state = panel()
  state.snapshot.models.push({
    error: 'GGUF da preparare',
    ggufFile: '/raw/c.gguf',
    path: '/raw',
    label: 'Coder',
  })
  const tab = state.render('Models')
  assert.match(tab.text, /New GGUF/)
  assert.match(tab.text, /same folder/)
  const buttons = tab.buttons.filter((b) => b.kids[0] === 'Import and sync')
  assert.equal(buttons.length, 1)
  await buttons[0].props.onClick()
  assert.equal(state.requests.length, 1)
  const { op, folder, ggufFile } = state.requests[0]
  assert.deepEqual([op, folder, ggufFile], ['importGGUF', '/raw', '/raw/c.gguf'])
})

test('307 profile choice stays local until save and diagnostics are scoped to active model', async () => {
  const state = panel(),
    s = state.snapshot
  Object.assign(s.models[0], { arch: 'qwen36', canSelectMetal: true, ggufSource: '/demo/model.gguf' })
  Object.assign(s, {
    metalReady: true,
    metal: { copies: 1, bytes: 1024 },
    activeCompute: 2,
    backend: 'CPU',
    lastChat: { input: 100, cached: 82, id: 'other' },
  })
  state
    .render('Models')
    .buttons.find((b) => b.kids[0] === 'Profile →')
    .props.onClick()
  const profile = () => state.render('Models')
  assert.match(profile().text, /Metal compatibility check/)
  assert.doesNotMatch(profile().text, /Recompile Metal|Remove copy/)
  profile()
    .buttons.find((b) => b.props['aria-pressed'] === false && b.kids[0].kids?.[0] === 'Metal GPU')
    .props.onClick()
  assert.equal(state.draft.values.compute, 2)
  assert.equal(state.requests.length, 0)
  const performance = () => state.render('Performance').text
  assert.match(performance(), /The model is using the CPU/)
  assert.match(performance(), /Not measured/)
  s.lastChat.id = s.id
  assert.match(performance(), /82%/)
  s.lastChat.cached = 0
  assert.match(performance(), /0 reused tokens/)
  s.backend = 'Metal initialized'
  assert.match(performance(), /still to be confirmed/)
  s.backend = 'Metal · active graph'
  assert.doesNotMatch(performance(), /still to be confirmed|is using the CPU/)
})
test('307 shared Metal controls require stop and confirmation', async () => {
  const state = panel()
  Object.assign(state.snapshot, { metalReady: true, metal: { copies: 1, bytes: 1674856 } })
  Object.assign(state.snapshot.models[0], { arch: 'qwen36', canSelectMetal: true })
  const remove = () => state.render('Installation').buttons.find((b) => b.kids[0] === 'Remove Metal copy')
  assert.equal(remove().props.disabled, true)
  state.snapshot.owned = false
  assert.equal(remove().props.disabled, false)
  await remove().props.onClick()
  assert.equal(state.requests.length, 0)
  state.confirm = true
  await remove().props.onClick()
  assert.equal(state.requests[0].op, 'removeMetal')
  assert.equal(state.requests[0].confirm, true)
})
test('308 native expert budget remains selected until explicit change and CPU profiles omit it', async () => {
  const state = panel(),
    s = state.snapshot
  Object.assign(s.models[0], { arch: 'qwen36', canSelectMetal: true })
  s.metalReady = true
  s.expertMax = 6144
  s.cfg.profiles['/demo'] = { compute: 2 }
  const render = () => state.render('Models')
  render()
    .buttons.find((b) => b.kids[0] === 'Profile →')
    .props.onClick()
  assert.match(render().text, /Metal expert cache/)
  assert.equal(render().buttons.find((b) => b.kids[0] === 'Native').props['aria-pressed'], true)
  render()
    .buttons.find((b) => b.kids[0] === 'Custom')
    .props.onClick()
  assert.equal(state.draft.values.metalCache, 1)
  render()
    .buttons.find((b) => b.kids[0] === '3 GiB')
    .props.onClick()
  assert.deepEqual(state.requests, [])
  await render()
    .buttons.find((b) => b.kids[0] === 'Save')
    .props.onClick()
  assert.equal(state.requests[0].values.metalCache, 3)
  assert.equal(state.requests[0].values.metalMiB, undefined)
  s.models[0].dense = true
  assert.doesNotMatch(render().text, /Metal expert cache/)
})
test('308 comparison asks for confirmation, binds current ID and offers a stop button', async () => {
  const state = panel(),
    s = state.snapshot
  Object.assign(s.models[0], { arch: 'qwen36', canSelectMetal: true })
  Object.assign(s, {
    expertAllocation: { bytes: 1609408512, slots: 789 },
    activeCompute: 2,
    expertRequested: 0,
  })
  const render = () => state.render('Performance')
  const b = render().buttons.find((b) => b.kids[0] === 'Compare Metal cache')
  assert.match(render().text, /789/)
  await b.props.onClick()
  assert.equal(state.requests.length, 0)
  state.confirm = true
  await b.props.onClick()
  assert.equal(state.requests[0].op, 'compareExperts')
  assert.equal(state.requests[0].modelId, s.id)
  assert.equal(state.requests[0].confirm, true)
  s.expertReport = { active: true, label: 'flash', step: 'Loading', options: [0, 2048], rows: [] }
  assert.match(render().text, /Interrupt comparison/)
  assert.doesNotMatch(render().text, /Compare Metal cache/)
})
test('309 service and model each have an independent export with no full cfg attached', async () => {
  const s = panel()
  for (const kind of ['engine', 'model']) {
    if (kind === 'model')
      s.render('Models')
        .buttons.find((b) => b.kids[0] === 'Profile →')
        .props.onClick()
    const ui = s.render(kind === 'engine' ? 'Service' : 'Models')
    assert.equal(ui.files.length, 1)
    await ui.buttons.find((b) => b.kids[0].startsWith('Export ')).props.onClick()
    assert.deepEqual(s.requests.at(-1), {
      op: 'settingsFile',
      action: 'export',
      kind,
      ...(kind === 'model' ? { path: '/demo' } : {}),
    })
  }
})
test('309 cancel does not commit, confirmed import binds the preview to the current model', async () => {
  const s = panel()
  s.render('Models')
    .buttons.find((b) => b.kids[0] === 'Profile →')
    .props.onClick()
  s.respond = (body) => (body?.action === 'preview' ? { changes: ['RAM'], revision: 'example' } : s.snapshot)
  const select = () =>
    s
      .render('Models')
      .files[0].props.onChange({ target: { files: [{ size: 20, text: async () => '{"kind":"model"}' }] } })
  await select()
  assert.deepEqual(
    s.requests.map((x) => x.action),
    ['preview'],
  )
  s.confirm = true
  await select()
  assert.deepEqual(
    s.requests.map((x) => x?.action),
    ['preview', 'preview', 'import', undefined],
  )
  assert.equal(s.requests[2].revision, 'example')
  assert.equal(s.requests[2].path, '/demo')
})
test('310 embedded MTP appears in profile and benchmark requires consent', async () => {
  const state = panel(),
    s = state.snapshot
  Object.assign(s.models[0], { arch: 'qwen36', dense: true, mtp: { kind: 'embedded' } })
  const view = () => state.render('Performance')
  const b = view().buttons.find((b) => b.kids[0] === 'Compare MTP')
  await b.props.onClick()
  assert.equal(state.requests.length, 0)
  state.confirm = true
  await b.props.onClick()
  assert.equal(state.requests[0].op, 'compareMtp')
  const render = () => state.render('Models')
  render()
    .buttons.find((b) => b.kids[0] === 'Profile →')
    .props.onClick()
  assert.match(render().text, /Built-in MTP/)
  render()
    .buttons.find((b) => b.kids[0]?.kids?.[0] === 'Activate')
    .props.onClick()
  render()
    .buttons.find((b) => b.kids[0] === 'Adaptive')
    .props.onClick()
  assert.equal(state.draft.values.mtpDepth, 0)
})
test('311 shows progress on a slow CPU and keeps cancel available', () => {
  const state = panel()
  state.snapshot.mtpReport = {
    active: true,
    step: '2/2 · With MTP · Measure',
    id: 'flash',
    rows: [],
    progress: { started: Date.now(), characters: 22 },
  }
  const view = state.render('Performance')
  assert.match(view.text, /22 characters received/)
  assert.equal(view.buttons.find((b) => b.kids[0] === 'Interrupt comparison').props.disabled, false)
})
test('311 short and full comparisons submit distinct limits', async () => {
  for (const n of [24, 96]) {
    const state = panel()
    Object.assign(state.snapshot.models[0], { arch: 'qwen36', dense: true, mtp: { kind: 'embedded' } })
    state.confirm = true
    const label = n === 24 ? 'Quick · 24 tokens' : 'Compare MTP'
    await state
      .render('Performance')
      .buttons.find((b) => b.kids[0] === label)
      .props.onClick()
    assert.equal(state.requests[0].tokens, n)
  }
})
test('312 general test uses current model with explicit confirmation', async () => {
  const s = panel()
  s.confirm = true
  await s
    .render('Performance')
    .buttons.find((x) => x.kids[0] === 'Start general test')
    .props.onClick()
  assert.equal(s.requests[0].op, 'tune')
  assert.equal(s.requests[0].modelId, 'flash')
  const x = { name: 'Current', short: { ms: 22 }, long: { rate: 11, ms: 66 }, p: {} }
  s.snapshot.tuning = { id: 'flash', rows: [x], choices: { fast: x, eco: x, balanced: x }, total: 1 }
  const view = s.render('Performance')
  assert.match(view.text, /Only one valid configuration/)
  await view.buttons.find((x) => x.kids[0] === 'Export Performance').props.onClick()
  assert.equal(s.requests.at(-1).strategy, 'fast')
})
test('4.0.10 Colibrì keeps all four groups of controls without nested tab buttons', () => {
  const state = panel()
  state.snapshot.routing = true
  state.snapshot.cfg.multi = true
  const service = state.render('Service')
  for (const label of [
    'Unload model',
    'Reload model',
    'Enable multi-model selection',
    'Export engine',
    'Import engine',
    'Free the RAM later',
    'Streaming timeout',
  ])
    assert.ok(service.text.includes(label), label)
  assert.ok(
    !service.buttons.some((b) => ['Models', 'Assistant', 'Performance', 'Service'].includes(b.kids[0])),
  )
  assert.doesNotMatch(
    service.text,
    /Diagnostics and recovery|Choose models folder|Preload on selection|Load the model at startup/,
  )
  assert.match(state.render('Installation').text, /Restore last profile/)
  assert.equal(state.requests.length, 0)
})
test('4.0.10 unloading a model does not issue a manager shutdown', async () => {
  const state = panel()
  state.snapshot.routing = true
  await state
    .render('Service')
    .buttons.find((b) => b.kids[0] === 'Unload model')
    .props.onClick()
  assert.equal(state.requests.length, 1)
  assert.equal(state.requests[0].op, 'stop')
})
test('411 profile keeps the selected GPU cache visible and separates saved, draft and active compute', () => {
  const state = panel(),
    s = state.snapshot
  Object.assign(s.models[0], { arch: 'qwen36', canSelectMetal: true, mtp: { kind: 'container' } })
  Object.assign(s, { metalReady: true, expertMax: 6144, activeCompute: 1, backend: 'CPU' })
  s.cfg.profiles['/demo'] = { compute: 2, metalCache: 4, ram: 16, mtpMode: 1, kvMode: 1 }
  const render = () => state.render('Models')
  render()
    .buttons.find((b) => b.kids[0] === 'Profile →')
    .props.onClick()
  const choice = (name) => render().buttons.find((b) => b.kids[0] === name || b.kids[0]?.kids?.[0] === name)
  assert.match(render().text, /Saved profile Metal GPU Model RAM 16 GB Metal expert cache 4 GiB/)
  assert.match(render().text, /Active backend CPU/)
  assert.match(render().text, /Multiple prediction/)
  assert.match(render().text, /Conversation memory/)
  assert.equal(choice('4 GiB').props['aria-pressed'], true)
  choice('CPU only').props.onClick()
  assert.equal(choice('4 GiB'), undefined)
  assert.equal(state.draft.values.metalCache, 4)
  choice('Metal GPU').props.onClick()
  assert.equal(choice('4 GiB').props['aria-pressed'], true)
  assert.equal(state.draft.values.mtpMode, 1)
  s.activePath = '/different'
  assert.doesNotMatch(render().text, /Active backend/)
  s.metalReady = false
  assert.ok(choice('Metal GPU').props.disabled)
  s.models[0].metalBuild = true
  assert.ok(!choice('Metal GPU').props.disabled)
  assert.equal(state.requests.length, 0)
})
test('411 other adapters show only applicable compute, KV, MTP and expert settings', () => {
  const state = panel(),
    model = state.snapshot.models[0]
  const render = () => state.render('Models').text
  state
    .render('Models')
    .buttons.find((b) => b.kids[0] === 'Profile →')
    .props.onClick()
  model.arch = 'deepseek_v4'
  assert.match(render(), /Conversation memory/)
  assert.doesNotMatch(render(), /CPU only|Metal GPU|Multiple prediction/)
  model.arch = 'other'
  assert.doesNotMatch(render(), /CPU only|Metal GPU|Conversation memory · KV/)
  Object.assign(model, { arch: 'qwen36', dense: true, mtp: { kind: 'embedded' } })
  assert.match(render(), /CPU only/)
  assert.match(render(), /Multiple prediction/)
  assert.doesNotMatch(render(), /Metal expert cache/)
  state.snapshot.computeOverride = true
  assert.match(render(), /COLI_ENGINE/)
})
test('Metal cache controls respect the current machine, including small hosts', () => {
  for (const [memory, limit, initial] of [[7,1792,512],[8,2048,512],[16,4096,1024],[32,8192,2048]]) {
    const state=panel(), s=state.snapshot
    Object.assign(s.models[0],{arch:'qwen36',canSelectMetal:true})
    Object.assign(s,{metalReady:true,expertMax:limit,hardware:{...s.hardware,memory}})
    s.cfg.profiles['/demo']={compute:2}
    const buttons=()=>state.render('Models').buttons
    buttons().find(b=>b.kids[0]==='Profile →').props.onClick()
    for(const n of [2,3,4]) assert.equal(buttons().some(b=>b.kids[0]===n+' GiB'), n*1024<=limit)
    buttons().find(b=>b.kids[0]==='Custom').props.onClick()
    assert.equal(state.draft.values.metalMiB,initial)
  }
})
