import { readdir, stat, readFile, realpath } from 'node:fs/promises'
import { join, basename, relative, isAbsolute } from 'node:path'
import { homedir } from 'node:os'
import { existsSync } from 'node:fs'
import { hasWeights } from './llamacpp.js'
import { authenticate, environment } from './unsloth-auth.js'

export const definition = {
  name: 'Unsloth Studio',
  exe: 'unsloth',
  provider: 'unsloth-local',
  port: 8888,
  gateway: 8016,
  note: 'Install Unsloth Studio with the unsloth CLI or choose its executable.',
  extra: [join(homedir(), '.unsloth/studio/unsloth_studio/bin')],
  fields: {
    speculative: ['Speculative decoding', ['off', 'mtp', 'ngram', 'mtp+ngram', 'dflash', 'dspark']],
    draft: ['Proposed tokens', 1, 16],
    top_k: ['Top K', 1, 1024],
    min_p: ['Min P', 0, 1, 0.01],
  },
}
export function nativeRoot() {
  return (
    process.env.HF_HUB_CACHE ||
    process.env.HUGGINGFACE_HUB_CACHE ||
    join(
      process.env.HF_HOME || join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'huggingface'),
      'hub',
    )
  )
}
const excluded =
  /(?:^|[-_.\/])(?:mmproj|mtp|vocab|embed(?:ding)?s?|reranker|bge|whisper|dspark|dflash|draft|adapter|tokenizer)(?:[-_.\/]|$)/i
// Inventory uses completed snapshots, keeping distinct quantizations in separate profiles.
export async function catalog(r) {
  const root = r.cfg.root || nativeRoot()
  if (!r.cfg.root && !existsSync(root)) return []
  const out = new Map()
  const base = await realpath(root)
  async function safe(file) {
    const rel = relative(base, await realpath(file))
    return !rel.startsWith('..') && !isAbsolute(rel)
  }
  async function visit(dir, depth, repo = '') {
    const entries = await readdir(dir, { withFileTypes: true })
    const names = entries.map((e) => e.name)
    const label = repo || relative(root, dir) || basename(dir)
    if (names.includes('config.json') && !excluded.test(label)) {
      const weights = names.filter((x) => /^(model|consolidated)(-\d+-of-\d+)?\.safetensors$/i.test(x))
      if (weights.length) {
        try {
          const config = JSON.parse(await readFile(join(dir, 'config.json'), 'utf8'))
          const parts = Number(weights[0].match(/-of-(\d+)/)?.[1] || 1)
          if (
            parts === weights.length &&
            config.model_type &&
            !/classification|embedding/i.test(String(config.architectures)) &&
            (await Promise.all(weights.map((x) => safe(join(dir, x))))).every(Boolean)
          ) {
            const id = label + '/safetensors'
            if (!out.has(id)) out.set(id, { id, label, format: 'safetensors', file: dir })
          }
        } catch {}
      }
    }
    for (const f of entries) {
      const file = join(dir, f.name)
      if (f.name.startsWith('.') || ['blobs', 'refs', '.locks', 'incomplete'].includes(f.name)) continue
      if (f.isDirectory() && depth > 0) {
        if (f.name.startsWith('models--')) {
          const path = join(file, 'snapshots')
          const revisions = await readdir(path).catch(() => [])
          const head = (await readFile(join(file, 'refs/main'), 'utf8').catch(() => '')).trim()
          for (const rev of head && revisions.includes(head) ? [head] : revisions)
            if (/^[a-f0-9]{7,64}$/i.test(rev))
              await visit(join(path, rev), 2, f.name.slice(8).replaceAll('--', '/'))
        } else await visit(file, depth - 1, repo ? repo + '/' + f.name : '')
        continue
      }
      if (!/\.gguf$/i.test(f.name) || excluded.test(f.name) || (!f.isFile() && !f.isSymbolicLink())) continue
      const split = f.name.match(/-(\d{5})-of-(\d{5})\.gguf$/i)
      if (split && (split[1] !== '00001' || +split[2] > 1024)) continue
      try {
        if (!(await safe(file)) || !(await hasWeights(file))) continue
        if (split) {
          let complete = true
          for (let i = 2; i <= +split[2]; i++) {
            const part = join(dir, f.name.replace('-00001-of-', '-' + String(i).padStart(5, '0') + '-of-'))
            if (!(await safe(part)) || !(await hasWeights(part))) {
              complete = false
              break
            }
          }
          if (!complete) continue
        }
        const id = (repo ? repo + '/' + f.name : relative(root, file)).slice(0, -5)
        if (id && !Object.hasOwn(Object.prototype, id) && !out.has(id))
          out.set(id, { id, file, label: f.name, format: 'gguf', bytes: (await stat(file)).size })
      } catch {}
    }
  }
  await visit(root, 3)
  return [...out.values()].sort((a, b) => a.id.localeCompare(b.id))
}
export async function check(r) {
  const help = await r.cli(['studio', '--help'], 15000)
  if (!['--api-only', '--disable-tools', '--host', '--port', '--password'].every((f) => help.includes(f)))
    throw Error('Update the Unsloth Studio CLI to use local APIs without native tools.')
  r.slots = help.includes('--parallel')
  r.noTunnel = help.includes('--no-cloudflare')
}
export async function start(r) {
  r.verified = false
  const env = environment(r)
  const llama = join(homedir(), '.unsloth/llama.cpp')
  const args = ['studio', '--api-only', '--disable-tools', '-H', '127.0.0.1', '-p', String(r.port)]
  if (r.noTunnel) args.push('--no-cloudflare')
  if (r.slots) args.push('--parallel', '1')
  await r.spawn(args, {
    UNSLOTH_STUDIO_PASSWORD: undefined,
    UNSLOTH_API_KEY: undefined,
    UNSLOTH_STUDIO_HOME: undefined,
    STUDIO_HOME: undefined,
    HF_HUB_OFFLINE: '1',
    HF_HUB_DISABLE_TELEMETRY: '1',
    ...(existsSync(llama) ? { UNSLOTH_LLAMA_CPP_PATH: llama } : {}),
    ...env,
  })
  await r.wait('/api/health')
  if (!/^Unsloth/i.test((await r.api('/api/health')).service)) throw Error('Unverified Studio service.')
  await authenticate(r)
}
export async function unload(r) {
  if (!r.instance || !r.alive) return
  const result = await r.api('/api/inference/unload', { model_path: r.instance }, 90000)
  if (result.error || result.status === 'error') throw Error('Studio didn\'t release the model.')
  r.instance = null
  r.id = ''
  r.thinkingControl = null
}
export async function load(r, id) {
  const m = r.models.find((x) => x.id === id)
  if (!m?.file) throw Error('Model not available. Update the Unsloth catalog.')
  const p = r.profile
  const request = { model_path: m.file, max_seq_length: p.ctx }
  if (p.speculative) request.speculative_type = p.speculative
  if (p.draft) request.spec_draft_n_max = p.draft
  const result = await r.api('/api/inference/load', request, 600000).catch((error) => {
    if (!r.verified) throw error
    throw Error(
      'Studio loading failed. Controls format, memory, context and speculative decoding. ' +
        error.message,
    )
  })
  if (!result?.model || result.error || result.status === 'error')
    throw Error('Studio did not confirm the load. Check format and memory.')
  const s = await r.api('/api/inference/status', null, 10000)
  if (!s.active_model && !s.model_identifier) throw Error('Studio does not confirm the active model.')
  // A native HF snapshot reports the public repository in status, whereas
  // load echoes the exact path. Never accept a repository alone as proof of a quant.
  const expected = new Set([m.file, basename(m.file), basename(m.file, '.gguf'), id])
  const repo = m.file.match(/\/models--([^/]+)\/snapshots\/[a-f0-9]{7,64}(?:\/|$)/i)
  if (repo && result.model === m.file) expected.add(repo[1].replaceAll('--', '/'))
  if (!expected.has(result.model) || (result.gguf_variant && s.gguf_variant && result.gguf_variant !== s.gguf_variant))
    throw Error('Studio does not confirm the requested file or quantization.')
  if (s.active_model && !expected.has(s.active_model))
    throw Error('Studio reports a different model from the one loaded.')
  if (result.model_identifier && s.model_identifier && result.model_identifier !== s.model_identifier)
    throw Error('Studio changed model identifier during loading.')
  r.instance = result.model
  r.context = Math.min(p.ctx, s.context_length || s.max_seq_length || p.ctx)
  const fixed =
    s.reasoning_always_on ||
    (s.reasoning_style === 'reasoning_effort' && !s.reasoning_effort_levels?.includes('none'))
  r.thinkingControl = {
    id,
    kind: !s.supports_reasoning ? 'absent' : fixed ? 'fixed' : 'switch',
    style: s.reasoning_style,
  }
}
export function chat(r, b) {
  if (!r.instance || !r.auth?.Authorization) throw Error('Studio model or authentication not available.')
  b.model = r.instance
  b.enable_tools = false
  delete b.enabled_tools
  delete b.chat_template_kwargs
  if (r.thinkingControl?.kind === 'switch') {
    if (r.thinkingControl.style === 'reasoning_effort') {
      if (!r.profile.thinking) b.reasoning_effort = 'none'
    } else b.enable_thinking = !!r.profile.thinking
  }
  for (const key of ['top_k', 'min_p']) if (r.profile[key] != null) b[key] = r.profile[key]
  return { path: '/v1/chat/completions', body: b }
}
