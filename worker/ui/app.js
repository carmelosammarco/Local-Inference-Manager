const $=id=>document.getElementById(id),invoke=window.__TAURI__.core.invoke
const text=(id,value)=>{$(id).textContent=value}
let state,waiting=false
function display(s,reset){
 const on=s.sharing
 if(!state||reset){
 $('cache').checked=!!s.cfg.cache;$('login').checked=s.cfg.login;$('share').checked=s.cfg.share;$('runtime').value=s.cfg.runtime
 $('device').value=s.cfg.device;$('pick').value=s.cfg.device
 if($('pick').selectedIndex<0)$('pick').value='other'
 $('device').hidden=$('pick').value!=='other'
 if(!$('backend').options.length)for(const b of s.platform.includes('darwin')?['METAL','CPU']:['CUDA','VULKAN','HIP','CPU'])$('backend').add(new Option(b,b))
 }
 state=s
 document.body.classList.toggle('on',on)
 text('state',s.owner?'In use':on?'Ready':'Stopped')
 text('owner',s.owner?'Assigned to '+s.owner:on?'Waiting for a paired coordinator.':'Share resources with one trusted Mac at a time.')
 text('power',on?'Stop sharing':'Start sharing')
 $('power').disabled=s.building;$('prefs').disabled=on||s.building;$('build').disabled=on||s.building
 text('addr',on?s.ips.join(' · ')+' · TCP 50491':'')
 $('pairing').hidden=!on||!!s.owner
 text('allow',s.pairing||s.pending?'Cancel':'Allow pairing')
 text('guide',s.pending?'Compare with '+s.pending.name+' on the Mac before approving.':s.pairing?'Pairing open for up to two minutes. In LIM, choose Discover or enter the IP above.':'Allow pairing, then open llama.cpp → Cluster on your Mac.')
 text('code',s.pending?.code||'');$('approve').hidden=!s.pending
 text('os',s.platform);text('cpu',s.cpu);text('gpu',s.gpu);text('ram',(s.ram/1073741824).toFixed(1)+' GiB installed')
 text('runtimeText',(s.cfg.runtime?'Custom':s.platform.includes('darwin')?'Bundled · Metal + CPU':'Bundled · CPU')+(on?' · RPC '+s.version:''))
 text('devices',on?s.devices.map(d=>d.id+' · '+d.free+' MiB free').join(' / '):'')
 text('job',s.build)
 $('cache').disabled=$('cacheSave').disabled=on||s.building
 $('clearCache').disabled=on||s.building||!s.cache?.count
 text('stored',s.cache?.error||((s.cfg.cache?'Enabled':'Off')+' · '+((s.cache?.bytes||0)/1048576).toFixed(1)+' MiB · '+(s.cache?.count||0)+' files'))
 if(s.warning||s.error)text('error',s.warning||s.error)
 const list=$('trust');list.replaceChildren()
 if(!s.peers.length)list.textContent='No paired Mac yet.'
 for(const p of s.peers){
 const row=document.createElement('div'),btn=document.createElement('button')
 row.className='trust';row.textContent=p.name+' · '+p.id.slice(0,8);btn.textContent='Forget';btn.disabled=!!s.owner
 btn.onclick=()=>run('forget',{id:p.id});row.append(btn);list.append(row)
 }
}
async function run(op,extra={}){
 if(waiting)return
 waiting=true
 try{
 if(op!=='view')text('error','')
 const s=await invoke('request',{body:{op,...extra}})
 if(s.failure)throw Error(s.failure)
 display(s,op==='save'||op==='start'||state?.building&&!s.building)
 if(op==='quit')await invoke('finish')
 }catch(e){text('error',e.message||String(e))}
 finally{waiting=false}
}
let consent=0;function end(op){
 if(state?.owner&&Date.now()>consent){consent=Date.now()+6000;text('error','Press again within 6 seconds to disconnect '+state.owner+' and interrupt its model.');return}
 run(op,{confirm:state?.confirmation})
}
const settings=()=>({cache:$('cache').checked,device:$('pick').value==='other'?$('device').value:$('pick').value,runtime:$('runtime').value,login:$('login').checked,share:$('share').checked})
$('pick').onchange=()=>{$('device').hidden=$('pick').value!=='other'}
$('power').onclick=()=>state.sharing?end('stop'):run('start',settings())
$('allow').onclick=()=>run(state.pairing||state.pending?'cancel':'open')
$('approve').onclick=()=>run('approve',{code:state.pending.code})
$('clearCache').onclick=()=>{if(confirm('Remove cached model tensors from this Worker? The original GGUF stays on the coordinator.'))run('clearCache')}
$('cacheSave').onclick=()=>run('cache',{enabled:$('cache').checked})
$('save').onclick=()=>run('save',settings())
$('build').onclick=()=>run('build',{backend:$('backend').value})
window.quitWorker=()=>end('quit')
$('quit').onclick=quitWorker
async function poll(){await run('view');setTimeout(poll,document.hidden?6000:state?.sharing||state?.building?1200:4000)}
poll()
