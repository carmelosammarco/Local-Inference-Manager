import { createHash } from 'node:crypto'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { chmod, mkdir, mkdtemp, cp, rm, readFile, writeFile, lstat, readdir, realpath } from 'node:fs/promises'
import { join, basename, dirname, resolve, isAbsolute, relative } from 'node:path'
import { cpus } from 'node:os'
import { available, folder, findExe } from '../runtime.js'
const jobs = Math.max(1, Math.min(6, Math.floor(cpus().length / 2)))
function check(value, msg) {
  if (!value) throw Error(msg)
}
const envPath = '/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin'
export async function exoTools(dir,signal,base,install=false,allowMissing=false){
  const tools=join(base,'Tools')
  const home=process.env.HOME
  const versions=join(home,'.nvm/versions/node')
  const paths=[join(tools,'cargo/bin'),join(home,'.local/bin'),join(home,'.cargo/bin'),envPath,
    ...(await readdir(versions).catch(()=>[])).sort().reverse().map(v=>join(versions,v,'bin'))]
  const env={PATH:paths.join(':'),CARGO_BUILD_JOBS:String(Math.min(jobs,4))}
  const rust={CARGO_HOME:join(tools,'cargo'),RUSTUP_HOME:join(tools,'rust')}
  if(existsSync(join(tools,'cargo/bin/cargo')))Object.assign(env,rust)
  for(const name of ['uv','node','npm','cargo','rustc']){
    if(name==='cargo'&&allowMissing&&!await run('cargo',['--version'],dir,signal,env,12000).catch(()=>''))return null
    if(name==='cargo'&&install&&!await run('cargo',['--version'],dir,signal,env,12000).catch(()=>'')){
      await mkdir(tools,{recursive:true,mode:0o700})
      const url='https://static.rust-lang.org/rustup/dist/aarch64-apple-darwin/rustup-init'
      const get=async path=>{
        const res=await fetch(path,{signal:AbortSignal.any([signal||new AbortController().signal,AbortSignal.timeout(120000)])})
        check(res.ok,'Rust download failed.')
        return res
      }
      const hash=(await (await get(url+'.sha256')).text()).trim().split(/\s+/)[0]
      const bytes=Buffer.from(await (await get(url)).arrayBuffer())
      check(createHash('sha256').update(bytes).digest('hex')===hash,'Rust verification failed.')
      const tmp=await mkdtemp(join(tools,'init-'))
      try{
        const file=join(tmp,'rustup-init')
        await writeFile(file,bytes,{mode:0o700,flag:'wx'})
        Object.assign(env,rust)
        await run(file,['-y','--profile','minimal','--no-modify-path'],dir,signal,env)
      }finally{await rm(tmp,{recursive:true,force:true})}
    }
    try{await run(name,['--version'],dir,signal,env,12000)}
    catch{signal?.throwIfAborted();throw Error('Missing '+name+'. Install uv, Rust via rustup and Node.js with npm.')}
  }
  return env
}
export function run(file, args, cwd, signal, env = {}, timeout = 900000) {
  signal?.throwIfAborted()
  return new Promise((ok, fail) => {
    const child = spawn(file, args, {
      cwd,
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        PATH: envPath,
        HOME: process.env.HOME,
        TMPDIR: process.env.TMPDIR,
        LANG: 'en_US.UTF-8',
        GIT_TERMINAL_PROMPT: '0',
        PIP_DISABLE_PIP_VERSION_CHECK: '1',
        PIP_NO_INPUT: '1',
        PYTHONDONTWRITEBYTECODE: '1',
        CMAKE_BUILD_PARALLEL_LEVEL: String(jobs),
        ...env,
      },
    })
    let log = '',
      stopped = false,
      force
    const capture = (x) => {
      log = (log + x.toString()).slice(-4000)
    }
    child.stdout.on('data', capture)
    child.stderr.on('data', capture)
    function stop() {
      if (stopped || !child.pid) return
      stopped = true
      try {
        process.kill(-child.pid, 'SIGTERM')
      } catch {}
      force = setTimeout(() => {
        try {
          process.kill(-child.pid, 'SIGKILL')
        } catch {}
      }, 3500)
    }
    const timer = setTimeout(stop, timeout)
    signal?.addEventListener('abort', stop, { once: true })
    child.once('error', () => fail(Error('Missing ' + basename(file) + '. Check the requirements.')))
    child.once('close', (code) => {
      clearTimeout(timer)
      clearTimeout(force)
      signal?.removeEventListener('abort', stop)
      if (stopped)
        return fail(Error(signal?.aborted ? 'Preparation canceled.' : 'Preparation time exhausted.'))
      if (code === 0) return ok(log.trim())
      fail(Error(basename(file) + ' · ' + log.replace(/https?:\/\/\S+/g, '[URL]').slice(-260)))
    })
  })
}
export function sourceRoot(k, path) {
  check(['colibri', 'llamacpp', 'omlx', 'exo','splash'].includes(k), 'Folder version not available.')
  check(typeof path === 'string' && isAbsolute(path) && folder(path), 'Choose the source folder.')
  const dir =
    k === 'colibri' && basename(path) === 'c' && existsSync(join(path, 'coli'))
      ? dirname(path)
      : resolve(path)
  const files = {
    colibri: ['c/Makefile', 'c/coli', 'c/family_registry.py'],
    llamacpp: ['CMakeLists.txt', 'ggml/CMakeLists.txt', 'tools/server'],
    exo: ['uv.lock','pyproject.toml','src/exo/main.py','dashboard/package-lock.json'],
    splash: ['Makefile','splash','install/local.py','install/requirements.txt','server/server.py'],
    omlx: ['Makefile', 'pyproject.toml', 'omlx/cli.py'],
  }[k]
  for (const name of files) check(existsSync(join(dir, name)), 'Incomplete sources. Missing ' + name)
  return dir
}
export async function pythonFor(k, x, signal) {
  const paths = x.python
    ? [x.python].filter(available)
    : [
        ...new Set(
          [
            x.python,
            ...[...(k==='splash'?['python3.14']:[]),'python3.13', 'python3.12', 'python3.11', 'python3'].map((exe) => findExe({ exe })),
            '/usr/bin/python3',
          ].filter(available),
        ),
      ]
  if(k==='splash'&&!x.python){
    const uv=findExe({exe:'uv'})
    if(uv)for(const v of ['3.13','3.12','3.14']){
      const py=await run(uv,['python','find','--offline',v],'/',signal,{},7000).catch(()=>'')
      if(available(py)){paths.push(py);break}
    }
  }
  for (const path of paths) {
    const v = await run(
      path,
      ['-IB', '-c', 'import sys;print(sys.version_info.minor if sys.version_info.major==3 else 0)'],
      '/',
      signal,
      {},
      7000,
    ).catch(() => '')
    if (k==='splash'?+v>=12&&+v<=14:k === 'omlx' ? +v >= 11 && +v <= 13 : +v >= 10) return path
  }
  throw Error(k==='splash'?'Install Python 3.12–3.14 or select its executable.':k === 'omlx' ? 'You need Python 3.11, 3.12 or 3.13.' : 'You need Python 3.10 or later.')
}
const familyTargets = `import sys,json,pathlib
sys.path.insert(0,sys.argv[1])
import family_registry as registry
if sys.argv[3]=='complete':
 families=list(registry.all_families() if hasattr(registry,'all_families') else registry.FAMILIES)
else:
 families=[]
 for folder in pathlib.Path(sys.argv[2]).iterdir():
  if folder.name.startswith('.') or folder.is_symlink() or not folder.is_dir():continue
  if not any((folder/f).is_file() for f in ('config.json','.colibri-download.json','gguf.json','model_index.json','rl_agent_config.json')):continue
  try:families.append(registry.resolve_model(str(folder)).descriptor)
  except (Exception,SystemExit):continue
rows=sorted(set((d.build_target,d.engine_artifact) for d in families if d.build_target and d.engine_artifact))
pathlib.Path(sys.argv[4]).write_text(json.dumps(rows))`

export function buildPlan(rows) {
  check(Array.isArray(rows) && rows.length, 'No family recognized. Add a model in LLMs or choose Complete.')
  const names = new Map()
  for (const pair of rows) {
    check(Array.isArray(pair) && pair.length === 2 && pair.every(s =>
      typeof s === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/.test(s) && s!=='coli'),
      'Invalid build name Colibrì.')
    const [target,artifact] = pair
    check(!names.has(artifact)||names.get(artifact)===target,'Ambiguous Colibrì register.')
    names.set(artifact,target)
  }
  return [...names].map(([artifact,target])=>({artifact,target}))
}
async function compileFamilies(c, python, x, stage, signal) {
  const scope=x.selective===true?'selective':'complete'
  stage('Colibrì · reading of families')
  const plan=join(dirname(c),'lim-plan.json')
  await run(python,['-IB','-c',familyTargets,c,x.root,scope,plan],c,signal)
  const rows=buildPlan(JSON.parse(await readFile(plan,'utf8')))
  // Discard any inherited artifacts in the private copy before checking the build.
  for(const {artifact} of rows)await rm(join(c,artifact),{force:true})
  const targets=[...new Set(rows.map(r=>r.target))]
  stage('Colibrì · build '+(scope==='complete'?'full':'selective')+' · '+rows.length+' executables')
  await run('/usr/bin/make',['-B','-j'+Math.min(jobs,4),x.basic?'METAL=0':'METAL=1',...targets],c,signal)
  stage('Colibrì · verification of executables')
  const metal=[]
  for(const {artifact} of rows){
    signal?.throwIfAborted()
    const file=join(c,artifact)
    check(available(file)&&(await lstat(file)).isFile(),'Incomplete build. Missing '+artifact+'.')
    const data=await readFile(file)
    check(data.length>0,'Empty executable · '+artifact)
    if(data.includes('MTLCreateSystemDefaultDevice'))metal.push(artifact)
  }
  return {scope,executables:rows.map(r=>r.artifact),metal}
}
// Use the enclosing engine for managed revisions, including pre-4.9.1 paths.
export function managedHome(dir){
  if(!dir||!isAbsolute(dir))return
  const path=resolve(dir), parent=dirname(path)
  let home
  if(basename(path)==='Sources')home=parent
  else if(basename(parent)==='Versions'&&basename(dirname(parent))==='Sources')home=resolve(parent,'../..')
  else if(basename(parent)==='Sources'&&basename(dirname(parent))==='Builds')home=resolve(parent,'../..')
  if(home&&['llama.cpp','colibri','omlx','exo','splash'].includes(basename(home))&&
      (existsSync(join(path,'.lim-source.json'))||folder(join(home,'Builds'))&&(folder(join(home,'LLMs'))||folder(join(home,'Cache')))))return home
}
export async function buildDestination(dir, storage, models) {
  const base = await realpath(dir)
  const target = storage ? await realpath(storage) : join(managedHome(base)||base, 'Builds')
  const inside = (a, b) => a === b || a.startsWith(b + '/')
  check(
    !inside(target, base) || inside(target, join(base, 'Builds')),
    'Within the project, select Builds or a subfolder of Builds.',
  )
  check(!inside(target, await realpath(models)), 'Choose a destination outside the model library.')
  if (!storage && existsSync(target))
    check(!(await lstat(target)).isSymbolicLink(), 'Choose the real Builds destination.')
  return target
}
export async function buildSource(k, x, storage, stage, signal) {
  const dir = sourceRoot(k, x.exe)
  check(process.platform === 'darwin' && process.arch === 'arm64', 'Mac Apple Silicon required.')
  check(folder(x.root), 'Choose the model library first.')
  storage = await buildDestination(dir, storage, x.root)
  stage('Requirements control')
  await run('/usr/bin/xcrun', ['--find', 'clang'], dir, signal).catch(() => {
    throw Error('Install Xcode Command Line Tools.')
  })
  const cmake = k === 'llamacpp' && findExe({ exe: 'cmake' })
  const python = cmake ? null : await pythonFor(k, x, signal)
  const metal =
    k === 'omlx' && !!(await run('/usr/bin/xcrun', ['metal', '--version'], dir, signal).catch(() => ''))
  if (k === 'omlx' && !metal && !x.basic)
    throw Error(
      'Metal Toolchain is missing. In Terminal run xcodebuild -downloadComponent MetalToolchain or choose No custom kernels.',
    )
  await mkdir(storage, { recursive: true, mode: 0o700 })
  const out = await mkdtemp(join(storage, k + '-'))
  let families
  let exe = '',
    detail = ''
  const src = join(out, 'src')
  try {
    stage('Private copy of the sources')
    if (k !== 'llamacpp') {
      const from = k === 'colibri' ? join(dir, 'c') : dir
      const modelDir = await realpath(x.root)
      const dest = k === 'colibri' ? join(src, 'c') : src
      await mkdir(dest, { recursive: true })
      for (const entry of await readdir(from)) {
        if (entry.toLowerCase() === 'builds'||(entry==='Versions'&&basename(from)==='Sources'&&managedHome(from))) continue
        await cp(join(from, entry), join(dest, entry), {
          recursive: true,
          filter: async (p) => {
            signal?.throwIfAborted()
            if (resolve(p) === resolve(x.root) || resolve(p) === modelDir) return false
            const n = basename(p)
            if(k==='exo'&&['target','Cache','Tools','Node','.svelte-kit'].includes(n))return false
            if (dirname(p) === from && ['models', 'LLMs', 'weights', 'checkpoints'].includes(n)) return false
            if (
              [
                '.git',
                '.venv',
                'venv',
                '__pycache__',
                'node_modules',
                'build',
                'dist',
                '.cache',
                '.env',
              ].includes(n) ||
              /\.(o|pyc|dylib|so|gguf|safetensors|ggml|a|log)$/.test(n)
            )
              return false
            const info = await lstat(p)
            if (info.isSymbolicLink() || (!info.isDirectory() && !info.isFile())) return false
            if (info.isFile() && info.size > 64 * 1024 * 1024) return false
            return true
          },
        })
      }
    }
    const venv = join(out, 'env')
    const bin = join(venv, 'bin')
    const py = join(bin, 'python3')
    if (k === 'llamacpp') {
      let tool = cmake
      if (!tool) {
        stage('CMake · private environment')
        await run(python, ['-Im', 'venv', venv], out, signal)
        await run(py, ['-Im', 'pip', 'install', '--only-binary=:all:', 'cmake>=3.28,<5'], out, signal)
        tool = join(bin, 'cmake')
      }
      const build = join(out, 'build')
      stage('llama.cpp · Metal configuration')
      await run(
        tool,
        [
          '-S',
          dir,
          '-B',
          build,
          '-DCMAKE_BUILD_TYPE=Release',
          ...(process.platform==='darwin'?['-DCMAKE_BUILD_WITH_INSTALL_RPATH=ON','-DCMAKE_INSTALL_RPATH=@loader_path']:[]),
          '-DGGML_NATIVE=ON', '-DGGML_RPC=ON', '-DGGML_RPC_RDMA=OFF',
          '-DGGML_METAL=ON',
          '-DGGML_ACCELERATE=ON',
          '-DLLAMA_BUILD_UI=OFF',
          '-DLLAMA_BUILD_TESTS=OFF',
          '-DLLAMA_BUILD_EXAMPLES=OFF',
          '-DLLAMA_BUILD_SERVER=ON',
          '-DLLAMA_BUILD_TOOLS=ON',
        ],
        out,
        signal,
      )
      stage('llama.cpp · llama-server build')
      await run(
        tool,
        ['--build', build, '--config', 'Release', '--target', 'llama-server', 'ggml-rpc-server', '--parallel', String(jobs)],
        out,
        signal,
      )
      exe = join(build, 'bin', 'llama-server')
      check(available(join(build,'bin','ggml-rpc-server')),'RPC server is missing. Update llama.cpp sources.')
      const header=await readFile(join(dir,'ggml/include/ggml-rpc.h'),'utf8')
      const protocol=['MAJOR','MINOR','PATCH'].map(n=>header.match(new RegExp('RPC_PROTO_'+n+'_VERSION +([0-9]+)'))?.[1])
      check(protocol.every(Boolean),'Unknown RPC protocol. Check the source revision.')
      await writeFile(join(build,'bin','lim-rpc-version'),protocol.join('.'))
      detail = 'Release · Metal · Accelerate · RPC '+protocol.join('.')
    } else if(k==='exo'){
      const base=basename(storage)==='Builds'?dirname(storage):out
      stage('EXO · check tools and Rust')
      const env=await exoTools(src,signal,base,x.privateRust===true)
      Object.assign(env,{CARGO_HOME:join(base,'Tools/cargo'),UV_CACHE_DIR:join(base,'Cache/uv'),UV_PYTHON_INSTALL_DIR:join(base,'Tools/python'),npm_config_cache:join(base,'Cache/npm')})
      const dash=join(src,'dashboard')
      stage('EXO · local dashboard')
      await run('npm',['ci','--no-fund','--no-audit'],dash,signal,env)
      await run('npm',['run','build'],dash,signal,env)
      check(existsSync(join(dash,'build/index.html')),'EXO dashboard not found.')
      stage('EXO · Rust and MLX in private environment')
      await run('uv',['sync','--frozen','--extra','mlx','--no-dev'],src,signal,env,3600000)
      exe=join(src,'.venv/bin/exo')
      detail='EXO · MLX · dashboard'
    } else if(k==='splash'){
      stage('Splash · Metal toolchain')
      await run('/usr/bin/make',['platform-check'],src,signal)
      await run('/usr/bin/xcrun',['metal','--version'],src,signal)
      stage('Splash · building native Metal kernels')
      await run('/usr/bin/make',['-j'+jobs],src,signal,{},1800000)
      stage('Splash · private Python environment')
      await run(python,['-Im','venv','.venv'],src,signal)
      const interpreter=join(src,'.venv/bin/python')
      await run('/usr/bin/make',['install-environment'],src,signal,{PIP_NO_CACHE_DIR:'1',PIP_REQUIRE_VIRTUALENV:'1'},1800000)
      await run(join(src,'build/splash'),['device-check'],src,signal)
      await run(interpreter,['-Im','pip','check'],src,signal)
      exe=join(src,'splash')
      await chmod(exe,0o755)
      check(available(join(src,'build/splash'))&&existsSync(join(src,'build/splash.metallib')),'Missing Splash Metal build.')
      detail='Splash · Metal · DFlash2'
    } else if (k === 'omlx') {
      stage('oMLX · private Python environment')
      await run(python, ['-Im', 'venv', venv], out, signal)
      stage(x.basic ? 'oMLX · basic installation' : 'oMLX · Dependencies and Kernel Metal')
      await run(
        '/usr/bin/make',
        [x.basic ? 'install-no-kernels' : 'install', 'PYTHON=python3'],
        src,
        signal,
        { PATH: bin + ':' + envPath, VIRTUAL_ENV: venv, PIP_REQUIRE_VIRTUALENV: '1' },
        1800000,
      )
      exe = join(bin, 'omlx')
      detail = x.basic ? 'MLX · without custom kernels' : 'MLX · custom kernels'
    } else {
      const c = join(src, 'c')
      families=await compileFamilies(c,python,x,stage,signal)
      const omp = [
        '/opt/homebrew/opt/libomp/include/omp.h',
        '/usr/local/opt/libomp/include/omp.h',
        '/opt/local/include/libomp/omp.h',
      ].some(existsSync)
      exe = join(c, 'coli')
      detail = (families.scope==='complete'?'Full':'Selective')+' · '+families.executables.length+
        ' Executable · '+(x.basic?'CPU only':families.metal.length+' With Metal')+(omp?'':' · missing libomp')
    }
    check(available(exe), 'Executable not found after build.')
    const version = { ...x, ...(families?{families}:{}), exe, python: k === 'colibri' ? python : '', source: dir, detail }
    await writeFile(
      join(out, 'lim-build.json'),
      JSON.stringify({ k, source: dir, detail, families, executable: relative(out, exe) }),
    )
    return version
  } catch (err) {
    await rm(out, { recursive: true, force: true })
    throw err
  }
}
