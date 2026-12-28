import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {Manager} from '../manager.js'

const ui=readFileSync(new URL('../client.js', import.meta.url),'utf8')
function pending(){
 let resolve,reject
 const result=new Promise((yes,no)=>{resolve=yes;reject=no})
 return {result,resolve,reject}
}
function panel(request,confirm=()=>false,light=false,chatId){
 const hooks=[]
 let index=0
 const slot=init=>{const i=index++; if(!(i in hooks))hooks[i]=init;return i}
 const useHub=runInNewContext('('+ui.slice(ui.indexOf('function useHub('),ui.indexOf('// Use the native label')).trim()+')',{
  useState(x){const i=slot(x);return [hooks[i],v=>{hooks[i]=typeof v==='function'?v(hooks[i]):v}]},
  useRef(current){return hooks[slot({current})]},useEffect(){},
  request,window:{confirm,dispatchEvent(){}},Event:class{}
 })
 return ()=>{index=0;return useHub(light,true,undefined,undefined,chatId)}
}
const idle={active:'exo',rows:[{key:'exo',live:true,id:'test'}],busy:false,stage:''}
const stopping={stage:'Stopping · EXO',phaseKey:'exo',stopMs:200,rpcProgress:{key:'exo',seconds:0}}
const challenge={exoChallenge:{message:'One active request',token:'test'}}
for(const late of [false,true])test('Declining EXO exit clears '+(late?'late':'visible')+' progress',async()=>{
 const change=pending(), poll=pending(), commands=[]
 const render=panel(req=>{
  if(req.action==='view')return req.progressOnly?poll.result:idle
  commands.push(req);return change.result
 })
 await render().run()
 const switching=render().run('switchLocal','omlx')
 const progress=render().run('view','colibri',{progressOnly:true})
 if(!late){poll.resolve(stopping);await progress;assert.equal(render().data.stage,stopping.stage)}
 change.resolve(challenge)
 await switching
 if(late){poll.resolve(stopping);await progress}
 const after=render()
 assert.equal(after.data.stage,'')
 assert.equal(after.data.rpcProgress,undefined)
 assert.equal(after.data.stopMs,undefined)
 assert.equal(after.busy,false)
 assert.equal(after.data.active,'exo')
 assert.equal(after.error,'')
 assert.equal(commands.length,1)
})
test('EXO confirmation never persists as a service failure',async()=>{
 const m=Object.assign(Object.create(Manager.prototype),{runs:{exo:{}},engine:{},blocked:()=>false})
 const e=Object.assign(Error('Confirmation needed'),challenge)
 await assert.rejects(m.exclusive(async()=>{throw e}),e)
 assert.equal(m.message,'')
 assert.equal(m.busy,false)
})
test('Confirming exit sends one consent with the original operation and commits its result',async()=>{
 const requests=[]
 const render=panel(req=>{
  if(req.action==='view')return idle
  requests.push(req)
  return requests.length===1?challenge:{...idle,active:'omlx',rows:[{key:'omlx',live:true}]}
 },()=>true)
 await render().run()
 await render().run('switchLocal','omlx',{id:'target'})
 assert.equal(requests.length,2)
 assert.deepEqual({...requests[1]},{...requests[0],exoConsent:'test'})
 assert.equal(render().data.active,'omlx')
 assert.equal(render().error,'')
})
test('Real service failures remain visible when a late progress response arrives',async()=>{
 const change=pending(), poll=pending()
 const render=panel(req=>req.action==='view'?req.progressOnly?poll.result:idle:change.result)
 await render().run()
 const switching=render().run('switchLocal','omlx')
 const progress=render().run('view','colibri',{progressOnly:true})
 change.reject(Error('Unable to release service'))
 await switching
 poll.resolve(stopping)
 await progress
 assert.equal(render().data.stage,'')
 assert.equal(render().error,'Unable to release service')
})

// Exercise the actual registered chat component, not a second copy of its label logic.
function composer(snapshot,load=async()=>({groups:[]}),getSnapshot=()=>({groups:[]}),respond=()=>snapshot){
 const actions=[],values=[],refs=[]
 let cursor=0,ref=0,chip
 const react={
  createElement:(tag,props,...children)=>({tag,props,children}),
  useState(initial){
   const i=cursor++
   if(!(i in values))values[i]=i===0?snapshot:initial
   return [values[i],v=>{values[i]=typeof v==='function'?v(values[i]):v}]
  },
  useMemo:f=>f(),useRef:x=>refs[ref++]??={current:x},useEffect(){}
 }
 const window={__ModuleLoader__:{load:({factory})=>factory(()=>react).apply({slots:{
  inject:(_,f)=>f(),register:(info,c)=>{if(info.id==='lim-engines')chip=c}
 }})},dispatchEvent(){},confirm:()=>false}
 runInNewContext(ui,{window,Event:class{},clearTimeout,performance,fetch:async(_,opts)=>{
  const body=JSON.parse(opts.body)
  actions.push(body.action)
  return {ok:true,json:async()=>respond(body)}
 }})
 function draw(local=true,lastUsed){
  cursor=ref=0
  const wrapper=chip({sessionId:'session',useSessions:f=>f({byId:{session:{projectionValues:{modelSelection:{lastUsed},agentPreset:local?'colibri-mode':'standard'}}}}),
   getDirectory:()=>({load,store:{getSnapshot}})})
  const root=wrapper.tag(wrapper.props)
  const buttons=[],texts=[]
  function visit(n){
   if(Array.isArray(n))return n.forEach(visit)
   if(typeof n==='string')texts.push(n)
   if(!n?.tag)return
   if(n.tag==='button')buttons.push(n.props)
   visit(n.children)
  }
  visit(root)
  return {buttons,texts,root}
 }
 return {draw,actions}
}
const catalog=['colibri','ollama','lmstudio','llamacpp','omlx','unsloth','exo','strata'].map(key=>({
 key,name:key==='exo'?'EXO':key,provider:key,modelIds:['model'],hasModels:true,known:true,role:'main',namespace:'LIM-Home',large:['model']
}))
test('Registered picker shows eight idle rows, retains EXO role and hides advisory text',async()=>{
 const {draw}=composer({rows:catalog,memoryPressure:4})
 draw().buttons.find(b=>b.className==='limchip').onClick()
 const menu=draw()
 const rows=menu.buttons.filter(b=>b['aria-label']?.endsWith(' · Available'))
 assert.equal(rows.length,8)
 assert.equal(rows.find(b=>b['aria-label']==='EXO · Available')['aria-description'],'Join LIM-Home as Coordinator + compute')
 assert.doesNotMatch(menu.texts.join(' '),/memory intensive|memory pressure/i)
 assert.equal(draw(false).root,null)
})
for(const returnImmediately of [false,true])test('Leaving LIM during catalog load prevents sync and start · immediate return '+returnImmediately,async()=>{
 const wait=pending()
 const {draw,actions}=composer({rows:catalog},()=>wait.result)
 draw().buttons.find(b=>b.className==='limchip').onClick()
 const choosing=draw().buttons.find(b=>b['aria-label']==='ollama · Available').onClick()
 await new Promise(resolve=>setImmediate(resolve))
 assert.ok(actions.includes('beginLocal'))
 assert.equal(draw(false).root,null)
 if(returnImmediately)draw(true)
 wait.resolve({groups:[]})
 await choosing
 assert.ok(!actions.includes('syncLocal'))
 assert.ok(!actions.includes('switchLocal'))
})
test('A current chat still syncs missing models and sends exactly one switch',async()=>{
 let count=0
 const {draw,actions}=composer({rows:catalog,choice:{provider:'ollama',model:'model'}},async()=>{count++;return {groups:[]}},()=>({groups:count>=2?[{id:"ollama",models:[{id:"model"}]}]:[]}))
 draw().buttons.find(b=>b.className==='limchip').onClick()
 await draw().buttons.find(b=>b['aria-label']==='ollama · Available').onClick()
 assert.equal(count,2)
 assert.equal(actions.filter(a=>a==='syncLocal').length,1)
 assert.equal(actions.filter(a=>a==='switchLocal').length,1)
})

for(const row of catalog)test('5.0.9 · '+row.key+' picker distinguishes a pending model from a choice',()=>{
 const snapshot={rows:[{...row,live:true}],active:row.key}
 const {draw}=composer(snapshot)
 const model=()=>draw().buttons.find(b=>b.className==='limmodel')
 assert.equal(model()['aria-label'],'Model · Choose model')
 snapshot.phaseKey=row.key
 for(const phase of row.key==='exo'?['Joining cluster','Restoring model','Loading model','Switching model']:['Verification','Starting','Loading']){
  snapshot.stage=phase+' · '+row.name
  const label=phase==='Verification'?'Checking':phase
  assert.ok(model().disabled)
  assert.equal(model()['aria-label'],'Model · '+label+'…')
  assert.ok(draw().texts.includes(label+'…'))
 }
 snapshot.rpcProgress={key:row.key,modelId:'sample/new-model',managed:true}
 assert.equal(model()['aria-label'],'Model · new-model')
 assert.ok(draw().texts.includes('new-model'))
 snapshot.stage=''
 snapshot.rows[0].id='model'
 assert.equal(model()['aria-label'],'Model · model')
 assert.equal(model().disabled,false)
})
test('5.0.9 · EXO join and restore keep one clock and never return to startup',async()=>{
 const m=Object.create(Manager.prototype)
 const job={key:'exo',manual:true}
 const phases=[]
 const r={d:{name:'EXO'},cfg:{},gateway:{listening:true},preflight:async id=>{phases.push(m.stage);return id},
  activate:async(id,manual,loading)=>{
    phases.push(m.stage)
    loading()
    phases.push(m.stage)
    assert.equal(m.loadProgress().modelId,id)
    assert.equal(job.started,job.clusterStart)
    r.alive=true
  }}
 Object.assign(m,{runs:{exo:r},cfg:{library:'/tmp'},launch:job,engine:{},remote:{},sessions:{},
  installed:()=>({}),remember(){},watchCluster(){},exoJoining:true})
 await m.startEngine('exo','')
 const start=job.clusterStart
 m.exoJoining=false
 r.cluster={instances:[],deployments:[{model:'model',hold:'Restored'}]}
 r.autoJoinTarget='model'
 await m.startEngine('exo','model')
 assert.equal(job.clusterStart,start)
 assert.deepEqual(phases,['Verification','Joining cluster','Joining cluster','Restoring model','Restoring model','Restoring model'].map(p=>p+' · EXO'))
 assert.equal(job.started,undefined)
 assert.equal(job.modelId,undefined)
})
test('5.0.9 · an idle chat poll cannot erase restore progress before the final ticket',async()=>{
 const ticket=pending()
 let view=idle
 const render=panel(req=>req.action==='view'?view:ticket.result,undefined,true)
 await render().run()
 const joining=render().run('joinLocal','exo')
 view={...idle,busy:true,stage:'Restoring model · EXO',phaseKey:'exo'}
 await render().run()
 assert.equal(render().data.stage,view.stage)
 view=idle
 await render().run()
 assert.equal(render().data.stage,'Restoring model · EXO')
 ticket.resolve(idle)
 await joining
 assert.equal(render().data.stage,'')
 assert.equal(render().busy,false)
})

for(const source of catalog)test('5.1.0 · handoff from '+source.key+' retains a locked picker and the waiting destination',async()=>{
 for(const dest of catalog.filter(r=>r!==source)){
  const ticket=pending()
  const state={active:source.key,rows:catalog.map(r=>r===source?{...r,live:true,id:'old'}:r)}
  const directory=()=>({groups:[{id:dest.key,models:[{id:'model'}]}]})
  const {draw,actions}=composer(state,async()=>directory(),directory,
    req=>['switchLocal','joinLocal'].includes(req.action)?ticket.result:state)
  draw().buttons.find(b=>b.className==='limchip').onClick()
  const next=draw().buttons.find(b=>b['aria-label']===dest.name+' · Available').onClick()
  const picker=()=>draw().buttons.find(b=>b.className==='limmodel')
  for(const phase of ['Stopping','Unloading model','Stopping service','Waiting for shutdown','Shutting down','Draining backend']){
   Object.assign(state,{phaseKey:source.key,stage:phase+' · '+source.name,stopMs:phase==='Draining backend'?0:undefined})
   const labels=draw().buttons.map(b=>b['aria-label'])
   assert.ok(labels.includes(dest.name+' · Waiting'),dest.name+' during '+phase)
   assert.ok(labels.includes(source.name+' · '+phase))
   assert.ok(picker().disabled)
  }
  Object.assign(state,{active:null,stage:'',phaseKey:null,stopMs:undefined,rows:catalog})
  assert.ok(picker().disabled)
  assert.ok(!draw().texts.some(t=>/Choose engine|On pause|Choose model/.test(t)))
  for(const phase of dest.key==='exo'?['Joining cluster','Restoring model','Loading model','Switching model']:['Starting','Loading']){
   Object.assign(state,{active:dest.key,phaseKey:dest.key,stage:phase+' · '+dest.name})
   state.rpcProgress=dest.key==='exo'&&phase!=='Joining cluster'?{key:'exo',modelId:'model'}:null
   assert.equal(picker()['aria-label'],phase==='Joining cluster'?'Model · Joining cluster…':'Model · model')
   assert.equal(picker()['aria-busy'],true)
   assert.ok(picker().disabled)
  }
  const done={active:dest.key,choice:{provider:dest.key,model:'model'},rows:catalog.map(r=>r===dest?{...r,live:true,id:'model'}:r)}
  Object.assign(state,done,{stage:'',phaseKey:null,rpcProgress:null})
  ticket.resolve(done)
  await next
  assert.equal(picker().disabled,false)
  assert.equal(picker()['aria-label'],'Model · model')
  assert.equal(actions.filter(a=>['switchLocal','joinLocal'].includes(a)).length,1)
  assert.equal(draw(false).root,null)
 }
})
test('5.1.0 · a model dialog never dereferences an absent runtime',()=>{
 const state={active:'lmstudio',rows:[{...catalog[2],live:true,id:'model'}]}
 const {draw}=composer(state)
 draw().buttons.find(b=>b.className==='limmodel').onClick()
 state.rows=catalog
 state.stage='Starting · LM Studio'
 state.phaseKey='lmstudio'
 assert.ok(draw().buttons.find(b=>b.className==='limmodel').disabled)
 state.stage=''
 state.active=null
 assert.ok(!draw().buttons.some(b=>b.className==='limmodel'))
})

test('Dashboard only forwards the originating chat for EXO join',async()=>{
 const requests=[]
 const render=panel(req=>{requests.push(req);return idle},undefined,false,'origin')
 await render().run('join','exo')
 await render().run('stop','exo')
 await render().run('start','omlx')
 assert.deepEqual(requests.map(r=>r.dashboardChat),['origin',undefined,undefined])
 assert.ok(requests.every(r=>r.sessionId===undefined))
})
test('LIM distinguishes the resident model from the last accepted Harness turn',()=>{
 for(const key of [...catalog.map(r=>r.key),'splash']){
  const current={key,name:key,provider:key,live:true,id:'new',modelIds:['new'],known:true,hasModels:true}
  const choice={provider:key,model:'new'}
  const {draw}=composer({active:key,rows:[current],choice})
  assert.match(draw(true,{provider:key,model:'old'}).texts.join(' '),/Next turn/)
  assert.doesNotMatch(draw(true,choice).texts.join(' '),/Next turn/)
  assert.equal(draw(false,choice).root,null)
 }
})
