import {readFileSync as read, mkdtempSync, rmSync, readdirSync,existsSync} from 'node:fs'
import {execFileSync as run} from 'node:child_process'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const version=JSON.parse(read('package.json')).version
for(const f of ['tauri.conf.json','Cargo.toml','Cargo.lock','runtime/app.mjs','ui/index.html'])assert.ok(read(f,'utf8').includes(version),f)
assert.equal(createHash('sha256').update(read('runtime/backend.tar.gz')).digest('hex'),'a3c64371ea3959c337c59270f52dfc75b8bd40c52e42aa3da9b97c61571ad1cd')
for(const dir of ['ui','scripts','runtime']) for(const f of readdirSync(dir))if(/\.m?js$/.test(f))run(process.execPath,['--check',join(dir,f)])
const home=mkdtempSync(join(tmpdir(),'lim-worker-test-'))
try{
 const local=resolve('runtime',process.platform==='win32'?'node.exe':'node')
 const out=run(existsSync(local)?local:process.execPath,['runtime/app.mjs',process.execPath],{input:'{"op":"view"}\n{"op":"quit"}\n',timeout:20000,encoding:'utf8',env:{...process.env,HOME:home,USERPROFILE:home,APPDATA:home}})
 const [state,end]=out.trim().split(/\r?\n/).map(x=>JSON.parse(x))
 assert.ok(state.platform.includes('Runtime '+version))
 assert.equal(state.cfg.share,false)
 assert.ok(!state.sharing&&!end.sharing&&!end.failure)
 console.log('Version, source archive, syntax and isolated Worker startup/status/quit OK')
}finally{rmSync(home,{recursive:true,force:true})}
run(process.execPath,['scripts/startup.mjs'],{stdio:'inherit'})
