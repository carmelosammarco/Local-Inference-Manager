import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

function render(key,override={},snapshot={}) {
  const row = { key, name: key, setup:{state:'ready',label:'Ready to start'}, config: {}, installs: [], models: [{ id: 'sample' }], selected: 'sample', ...override }
  const data = { rows: [row], ...snapshot },
    log = [],
    values = [],
    refs = []
  let cursor,
    ref,
    dashboard,
    confirm = false
  const react = {
    createElement: (tag, props, ...children) => ({ tag, props, children }),
    useRef(value) {
      return (refs[ref++] ??= { current: value })
    },
    useState(initial) {
      const index = cursor++
      if (!(index in values)) values[index] = index === 0 ? data : initial
      return [values[index], (value) => (values[index] = typeof value === "function" ? value(values[index]) : value)]
    },
    useEffect() {},
  }
  const window = {
    confirm: () => confirm,
    dispatchEvent() {},
    __ModuleLoader__: {
      load: ({ factory }) =>
        factory(() => react).apply({
          slots: {
            inject: (_, f) => f(),
            register: (info, c) => {
              if (info.name === 'settings.section') dashboard = c
            },
          },
        }),
    },
  }
  runInNewContext(readFileSync(new URL('../client.js', import.meta.url), 'utf8'), {
    window,
    Event: class {},
    fetch: async (_, opts) => {
      log.push(JSON.parse(opts.body))
      return { ok: true, json: async () => data }
    },
  })
  function draw() {
    cursor = ref = 0
    const buttons = [],
      parts = []
    function walk(node) {
      if (Array.isArray(node)) return node.forEach(walk)
      if (!node?.tag) return
      if (node.tag === 'button') buttons.push(node)
      if (typeof node.tag === 'function') parts.push(node)
      walk(node.children)
    }
    const tree=dashboard()
    walk(tree)
    return { tree, parts, buttons, click: (label) => buttons.find((b) => b.children[0] === label).props.onClick() }
  }
  return {
    draw,
    log,
    accept() {
      confirm = true
    },
  }
}
for (const key of ['colibri', 'ollama', 'lmstudio', 'llamacpp', 'omlx', 'unsloth', 'strata']) {
  test('4.0.10 common navigation and activation · ' + key, async () => {
    const { draw, log, accept } = render(key)
    assert.equal(draw().buttons.filter(b=>b.children[0]==='Start').length,1)
    draw().click('Manage')
    const service=draw().parts.find(n=>n.tag.name==='Details')
    assert.equal(service.props.tab,'Service')
    const tree=service.tag(service.props)
    const buttons=[]
    function walk(node){
      if(Array.isArray(node))return node.forEach(walk)
      if(!node?.tag)return
      if(node.tag==='button'&&node.children[0]==='Start')buttons.push(node)
      walk(node.children)
    }
    walk(tree)
    assert.equal(buttons.length,1)
    await buttons[0].props.onClick()
    assert.equal(log[0].id,key==='colibri'?'':'sample')
    const labels = ['Service', 'Models', 'Assistant', 'Performance', ...(key==='llamacpp'?['Cluster']:[]), 'Installation']
    for (const name of labels) {
      draw().click(name)
      const { parts, buttons } = draw()
      assert.deepEqual(
        buttons.filter((b) => b.props['aria-pressed'] !== undefined).map((b) => b.children[0]),
        labels,
      )
      assert.equal(buttons.find((b) => b.props['aria-pressed'])?.children[0], name)
      assert.equal(parts.filter((p) => p.tag.name === 'Panel').length, key === 'colibri' ? 1 : 0)
      assert.ok(parts.every((p) => p.props.tab === name))
    }
    if (key === 'colibri') {
      const guard = draw().parts[0].props.guard
      guard.current.paths = true
      draw().click('Models')
      assert.equal(draw().parts[0].props.tab, 'Installation')
      guard.current.paths = false
      guard.current.draft = true
      draw().click('‹ Overview')
      assert.equal(draw().parts[0].props.tab, 'Installation')
      accept()
      draw().click('‹ Overview')
      assert.equal(draw().parts.length, 0)
    }
    assert.equal(log.length, 1)
  })
}

for(const key of ['colibri','ollama','lmstudio','llamacpp','omlx','unsloth','exo','strata']){
  for(const live of [false,true])test('4.5.1 · dashboard '+key+' '+(live?'stop':'start'),async()=>{
    const {draw,log}=render(key,{live,role:'main'})
    const label=live?'Stop':'Start'
    const power=draw().buttons.filter(b=>['Stop','Start'].includes(b.children[0]))
    assert.equal(power.length,1)
    assert.equal(power[0].children[0],label)
    assert.equal(power[0].props.className,live?'limoff':'limon')
    assert.ok(!power[0].props.disabled)
    await draw().click(label)
    assert.equal(log[0].key,key)
    assert.equal(log[0].action,live?'stop':key==='exo'?'join':'start')
  })
}
test('4.5.1 · incomplete setup and external services cannot be toggled',()=>{
  for(const [key,override] of [['exo',{}],['ollama',{external:true}],['colibri',{needsModel:true,models:[]}],['omlx',{issue:'path'}]]){
    assert.ok(render(key,override).draw().buttons.find(b=>b.children[0]==='Start').props.disabled)
  }
})

for(const key of ['colibri','ollama','lmstudio','llamacpp','omlx','unsloth','exo','strata']){
  test('4.6.6 · progress and recovery · '+key,async()=>{
    for(const [stage,label] of [['Starting','Starting…'],['Loading','Loading…'],['Waiting for shutdown','Stopping…'],['Stopping','Stopping…']]){
      const {draw}=render(key,{role:'main'},{busy:true,phaseKey:key,stage:stage+' · '+key})
      const b=draw().buttons.find(b=>b.children[0]===label)
      assert.ok(b?.props.disabled,stage)
      assert.equal(b.props.className,'limwaiting')
    }
    const {draw,log}=render(key,{role:'main',fault:'Failed to start'})
    await draw().click('Retry')
    assert.equal(log[0].action,key==='exo'?'join':'start')
    const live=render(key,{role:'main',live:true,fault:'Model failed'})
    await live.draw().click('Stop')
    assert.equal(live.log[0].action,'stop')
  })
}
test('4.6.6 · Start joins EXO with any saved role and an empty catalog',async()=>{
  for(const role of ['main','worker','control']){
    const {draw,log}=render('exo',{role,models:[],selected:''})
    assert.equal(draw().buttons.find(b=>b.children[0]==='Start').props.disabled,false)
    await draw().click('Start')
    assert.equal(log[0].action,'join')
    assert.equal(log[0].id,undefined)
  }
  for(const override of [{fault:'Missing role'},{role:'main',external:true},{role:'main',issue:'Missing executable'}]){
    assert.ok(render('exo',override).draw().buttons.find(b=>b.children[0]==='Start').props.disabled)
  }
})
test('4.6.6 · EXO header and card agree on node status',()=>{
  for(const [role,cluster,label] of [
    ['main',null,'Checking status'],['worker',{stable:true},'Sharing resources'],
    ['main',{stable:true,primary:true,saved:{label:'Paused'}},'Paused'],
    ['main',{stable:true,primary:true},'Loaded']
  ]){
    const {draw}=render('exo',{role,cluster,id:'sample',live:true},{active:'exo'})
    const texts=[]
    function walk(node){
      if(typeof node==='string')texts.push(node)
      if(Array.isArray(node))node.forEach(walk)
      else if(node?.children)walk(node.children)
    }
    walk(draw().tree)
    assert.ok(texts.includes('EXO   ·   '+label))
    assert.ok(texts.includes(label))
  }
})
test('4.6.6 · setup, running requests and external sessions protect power controls',()=>{
  for(const state of ['app','config','root','build','link','models','download']){
    const b=render('exo',{role:'main',setup:{state,label:'Setup'}}).draw().buttons
    assert.ok(b.find(x=>x.children[0]==='Start').props.disabled)
  }
  for(const props of [{external:true},{processing:true}]){
    const b=render('exo',{role:'main',live:true,...props}).draw().buttons
    assert.ok(b.find(x=>x.children[0]==='Stop').props.disabled)
  }
})

function overviewCards(snapshot){
  const cards=[]
  function visit(node){
    if(Array.isArray(node))return node.forEach(visit)
    if(!node?.tag)return
    if(node.props?.['data-engine'])cards.push(node.props)
    visit(node.children)
  }
  visit(render('colibri',{},snapshot).draw().tree)
  return cards
}
test('4.6.7 · state changes never regroup, duplicate or resize the active card via selected styles',()=>{
  const keys=['colibri','ollama','lmstudio','llamacpp','omlx','unsloth','exo','strata']
  for(const active of keys){
    const rows=keys.map((key,i)=>({key,name:key,config:{},models:[],role:'main',setup:{state:['ready','config','app','build','link','models','root','ready'][i]},live:key===active,id:key===active?'sample':null,cluster:{stable:true,primary:true}}))
    for(const phase of ['','Starting','Loading','Stopping']){
      const cards=overviewCards({rows,active,phaseKey:active,stage:phase,busy:!!phase})
      assert.deepEqual(cards.map(x=>x['data-engine']),keys)
      for(const props of cards){
        const current=props.key===active
        assert.equal(props.className,'limcard')
        assert.equal(props['data-tone'],current?(phase?'pending':'live'):'idle')
        assert.equal(props['data-trace'],current&&!!phase)
      }
    }
  }
})
test('4.6.7 · waiting is static, errors take priority, external sessions remain neutral',()=>{
  for(const [patch,tone,trace=false] of [
    [{lazy:true},'pending'],[{external:true},'idle'],[{fault:'failure'},'error'],
    [{cluster:{stable:true,primary:true,saved:{label:'Paused'}}},'pending'],
    [{cluster:{stable:true,primary:true,loading:true}},'pending',true],
    [{cluster:{stable:true,primary:true,failed:true,loading:true}},'error'],
    [{role:'worker',cluster:{stable:true}},'live']
  ]){
    const rows=[{key:'exo',name:'EXO',live:true,role:'main',models:[],config:{},cluster:{stable:true,primary:true},...patch}]
    const [card]=overviewCards({rows,active:'exo'})
    assert.equal(card['data-tone'],tone)
    assert.equal(card['data-trace'],trace)
  }
})
test('4.7.2 · Mac check and restore use separate panel actions, pressure never edits a profile',async()=>{
 const snapshot={macCheck:{pressure:4,at:Date.now(),listeners:[]},recovery:{name:'Ollama',key:'ollama',ticket:'test'}}
 const {draw,log,accept}=render('omlx',{},snapshot)
 await draw().click('Start')
 assert.equal(log.length,0)
 accept()
 await draw().click('Check Mac')
 await draw().click('Restore Ollama')
 await draw().click('Export diagnostics')
 assert.deepEqual(log.map(r=>r.action),['inspectMac','restoreEngine','exportHealth'])
 assert.equal(log[1].ticket,'test')
})
test('4.9.0 · Cluster exposes a disabled-by-default switch in llama.cpp only',()=>{
 const rpc={settings:{enabled:false,role:'both',mode:'auto',selected:[]},build:'12.0.0',peers:[],found:[]}
 const {draw}=render('llamacpp',{rpc})
 draw().click('Manage');draw().click('Cluster')
 const part=draw().parts.find(p=>p.tag.name==='Details')
 const inner=part.tag(part.props)
 const tree=inner.tag(inner.props)
 assert.match(JSON.stringify(tree),/Enable RPC/)
 assert.match(JSON.stringify(tree),/12.0.0/)
})

for(const mtp of [false,true])for(const tab of ['Models','Performance','Installation','Assistant','Service']){
 test('5.0.0 · Strata '+tab+' · MTP capability '+mtp,()=>{
  const {draw}=render('strata',{id:'sample',live:true,models:[{id:'sample',strata:{mtp}}],config:{tools:{},profiles:{}},fields:{ctx:['Context',512,8192],mtp:['Multi-token prediction (MTP)','toggle']},strataStatus:{metal:true,mtp:'Off'},authenticated:true},{active:'strata'})
  draw().click('Manage')
  draw().click(tab)
  const detail=draw().parts.find(n=>n.tag.name==='Details')
  const s=JSON.stringify(detail.tag(detail.props))
  if(tab==='Models')assert.equal(s.includes('Multi-token prediction (MTP)'),mtp)
  if(tab==='Performance')assert.equal(s.includes('Compare MTP'),mtp)
  if(tab==='Service')assert.match(s,/Metal confirmed/)
 })
}

for(const phase of ['Joining cluster','Restoring model','Loading model','Switching model'])test('5.0.9 · EXO overview · '+phase,()=>{
 const {draw}=render('exo',{role:'main'},{busy:true,phaseKey:'exo',stage:phase+' · EXO'})
 const button=draw().buttons.find(b=>b.children[0]===phase+'…')
 assert.ok(button?.props.disabled)
 assert.equal(button.props.className,'limwaiting')
})

for(const key of ['colibri','ollama','lmstudio','llamacpp','omlx','unsloth','exo','strata'])
 test('5.1.0 · Overview keeps shutdown controls locked for '+key,()=>{
  for(const phase of ['Unloading model','Stopping service','Waiting for shutdown','Shutting down','Draining backend','Checking saved state']){
   const {draw}=render(key,{role:'main'},{busy:true,phaseKey:key,stage:phase+' · '+key,stopMs:phase==='Draining backend'?10:undefined})
   const button=draw().buttons.find(b=>b.children[0]==='Stopping…')
   assert.ok(button?.props.disabled,phase)
   assert.equal(button.props.className,'limwaiting')
  }
 })
test('6 · shared library renders inside Overview with metadata and refresh controls',async()=>{
 const paths={models:'/tmp/test/LLMs',engines:'/tmp/test/Engines'}
 const data={library:'/tmp/test',libraryExists:true,paths,libraryRows:[{
   path:'/tmp/test/LLMs/model',name:'sample',data:{arch:'llama',format:'MLX',bytes:1234},status:{omlx:'Compatible'},reason:{omlx:'Recognized'}
 }]}
 const {draw,log}=render('omlx',{},data)
 const view=draw()
 const part=view.parts.find(x=>x.tag.name==='LibraryPanel')
 assert.ok(part)
 const node=part.tag(part.props)
 const labels=[],buttons=[]
 function walk(x){
   if(Array.isArray(x))return x.forEach(walk)
   if(typeof x==='string')labels.push(x)
   if(x?.tag==='button')buttons.push(x)
   if(x?.children)walk(x.children)
 }
 walk(node)
 assert.ok(labels.includes('Model status guide'))
 assert.ok(labels.filter(v=>v==='Available').length>=2)
 assert.ok(labels.some(x=>x.includes('Load to verify')))
 assert.ok(!labels.includes('Check compatibility'))
 assert.ok(labels.includes('Technical details'))
 assert.ok(labels.includes('oMLX · Compatible · Recognized'))
 assert.ok(labels.includes('Open in Finder'))
 await buttons.find(x=>x.children[0]==='Refresh library').props.onClick()
 assert.equal(log.at(-1).action,'libraryScan')
})
test('6.0.1 · format navigation, independent tags, aliases and comparison controls',async()=>{
 const paths={models:'/tmp/LLMs',engines:'/tmp/Engines'}
 const row=(name,format,variant)=>({name,path:paths.models+'/'+name,data:{bytes:42,format,variant,kind:'Dense'},status:{},reason:{}})
 const data={library:'/tmp',libraryExists:true,paths,libraryRows:[
   {...row('Raw','GGUF',''),prepareGGUF:true,status:{colibri:'Preparation required'}},{...row('Native','Safetensors','Colibrì Native'),duplicate:true},
   {...row('Shared','Safetensors','MLX'),status:{exo:'Preparation required',omlx:'Verified'},exo:{suggestion:'owner/model',editable:true},duplicate:true}]}
 const {draw,log}=render('omlx',{},data)
 function controls(){
  const part=draw().parts.find(x=>x.tag.name==='LibraryPanel')
  const labels=[],buttons=[]
  function walk(x){
   if(Array.isArray(x))return x.forEach(walk)
   if(typeof x==='string')labels.push(x)
   if(x?.tag==='button')buttons.push(x)
   if(x?.children)walk(x.children)
  }
  walk(part.tag(part.props))
  return {click:label=>buttons.find(b=>b.children[0]===label).props.onClick(),labels,buttons}
 }
 const first=controls()
 assert.ok(first.labels.includes('Compare weights'))
 assert.ok(!first.buttons.some(b=>b.children[0]==='Colibrì'))
 first.click('Safetensors')
 assert.ok(!controls().labels.includes('/tmp/LLMs/Raw'))
 controls().click('MLX')
 assert.ok(!controls().labels.includes('/tmp/LLMs/Native'))
 assert.ok(controls().labels.includes('/tmp/LLMs/Shared'))
 assert.ok(!controls().labels.includes('Fill ID'))
 assert.ok(controls().labels.includes('Ready'))
 await controls().click('Prepare for EXO')
 assert.equal(log.at(-1).action,'libraryPrepare')
 assert.ok(controls().labels.some(v=>v.includes('Completed')))
 assert.equal(log.at(-1).engine,'exo')
 assert.equal(log.at(-1).path,'/tmp/LLMs/Shared')
 controls().click('Clear filters')
 assert.ok(controls().labels.includes('/tmp/LLMs/Raw'))
 await controls().click('Prepare for Colibrì')
 assert.equal(log.at(-1).engine,'colibri')
})

test('EXO · Startup model in Service saves a catalog ID with the node',async()=>{
 const {draw,log}=render('exo',{role:'main',namespace:'LIM-Home',online:true,startup:'ask',preferred:'',models:[{id:'owner/sample',label:'Example'}]})
 draw().click('Manage')
 function panel(){
   const details=draw().parts.find(x=>x.tag.name==='Details')
   const parts=[]
   function visit(x){
     if(Array.isArray(x))return x.forEach(visit)
     if(!x?.tag)return
     parts.push(x)
     visit(x.children)
   }
   visit(details.tag(details.props))
   const cluster=parts.find(x=>x.tag.name==='Cluster')
   visit(cluster.tag(cluster.props))
   return {select:(value,next)=>parts.find(x=>x.tag==='select'&&x.props.value===value).props.onChange({target:{value:next}}),
     save:parts.find(x=>x.tag==='button'&&x.children[0]==='Save node')}
 }
 panel().select('ask','preferred')
 assert.ok(panel().save.props.disabled)
 panel().select('','owner/sample')
 assert.ok(!panel().save.props.disabled)
 await panel().save.props.onClick()
 assert.equal(log.at(-1).action,'cluster')
 assert.equal(log.at(-1).startup,'preferred')
 assert.equal(log.at(-1).preferred,'owner/sample')
})

test('EXO · last shutdown warning is visible in Overview and EXO Service',()=>{
 const warning='EXO · Could not verify the saved stop.'
 const {draw}=render('exo',{role:'main'},{lastStop:{key:'exo',name:'EXO',ms:123,warning}})
 assert.ok(JSON.stringify(draw().tree).includes(warning))
 draw().click('Manage')
 assert.ok(JSON.stringify(draw().tree).includes(warning))
})
