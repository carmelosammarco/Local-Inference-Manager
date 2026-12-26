import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import { writeFile } from 'node:fs/promises'
import { randomUUID, createHash } from 'node:crypto'

const format = 'colibri-settings/1'
const switches = [
  'noThinking',
  'essential',
  'cacheAffinity',
  'leanTools',
  'retryFence',
  'compactRuntime',
  'compactSelections',
  'adaptiveRetry',
  'dynamicBudget',
  'autoContinue',
  'continuity',
  'preselect',
  'multi',
  'sync',
  'auto',
  'recovery',
  'chooseLater',
]
const check = (ok, message = 'Invalid format or configuration values.') => {
  if (!ok) throw Error(message)
}
function exact(o, keys) {
  check(
    o &&
      typeof o === 'object' &&
      !Array.isArray(o) &&
      Object.keys(o).length === keys.length &&
      keys.every((k) => Object.hasOwn(o, k)),
  )
}
function identity(model) {
  return {
    folder: basename(model.path),
    native: model.nativeId || model.id,
    arch: model.arch ?? null,
    bytes: model.bytes ?? null,
  }
}
function target(models, path) {
  const m = models.find((x) => x.path === path && !x.error)
  check(m, 'Missing model. Update the catalog and reopen the profile.')
  return m
}
const sig = (o) => createHash('sha256').update(JSON.stringify(o)).digest('hex')
export function exported(cfg, models, kind, path) {
  if (kind === 'engine') {
    const settings = Object.fromEntries(switches.map((k) => [k, cfg[k] === true]))
    return {
      format,
      kind,
      settings: {
        ...settings,
        root: cfg.root,
        selected: cfg.selected ? basename(cfg.selected) : '',
        strategy: cfg.strategy,
        idle: cfg.idle,
        tools: { ...cfg.tools },
      },
    }
  }
  check(kind === 'model', 'Select engine or model.')
  const m = target(models, path)
  return {
    format,
    kind,
    model: identity(m),
    settings: { ...cfg.profiles[path] },
    effort: cfg.efforts?.[path] || '',
  }
}
export async function download(doc, strategy) {
  const name =
    doc.kind === 'engine' ? 'engine' : doc.model.folder.replace(/[^A-Za-z0-9._-]/g, '-').slice(0, 80)
  const file = join(
    homedir(),
    'Downloads',
    'Colibri-' +
      name +
      (['eco', 'balanced', 'fast'].includes(strategy) ? '-' + strategy : '') +
      '-' +
      new Date().toISOString().slice(0, 10) +
      '-' +
      randomUUID().slice(0, 8) +
      '.json',
  )
  await writeFile(file, JSON.stringify(doc, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
  return file
}
const labels = {
  mtpMode: 'MTP prediction',
  mtpDepth: 'Depth MTP',
  ctx: 'Context',
  ram: 'RAM',
  kvTrace: 'Advanced diagnostics',
  kvMode: 'KV memory',
  metalCache: 'Metal cache',
  metalMiB: 'Custom cache (MiB)',
  compute: 'Processing',
  idle: 'Pause (minutes)',
  noThinking: 'Disable reasoning',
  strategy: 'Compaction',
  effort: 'Reasoning',
  auto: 'Preload',
  selected: 'Default model',
  temp: 'Temperature',
  recovery: 'Restoring',
  sync: 'Syncing',
  multi: 'Model change',
  preselect: 'Preselection',
  cacheAffinity: 'KV affinity',
  essential: 'Essential mode',
  autoContinue: 'Automatic continuation',
  dynamicBudget: 'Dynamic budget',
}
function display(k, v) {
  if (typeof v === 'boolean') return v ? 'Yes' : 'No'
  if (v == null || v === '') return 'Auto'
  if (k === 'mtpMode') return ['Automatic', 'Activate', 'Disabled'][v]
  if (k === 'mtpDepth' && v === 0) return 'Adaptive'
  if (k === 'compute') return ['Original', 'CPU', 'Metal'][v]
  if (k === 'kvMode') return ['Native', 'Optimized', 'Custom'][v]
  if (k === 'metalCache') return ['Native', 'Custom', '2 GiB', '3 GiB', '4 GiB'][v]
  return v
}
function changes(a, b) {
  const list = []
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (k === 'tools') {
      list.push(...changes(a.tools, b.tools).map((x) => 'tools.' + x))
      continue
    }
    if (a[k] !== b[k])
      list.push(
        (Object.hasOwn(labels, k) ? labels[k] : k) + '   ' + display(k, a[k]) + ' → ' + display(k, b[k]),
      )
  }
  return list
}
// An import can replace exactly one scope. Never merge unchecked input into cfg.
export function planImport(cfg, models, body, validate) {
  const { kind, path, doc } = body
  const prior = exported(cfg, models, kind, path)
  exact(doc, Object.keys(prior))
  check(
    doc.kind === kind && doc.format === format,
    'The file does not match the chosen configuration type.',
  )
  const s = doc.settings
  let next, list
  if (kind === 'engine') {
    exact(s, Object.keys(prior.settings))
    check(
      s.root === cfg.root,
      'The model folder is different. Verify and save it to Install before importing.',
    )
    check(
      switches.every((k) => typeof s[k] === 'boolean') &&
        ['local', 'auto', 'native'].includes(s.strategy) &&
        [0, 5, 15, 30, 60].includes(s.idle),
    )
    exact(s.tools, Object.keys(cfg.tools))
    check(Object.values(s.tools).every((x) => typeof x === 'boolean'))
    check(typeof s.selected === 'string')
    const selected = s.selected ? models.find((m) => !m.error && basename(m.path) === s.selected)?.path : ''
    check(selected !== undefined, 'Default model missing. Update the catalog before importing.')
    next = { ...cfg, ...s, selected }
    list = changes(prior.settings, s)
  } else {
    exact(doc.model, Object.keys(prior.model))
    check(
      Object.keys(prior.model).every((k) => prior.model[k] === doc.model[k]),
      'The file belongs to another model or a different version of the weights.',
    )
    check(s && typeof s === 'object' && !Array.isArray(s) && Object.values(s).every(Number.isFinite))
    const m = target(models, path),
      values = validate(m, s)
    check(
      typeof doc.effort === 'string' && (!doc.effort || m.efforts?.includes(doc.effort)),
      'Incompatible level of reasoning.',
    )
    const efforts = { ...cfg.efforts }
    if (doc.effort) efforts[path] = doc.effort
    else delete efforts[path]
    next = { ...cfg, profiles: { ...cfg.profiles, [path]: values }, efforts }
    list = changes({ ...prior.settings, effort: prior.effort }, { ...values, effort: doc.effort })
  }
  return {
    next,
    preview: { changes: list, revision: sig([prior, doc]), trace: kind === 'model' && s.kvTrace === 1 },
  }
}
