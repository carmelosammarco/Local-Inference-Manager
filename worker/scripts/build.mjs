import {prepareNative} from '../runtime/prepare-native.mjs'
import {execFileSync} from 'node:child_process'
import {existsSync,readFileSync,copyFileSync,chmodSync,mkdirSync,cpSync,readdirSync,mkdtempSync,writeFileSync} from 'node:fs'
import {join,resolve,dirname,basename} from 'node:path'
import {createHash} from 'node:crypto'
import {tmpdir} from 'node:os'
const win=process.platform==='win32', mac=process.platform==='darwin',ext=win?'.exe':''
const key=process.platform+'-'+process.arch
const formats={'darwin-arm64':'app,dmg','win32-x64':'nsis','linux-x64':'deb'}
if(!formats[key]) throw Error('Use an Apple silicon Mac or x64 Windows/Linux host.')
const version=JSON.parse(readFileSync('package.json')).version
const run=(bin,args)=>execFileSync(bin,args,{stdio:'inherit'})
const node=process.execPath, root=dirname(node)
const notice=[process.env.NODE_LICENSE,join(root,'LICENSE'),join(root,'..','LICENSE')].find(x=>x&&existsSync(x)&&readFileSync(x,'utf8').includes('Node.js'))
if(!notice) throw Error('Set NODE_LICENSE to the LICENSE file of your official Node distribution.')
const targets=process.argv.includes('--app-only')&&mac?'app':formats[key]
const native=mkdtempSync(join(tmpdir(),'lim-native-'))
const dest=resolve(process.env.LIM_OUTPUT||'../../Builds/Worker',version)
const target=resolve(process.env.CARGO_TARGET_DIR||'target')
process.env.CARGO_TARGET_DIR=target
run(node,['scripts/test.mjs'])
run('cargo',['fetch','--locked'])
run(node,['scripts/notices.mjs'])
// Git Bash's GNU tar interprets drive-prefixed archives as remote hosts.
const tar=win?join(process.env.SystemRoot,'System32','tar.exe'):'tar'
run(tar,['-xzf','runtime/backend.tar.gz','-C',native])
prepareNative(native)
const build=join(native,'build')
run('cmake',['-S',native,'-B',build,'-DCMAKE_BUILD_TYPE=Release','-DGGML_NATIVE=OFF','-DGGML_METAL='+(mac?'ON':'OFF'),...(mac?['-DGGML_METAL_EMBED_LIBRARY=ON']:[])])
run('cmake',['--build',build,'--config','Release','--target','ggml-rpc-server','--parallel','4'])
const rpc='ggml-rpc-server'+ext
const exe=[join(build,'bin',rpc),join(build,'bin','Release',rpc)].find(existsSync)
if(!exe)throw Error('Missing native RPC executable')
for(const [from,to] of [[node,'node'+ext],[exe,rpc],[notice,'node-LICENSE']]){
 copyFileSync(from,join('runtime',to))
 if(to!=='node-LICENSE'&&!win)chmodSync(join('runtime',to),0o755)
}
run(node,['scripts/test.mjs'])
run(node,['scripts/pair.mjs'])
const cli=resolve('node_modules/@tauri-apps/cli/tauri.js')
run(node,[cli,'build','--ci','--bundles',targets,'--','--locked'])
mkdirSync(dest,{recursive:true})
const bundle=join(target,'release','bundle')
for(const format of targets.split(',')){
 const dir=join(bundle,format==='app'?'macos':format)
 const suffix={app:'.app',nsis:'.exe',deb:'.deb',appimage:'.AppImage',dmg:'.dmg'}[format]
 const matches=readdirSync(dir).filter(n=>n.endsWith(suffix)&&(format==='app'||n.includes(version)))
 if(matches.length!==1)throw Error('Expected one '+format+' output in '+dir)
 const label=mac?'mac-arm64':win?'windows-x64':format==='deb'?'linux-amd64':'linux-x86_64'
 const output=join(dest,'LIM-Worker-'+version+'-'+label+suffix)
 if(existsSync(output))throw Error('Refusing to overwrite '+output)
 const src=join(dir,matches[0])
 if(mac&&format==='app')run('ditto',[src,output])
 else {
  cpSync(src,output,{recursive:true,errorOnExist:true,force:false})
  writeFileSync(output+'.sha256',createHash('sha256').update(readFileSync(output)).digest('hex')+'  '+basename(output)+'\n')
 }
 console.log(output)
}

if(process.platform==='linux'){
 const image=join(dest,'LIM-Worker-'+version+'-linux-x86_64.AppImage')
 run('bash',['packaging/linux-image.sh',image,join(target,'release','lim-worker')])
 writeFileSync(image+'.sha256',createHash('sha256').update(readFileSync(image)).digest('hex')+'  '+basename(image)+'\n')
}
