import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { parse } from 'parse5'
import { base, files } from '../map.mjs'
import assert from 'node:assert/strict'
const html = new Map(),
  errors = new Set()
function* walk(node) {
  if (node.tagName)
    yield { tag: node.tagName, ...Object.fromEntries(node.attrs.map((a) => [a.name, a.value])) }
  for (const child of node.childNodes || []) yield* walk(child)
}
for (const path of readdirSync('dist', { recursive: true }).filter((s) => s.endsWith('.html'))) {
  const nodes = [...walk(parse(readFileSync('dist/' + path, 'utf8')))]
  html.set(base + path.replace(/index.html$/, ''), nodes)
}
let checks = 0
for (const [url, nodes] of html) {
  if (!nodes.some((e) => e.tag === 'title') || !nodes.some((e) => e.tag === 'html' && e.lang === 'en'))
    errors.add('Missing title or language ' + url)
  for (const node of nodes) {
    if (node.tag === 'img' && node.alt === undefined) errors.add('Missing alternative text on ' + url)
    const raw = node.href || node.src
    if (!raw || /^(https?:|data:|mailto:)/.test(raw)) continue
    const { pathname, hash } = new URL(raw, 'https://local.test' + url)
    checks++
    if (
      !pathname.startsWith(base) ||
      (!html.has(pathname) && !existsSync('dist/' + pathname.slice(base.length)))
    )
      errors.add(url + ' -> ' + raw)
    if (
      hash &&
      html.has(pathname) &&
      !html.get(pathname).some((e) => e.id === decodeURIComponent(hash.slice(1)))
    )
      errors.add(url + ' -> ' + raw)
  }
}
for (const id of Object.keys(files)) assert(html.has(base + 'docs/' + id + '/'), id)
assert(existsSync('dist/pagefind/pagefind.js'))
const home = html.get(base)
assert.equal(home.filter((el) => el['data-engine']).length, 9)
assert.equal(home.filter((el) => el['data-profile']).length, 4)
assert.equal(
  new Set(
    home
      .filter((e) => e.href?.includes('/releases/download/') && !e.href.endsWith('/SHA256SUMS'))
      .map((e) => e.href),
  ).size,
  6,
)
const release=JSON.parse(readFileSync('src/release.json','utf8'))
assert.ok(release.tag==='lim-v'+release.plugin || release.tag==='worker-v'+release.worker)
if (process.env.LIM_RELEASE==='verified') {
  assert.deepEqual(release,JSON.parse(readFileSync('../release-target.json','utf8')))
  assert.equal(release.tag,process.env.EXPECTED_TAG)
}
assert.equal(release.downloads.length,7)
assert.equal(new Set(release.downloads.slice(1,6).map(url=>url.match(/Worker-(\d+\.\d+\.\d+)-/)?.[1])).size,1)
for(const href of release.downloads)assert(home.some(e=>e.href===href),'Missing download '+href)
for(const [url,nodes] of html)for(const e of nodes){
 if(e.href?.includes('/Local-Inference-Manager/releases/download/')&&!release.downloads.includes(e.href))errors.add('Unexpected release asset '+url+' '+e.href)
}
if (errors.size) throw Error([...errors].join('\n'))
console.log(
  html.size +
    ' pages, ' +
    checks +
    ' internal references, search index and six package links verified.',
)
