// Explicit, local build. Never run make at startup or inside a model directory.
import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import {
  lstat,
  unlink,
  mkdir,
  mkdtemp,
  copyFile,
  chmod,
  readFile,
  writeFile,
  rename,
  rm,
  readdir,
} from 'node:fs/promises'
import { join, dirname, basename } from 'node:path'
const run = promisify(execFile)
const digest = async (path) =>
  createHash('sha256')
    .update(await readFile(path))
    .digest('hex')
export function metalFolder(e) {
  if (e.metalDir) return e.metalDir
  return join(basename(e.c) === 'c' ? dirname(e.c) : e.c, 'Builds', 'Metal')
}
const cache = metalFolder
export function supported(model) {
  return (
    process.platform === 'darwin' &&
    process.arch === 'arm64' &&
    model?.arch === 'qwen36' &&
    !process.env.COLI_ENGINE
  )
}
export async function buildMetal(e, signal) {
  if (!supported({ arch: 'qwen36' })) throw Error('Required Mac Apple Silicon without override COLI_ENGINE.')
  const dir = cache(e)
  await mkdir(dir, { recursive: true, mode: 0o700 })
  const tmp = await mkdtemp(join(dir, '.build-'))
  try {
    const original = await digest(join(e.c, 'qwen36'))
    for (const entry of await readdir(e.c, { withFileTypes: true })) {
      if (
        entry.isFile() &&
        (/\.(c|m|mm|h|inc|mk|metal)$/.test(entry.name) ||
          entry.name.startsWith('Makefile') ||
          entry.name === 'version.py')
      ) {
        await copyFile(join(e.c, entry.name), join(tmp, entry.name))
      }
    }
    await mkdir(join(tmp, 'metal'))
    await mkdir(join(tmp, 'shaders'))
    await copyFile(join(e.c, 'shaders', 'blockdec_table.h'), join(tmp, 'shaders', 'blockdec_table.h'))
    await copyFile(join(e.c, 'metal', 'qwen36.metal'), join(tmp, 'metal', 'qwen36.metal'))
    await run('/usr/bin/make', ['METAL=1', 'qwen36'], {
      cwd: tmp,
      timeout: 120000,
      signal,
      env: {
        HOME: process.env.HOME,
        PATH: '/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin',
        TMPDIR: process.env.TMPDIR,
      },
    })
    const bin = join(tmp, 'qwen36')
    if (!(await readFile(bin)).includes('[qwen36-metal] graph ready on')) throw Error('Metal graph absent.')
    const sha = await digest(bin)
    await chmod(bin, 0o700)
    await rename(bin, join(dir, 'qwen36-' + sha))
    const manifest = join(tmp, 'active.json')
    await writeFile(manifest, JSON.stringify({ sha, original }), { mode: 0o600 })
    await rename(manifest, join(dir, 'active.json'))
    return true
  } catch (err) {
    if (signal?.aborted) throw err
    throw Error(
      'Metal build failed. Check Colibrì sources, Xcode Command Line Tools and libomp. The original engine is unchanged. ' +
        String(err.stderr || err.message).slice(-320),
    )
  } finally {
    await rm(tmp, { recursive: true, force: true })
  }
}
export async function metalPath(e) {
  try {
    const dir = cache(e)
    if (!(await lstat(dir)).isDirectory()) return
    const { sha, original } = JSON.parse(await readFile(join(dir, 'active.json'), 'utf8'))
    if (!/^[a-f0-9]{64}$/.test(sha) || original !== (await digest(join(e.c, 'qwen36')))) return
    const path = join(dir, 'qwen36-' + sha)
    if ((await lstat(path)).isFile() && sha === (await digest(path))) return path
  } catch {}
}
export async function metalEnv(e, model, profile) {
  if (!supported(model) || !profile?.compute) return {}
  if (model.dense || profile.compute === 1) return { COLI_METAL: '0' }
  if (process.env.COLI_METAL === '0') throw Error('COLI_METAL=0 force the CPU. Choose Original or CPU Only.')
  if (model.metalBuild) return { COLI_METAL: '1' }
  const path = await metalPath(e)
  if (!path) throw Error('Prepare Metal for Installation or choose Original Engine.')
  return { COLI_ENGINE: path, COLI_METAL: '1' }
}

// No subprocesses on refresh. Only count files owned by the private build format.
async function inventory(e) {
  const dir = cache(e)
  const info = await lstat(dir).catch(() => null)
  if (!info?.isDirectory()) return []
  const files = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (!entry.isFile() || !/^qwen36-[a-f0-9]{64}$/.test(entry.name)) continue
    const path = join(dir, entry.name)
    const { size } = await lstat(path)
    if (size > 0 && size <= 64 * 1024 * 1024 && (await digest(path)) === entry.name.slice(7))
      files.push({ path, size })
  }
  return files
}
export async function metalStatus(e) {
  const files = await inventory(e)
  const path = files.length ? await metalPath(e) : null
  return {
    ready: files.some((f) => f.path === path),
    bytes: files.reduce((n, f) => n + f.size, 0),
    copies: files.length,
  }
}
export async function removeMetal(e, confirmed) {
  if (confirmed !== true || e.child || e.running || e.forwarding || e.pending)
    throw Error('Stop the model and confirm the removal of the Metal copy.')
  const files = await inventory(e)
  if (!files.length) throw Error('No verified copies to be removed.')
  const cfg = structuredClone(e.cfg),
    good = structuredClone(e.good)
  for (const p of [...Object.values(cfg.profiles), good?.values])
    if (Number(p?.compute) === 2) delete p.compute
  e.save(cfg, good)
  const manifest = join(cache(e), 'active.json')
  const data = await readFile(manifest, 'utf8')
    .then(JSON.parse)
    .catch(() => null)
  if (data && files.some((f) => f.path === join(cache(e), 'qwen36-' + data.sha))) await unlink(manifest)
  for (const f of files) await unlink(f.path)
}
export function metalVerdict(stdout, stderr) {
  if (!/^GGUF CHECK OK: .*tokenizer ok\s*$/m.test(stdout)) return 'unknown'
  if (/^\[qwen36-metal\] GGUF_CHECK: the Metal graph would run this model\s*$/m.test(stderr))
    return 'compatible'
  if (/no Metal device|init failed/i.test(stderr)) return 'device'
  if (/the Metal graph is off:|prism\.hadamard: .*the CPU/.test(stderr)) return 'cpu'
  return 'unknown'
}
export async function probeMetal(e, m, signal) {
  if (!m?.ggufSource || m.error || !supported(m))
    throw Error('Verification available for GGUF connected to the qwen36 engine.')
  const env = await metalEnv(e, m, { compute: 2 })
  const bin = env.COLI_ENGINE || join(e.c, 'qwen36')
  if (!(await readFile(bin)).includes('GGUF_CHECK: the Metal graph would run this model')) return 'unknown'
  try {
    const meta = JSON.parse(await readFile(join(m.path, 'gguf.json'), 'utf8'))
    const weight = await lstat(m.ggufSource)
    if (
      !weight.isFile() ||
      meta.mode !== 'link' ||
      meta.parts !== 1 ||
      meta.gguf !== m.ggufSource ||
      meta.size !== weight.size
    )
      throw Error('GGUF changed')
    const { stdout, stderr } = await run(bin, [], {
      cwd: e.c,
      timeout: 20000,
      signal,
      env: { ...process.env, ...env, SNAP: m.path, GGUF_CHECK: '1' },
    })
    return metalVerdict(stdout, stderr)
  } catch (err) {
    if (signal.aborted) throw err
    throw Error('Verification not completed. Check the GGUF and update the catalog.')
  }
}
