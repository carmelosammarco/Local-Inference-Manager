import { readFileSync as read, writeFileSync as write, mkdirSync, rmSync, cpSync } from 'node:fs'
import { posix as path } from 'node:path'
import { base, files, repo, github } from '../map.mjs'
const output = 'src/content/docs/docs/'
const text = (file) => read('../' + file, 'utf8')
const lookup = new Map(Object.entries(files).map(([id, file]) => [file, base + 'docs/' + id + '/']))
const v = (dir) => JSON.parse(text(dir + '/package.json')).version
const plugin = v('plugin'),
  worker = v('worker')
let tag = 'lim-v' + plugin
let assets = [
  'local-inference-manager-' + plugin + '.tgz',
  ...[
    'mac-arm64.dmg',
    'linux-amd64.deb',
    'linux-x86_64.AppImage',
    'windows-x64.exe',
    'windows-x64-portable.zip',
  ].map((end) => 'LIM-Worker-' + worker + '-' + end),
  'SHA256SUMS',
]
if (process.env.LIM_RELEASE === 'latest') {
  const r = await fetch('https://api.github.com/repos/' + repo + '/releases/latest', {
    headers: process.env.GITHUB_TOKEN ? { Authorization: 'Bearer ' + process.env.GITHUB_TOKEN } : {},
  })
  if (!r.ok) throw Error('Release lookup failed ' + r.status)
  const data = await r.json()
  tag = data.tag_name
  if (!/^lim-v\d+\.\d+\.\d+$/.test(tag) || data.draft || data.prerelease) throw Error('Expected a stable LIM release')
  const names = data.assets.filter(a=>a.size>0 && a.state==='uploaded').map((a) => a.name)
  assets = assets.map((a) => {
    const name = names.find(
      (n) => n.replace(/\d+\.\d+\.\d+/, 'VERSION') === a.replace(/\d+\.\d+\.\d+/, 'VERSION'),
    )
    if (!name) throw Error('Missing published package for ' + a)
    return name
  })
}
const version = (name) => name.match(/\d+\.\d+\.\d+/)[0]
write(
  'src/release.json',
  JSON.stringify({
    tag,
    plugin: version(assets[0]),
    worker: version(assets[1]),
    downloads: assets.map((a) => github + '/releases/download/' + tag + '/' + a),
  }),
)
rmSync(output, { recursive: true, force: true })
mkdirSync(output + 'engines', { recursive: true })
rmSync('public/media', { recursive: true, force: true })
for (const name of ['assistant', 'chat', 'expert-memory', 'lib', 'model', 'overview', 'picker', 'rpc', 'worker', 'updates']) {
  cpSync('../docs/assets/screenshots/' + name + '.png', 'public/media/screenshots/' + name + '.png')
}
for (const name of ['cluster', 'request']) {
  cpSync('../docs/assets/diagrams/' + name + '.svg', 'public/media/diagrams/' + name + '.svg')
}
cpSync('../plugin/icon.svg', 'public/icon.svg')
function page(id, title, content) {
  write(
    output + id + '.md',
    '---\ntitle: ' + JSON.stringify(title) + '\n---\n\n' + content.trim() + '\n',
  )
}
page(
  'index',
  'Explore Local Inference Manager',
  `Run a local model in DeepSeek Harness on an Apple silicon Mac. Start with one engine and a model you already have.

## First conversation

1. [Install LIM and connect an engine](${base}docs/installation/).
2. [Find a model and check compatibility](${base}docs/model-library/).
3. [Choose which tools reach the model](${base}docs/communication/).

[Check for plugin updates and recover a previous version](${base}docs/updates/).

## Tune your setup

- [Tune llama.cpp expert memory](${base}docs/engines/llama-cpp/#expert-memory).
- [Compare the nine engines](${base}#engines) by model format and capability.
- [Tune llama.cpp on this Mac](${base}docs/tuning/) and [trace a slow turn](${base}docs/diagnostics/).
- [Check cache evidence](${base}docs/cache-explained/) or [compare capabilities](${base}docs/engine-capabilities/).
- [Understand memory use and cache reuse](${base}docs/performance/).
- [Explore EXO and llama.cpp RPC](${base}docs/distributed-inference/) or [pair a Worker](${base}docs/worker/).

## Find a specific setting

Search by its name or open the [complete plugin reference](${base}docs/plugin/). If the service fails to load, try the [troubleshooting guide](${base}docs/troubleshooting/).

[Download LIM and Worker](${base}#download) · [Project credits](${base}docs/plugin/#credits-and-upstream-projects)`,
)
for (const [id, file] of Object.entries(files)) {
  function url(href) {
    if (href.startsWith(github + '/releases/download/')) {
      const asset = assets.find(
        (a) =>
          a.replace(/\d+\.\d+\.\d+/, 'VERSION') ===
          href
            .split('/')
            .pop()
            .replace(/\d+\.\d+\.\d+/, 'VERSION'),
      )
      if (asset) return github + '/releases/download/' + tag + '/' + asset
    }
    if (href.startsWith(github + '/blob/main/'))
      href = path.relative(path.dirname(file), href.slice(github.length + 11))
    if (href === github + '/tree/main/docs') return base + 'docs/'
    if (href.startsWith('#') || href.startsWith('http')) return href
    const [rel, hash] = href.split('#')
    const target = path.normalize(path.join(path.dirname(file), rel))
    if (target === 'README.md')
      return hash === 'choose-an-engine'
        ? base + '#engines'
        : hash === 'documentation'
          ? base + 'docs/'
          : base
    if (target.startsWith('docs/assets/')) return base + 'media/' + target.slice(12)
    if (lookup.has(target)) return lookup.get(target) + (hash ? '#' + hash : '')
    if (!target.startsWith('.') || target.startsWith('.github/')) return github + '/blob/main/' + target
    throw Error(target)
  }
  const published = version(assets[0])
  const source = text(file)
    .replaceAll(github + '/releases/tag/lim-v' + plugin, github + '/releases/tag/' + tag)
    .replaceAll('local-inference-manager-' + plugin + '.tgz', assets[0])
  const title = source.match(/^# (.+)$/m)[1]
  const body = source
    .slice(source.indexOf('# ' + title) + title.length + 2)
    .replace(/\n---\n+\[All guides\][^\n]*\s*$/, '')
    .replace(/\]\(([^)\s]+)\)/g, (_, href) => '](' + url(href) + ')')
    .replace(/src="([^"]+)"/g, (_, href) => 'loading="lazy" src="' + url(href) + '"')
  const notice = published !== plugin && id !== 'worker'
    ? '**Release status** · Downloads currently serve LIM ' + published + '. This guide describes LIM ' + plugin + '. The updater requires 6.2.1 or later.\n\n'
    : ''
  page(id, title, notice + body)
}
const packages = [
  '@fontsource-variable/inter',
  '@fontsource-variable/space-grotesk',
  '@lucide/astro',
  'astro',
  '@astrojs/starlight',
  'pagefind',
]
write(
  'public/site-notices.txt',
  packages
    .map((name) => name + '\n\n' + read('node_modules/' + name + (name === 'pagefind' ? '/LICENSE/LICENSE' : '/LICENSE'), 'utf8'))
    .join('\n\n'),
)
