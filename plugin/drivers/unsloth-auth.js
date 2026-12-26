import { randomBytes } from 'node:crypto'
import { join, dirname } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import {
  mkdirSync,
  lstatSync,
  readFileSync,
  writeFileSync,
  renameSync,
  realpathSync,
  symlinkSync,
  existsSync,
} from 'node:fs'

const valid = (key) => typeof key === 'string' && /^sk-unsloth-[A-Za-z0-9._~-]{12,512}$/.test(key)
function vault(r, write = false) {
  const dir = r.privateDir
  if (!dir) throw Error('Unsloth profile not initialized.')
  if (write) mkdirSync(dir, { recursive: true, mode: 0o700 })
  if (existsSync(dir)) {
    const info = lstatSync(dir)
    if (!info.isDirectory() || info.uid !== process.getuid() || info.mode & 0o077)
      throw Error('Check the permissions of the Unsloth private folder.')
  }
  return join(dir, 'credentials.json')
}
function read(r) {
  const f = vault(r)
  if (!existsSync(f)) return {}
  const st = lstatSync(f)
  if (!st.isFile() || st.uid !== process.getuid() || st.mode & 0o077)
    throw Error('Protect the Unsloth file with 600 permissions.')
  try {
    const x = JSON.parse(readFileSync(f, 'utf8'))
    if (!x || typeof x !== 'object' || (x.auto && !valid(x.auto)) || (x.manual && !valid(x.manual)))
      throw Error()
    return x
  } catch {
    throw Error('Unsloth credential file unreadable.')
  }
}
function save(r, x) {
  const f = vault(r, true),
    tmp = f + '.' + randomBytes(12).toString('hex')
  writeFileSync(tmp, JSON.stringify(x), { mode: 0o600, flag: 'wx' })
  renameSync(tmp, f)
}
export function summary(r) {
  try {
    const x = read(r)
    return {
      manual: !!x.manual,
      stored: !!(x.manual || x.auto),
      verified: !!(r.alive && r.verified),
      pending: !!x.revoke,
    }
  } catch {
    return { error: true }
  }
}
export function environment(r) {
  const x = read(r)
  if (x.manual) return {}
  const home = join(r.privateDir, 'studio')
  if (!x.password) {
    x.password = randomBytes(32).toString('hex') + 'Za4!'
    save(r, x)
  }
  mkdirSync(home, { recursive: true, mode: 0o700 })
  const link = join(home, 'unsloth_studio')
  const venv = dirname(dirname(realpathSync(r.exe)))
  if (!existsSync(join(venv, 'pyvenv.cfg'))) throw Error('Choose the unsloth CLI of its Python environment.')
  try {
    symlinkSync(venv, link, 'dir')
  } catch (e) {
    if (e.code !== 'EEXIST' || !lstatSync(link).isSymbolicLink())
      throw Error('Check the connection to the Studio runtime.')
    if (!existsSync(link) || realpathSync(link) !== venv) {
      const temp = link + '.' + randomBytes(8).toString('hex')
      symlinkSync(venv, temp, 'dir')
      renameSync(temp, link)
    }
  }
  return {
    UNSLOTH_STUDIO_HOME: home,
    UNSLOTH_STUDIO_PASSWORD: existsSync(join(home, 'auth', 'auth.db')) ? undefined : x.password,
  }
}
export async function assertOwner(r) {
  if (!r.child?.pid) throw Error('Start Unsloth Studio first.')
  const { stdout } = await promisify(execFile)(
    '/usr/sbin/lsof',
    ['-nP', '-iTCP:' + r.port, '-sTCP:LISTEN', '-Fpn'],
    { timeout: 4000 },
  ).catch(() => ({ stdout: '' }))
  const lines = stdout.trim().split('\n')
  const names = lines.filter((x) => x.startsWith('n'))
  if (
    !r.child ||
    lines.filter((x) => x.startsWith('p')).join() !== 'p' + r.child.pid ||
    !names.includes('n127.0.0.1:' + r.port) ||
    !names.every((x) => ['n127.0.0.1:' + r.port, 'n[::1]:' + r.port].includes(x))
  )
    throw Error('Unsloth port not verified. No credentials sent.')
}
async function authRequest(r, path, body, token, method = body ? 'POST' : 'GET') {
  const res = await fetch('http://127.0.0.1:' + r.port + '/api/' + path, {
    method,
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    headers: { 'content-type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) {
    await res.body?.cancel()
    throw Error('Studio Authentication · HTTP ' + res.status + '. Verify the key and profile.')
  }
  return method === 'DELETE'
    ? res.body?.cancel()
    : res.json().catch(() => {
        throw Error('Invalid Studio response.')
      })
}
async function login(r, x) {
  const data = await authRequest(r, 'auth/login', { username: 'unsloth', password: x.password })
  if (!data.access_token || data.must_change_password)
    throw Error('Studio profile configuration incomplete.')
  return data.access_token
}
function use(r, key) {
  Object.defineProperty(r, 'auth', {
    value: { Authorization: 'Bearer ' + key },
    configurable: true,
    enumerable: false,
  })
  r.verified = true
}
async function verify(r, key) {
  if (!valid(key)) throw Error('Invalid Unsloth key format.')
  const s = await authRequest(r, 'inference/status', null, key)
  if (!Object.hasOwn(s, 'active_model')) throw Error('Service status not recognized.')
}
async function retire(r, x, token) {
  if (!Number.isSafeInteger(x.revoke)) return
  try {
    await authRequest(r, 'auth/api-keys/' + x.revoke, null, token, 'DELETE')
  } catch (e) {
    if (!e.message.includes('HTTP 404'))
      throw Error('New active key. Retry the revocation of the previous one with Verification.')
  }
  delete x.revoke
  save(r, x)
}
export async function authenticate(r, rotate = false) {
  await assertOwner(r)
  const x = read(r)
  let token
  if (x.manual && rotate) throw Error('Manual keys are managed in the Studio.')
  if (x.revoke && !x.manual) {
    token = await login(r, x)
    await retire(r, x, token)
  }
  if (!rotate && (x.manual || x.auto)) {
    const key = x.manual || x.auto
    try {
      await verify(r, key)
      use(r, key)
      return
    } catch (e) {
      r.verified = false
      if (x.manual || !e.message.includes('HTTP 401')) throw e
    }
  }
  token ??= await login(r, x)
  const result = await authRequest(r, 'auth/api-keys', { name: 'Local Inference Manager' }, token)
  const id = result.api_key?.id
  if (!Number.isSafeInteger(id) || !valid(result.key))
    throw Error('Studio did not return a valid key.')
  try {
    await verify(r, result.key)
    if (x.autoId && x.autoId !== id && rotate) x.revoke = x.autoId
    x.auto = result.key
    x.autoId = id
    save(r, x)
  } catch (e) {
    await authRequest(r, 'auth/api-keys/' + id, null, token, 'DELETE').catch(() => {})
    throw e
  }
  use(r, x.auto)
  await retire(r, x, token)
}
export async function manage(r, x) {
  const data = read(r)
  switch (x.action) {
    case 'keyShow': {
      const key = data.manual || data.auto
      if (!valid(key)) throw Error('Start Studio first.')
      return { key }
    }
    case 'keyManual':
    case 'keyAuto':
      if (r.alive) throw Error('Turn off Studio before changing profile.')
      if (x.action === 'keyManual') {
        if (!valid(x.value)) throw Error('Enter a valid sk-unsloth- key.')
        data.manual = x.value
      } else delete data.manual
      save(r, data)
      r.verified = false
      break
    case 'keyRotate':
      if (x.confirm !== true) throw Error('Confirm regeneration.')
      await authenticate(r, true)
      break
    case 'keyCheck':
      await authenticate(r)
      break
    default:
      throw Error('Action not available.')
  }
  return summary(r)
}
