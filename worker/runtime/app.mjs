import {prepareNative} from './prepare-native.mjs'
import {Cluster} from './rpc.js'
import {createInterface} from 'node:readline'
import {join,dirname,isAbsolute} from 'node:path'
import {homedir,cpus,platform,arch} from 'node:os'
import {fileURLToPath} from 'node:url'
import {existsSync,readFileSync,writeFileSync,mkdirSync,unlinkSync,mkdtempSync} from 'node:fs'
import {execFile,spawn} from 'node:child_process'
import {promisify} from 'node:util'
const win=process.platform==='win32',mac=process.platform==='darwin',exec=promisify(execFile)
const base=dirname(fileURLToPath(import.meta.url)),exe=process.argv[2]
const home=join(homedir(),'.lim-worker'),file=join(home,'settings.json'),bin='ggml-rpc-server'+(win?'.exe':'')
mkdirSync(home,{mode:0o700,recursive:true})
const cluster=new Cluster(home)
const cfg=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{device:'',runtime:'',login:false,share:false}
const save=()=>writeFileSync(file,JSON.stringify(cfg),{mode:0o600})
const cpu=cpus()[0]?.model||arch()
let gpu=mac?'Apple Metal':'No GPU detected',job,build='',warning=''
async function probe(){
 if(mac)return
 try{
 const [name,args]=win?['powershell.exe',['-NoProfile','-NonInteractive','-Command','(Get-CimInstance Win32_VideoController).Name']]:['lspci',[]]
 const {stdout}=await exec(name,args,{timeout:5000,windowsHide:true})
 gpu=stdout.split(/\r?\n/).filter(s=>s&&(win||/VGA|3D controller|Display controller/i.test(s))).join(' · ').slice(0,200)||gpu
 }catch{gpu='GPU detection unavailable'}
 try{
 const {stdout}=await exec('nvidia-smi',['--query-gpu=name,memory.total','--format=csv,noheader'],{timeout:5000,windowsHide:true})
 if(stdout.trim())gpu=stdout.trim().slice(0,200)
 }catch{}
}
void probe()
function login(on){
 if(!isAbsolute(exe)||/[\r\n"<>%]/.test(exe))throw Error('Move the app to a permanent installation path.')
 const path=mac?join(homedir(),'Library/LaunchAgents/local.lim.worker.plist'):win?join(process.env.APPDATA,'Microsoft/Windows/Start Menu/Programs/Startup/LIM Worker.vbs'):join(homedir(),'.config/autostart/lim-worker.desktop')
 if(!on){if(existsSync(path))unlinkSync(path);return}
 mkdirSync(dirname(path),{recursive:true})
 const content=mac?'<plist version="1.0"><dict><key>Label</key><string>local.lim.worker</string><key>ProgramArguments</key><array><string>'+exe.replaceAll('&','&amp;')+'</string></array><key>RunAtLoad</key><true/></dict></plist>':win?'CreateObject("WScript.Shell").Run Chr(34) & "'+exe+'" & Chr(34), 1, False':'[Desktop Entry]\nType=Application\nName=LIM Worker\nExec="'+exe+'"\n'
 writeFileSync(path,content,{mode:0o600})
}
async function compile(backend){
 if(!['CUDA','VULKAN','HIP','METAL','CPU'].includes(backend))throw Error('Invalid backend.')
 const out=mkdtempSync(join(home,backend+'-')),dest=join(out,'build')
 const log=join(out,'build.log')
 const step=async(cmd,args)=>{
 const child=spawn(cmd,args,{cwd:out,windowsHide:true,stdio:['ignore','pipe','pipe']});job=child
 const {createWriteStream}=await import('node:fs')
 const stream=createWriteStream(log,{flags:'a'})
 child.stdout.pipe(stream,{end:false});child.stderr.pipe(stream,{end:false})
 await new Promise((ok,fail)=>{child.once('error',fail);child.once('exit',n=>n===0?ok():fail(Error('Build failed'))) }).finally(()=>stream.end())
 }
 try{
 build='Preparing '+backend+'…'
 await step('tar',['-xzf',join(base,'backend.tar.gz')])
 prepareNative(out)
 await step('cmake',['-S',out,'-B',dest,'-DCMAKE_BUILD_TYPE=Release','-DGGML_METAL='+(backend==='METAL'?'ON':'OFF'),...(['CPU','METAL'].includes(backend)?[]:['-DGGML_'+backend+'=ON'])])
 build='Compiling '+backend+'…'
 await step('cmake',['--build',dest,'--config','Release','--target','ggml-rpc-server','--parallel','4'])
 const path=[join(dest,'bin',bin),join(dest,'bin/Release',bin)].find(existsSync)
 if(!path)throw Error('Missing binary')
 cfg.runtime=path;cfg.device='';save();build=backend+' ready. Start sharing to verify.'
 }catch(e){build='Check CMake, compiler and GPU SDK. '+e.message+' · '+log}
 finally{job=null}
}
const start=()=>cluster.start(cfg.runtime||join(base,bin),cfg.device,undefined,undefined,cfg.cache===true)
async function command(x){
 if(x.op==='start'||x.op==='save'){
 if(cluster.server||job)throw Error('Stop sharing and wait for builds first.')
 const path=String(x.runtime||'').trim()
 if(path&&(!isAbsolute(path)||!existsSync(path)))throw Error('Choose an absolute path to a trusted RPC binary.')
 if(!!x.login!==cfg.login)login(!!x.login)
 Object.assign(cfg,{runtime:path,cache:x.cache??cfg.cache,device:String(x.device||'').trim(),login:!!x.login,share:!!x.share});save();warning=''
 if(x.op==='start')await start()
 }else if(x.op==='stop'||x.op==='quit'){
 if(job)throw Error('Wait for the build to finish.')
 await cluster.stop(!!cluster.lease&&x.confirm===cluster.lease.token.slice(-12))
 }else if(x.op==='cache'){
 if(cluster.server||job)throw Error('Stop sharing and wait for builds first.')
 cfg.cache=x.enabled===true;save()
 }else if(x.op==='clearCache')cluster.clearCache()
 else if(x.op==='open')cluster.open()
 else if(x.op==='cancel')cluster.cancel()
 else if(x.op==='approve')cluster.resolve(x.code,true)
 else if(x.op==='forget')cluster.forget(x.id)
 else if(x.op==='build'&&!job&&!cluster.server)void compile(x.backend)
 return {...cluster.view(),cfg,cpu,gpu,platform:platform()+' · '+arch()+' · Runtime 1.0.4',build,building:!!job,warning}
}
if(cfg.share)await start().catch(e=>{warning=e.message})
const reader=createInterface({input:process.stdin})
for await(const text of reader){
 try{const x=JSON.parse(text);const state=await command(x);console.log(JSON.stringify(state));if(x.op==='quit')break}
 catch(e){console.log(JSON.stringify({failure:e.message}))}
}
await cluster.stop(true);process.exit(0)
