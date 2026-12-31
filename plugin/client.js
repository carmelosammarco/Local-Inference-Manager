window.__ModuleLoader__.load({
  id: '@local/local-inference-manager',
  factory(require) {
    const { createElement: h, useState, useEffect, useRef, useMemo } = require('react')
    const css = `
.cm{box-sizing:border-box;width:100%;min-width:0;align-self:stretch;justify-self:stretch;--mint:#0e806e;--line:color-mix(in srgb,currentColor 14%,transparent);--dim:color-mix(in srgb,currentColor 70%,transparent);--wash:color-mix(in srgb,currentColor 4%,transparent);--tint:color-mix(in srgb,#1ab99c 10%,transparent);display:grid;grid-template-columns:minmax(0,1fr);gap:16px;max-width:1020px;font:14px/1.45 -apple-system,BlinkMacSystemFont,Arial,sans-serif;font-variant-numeric:tabular-nums;container-type:inline-size}
.cm *{min-width:0;box-sizing:border-box;overflow-wrap:anywhere}
.cm h2,.cm h3,.cm p{margin:0;color:inherit}
.cm h3{font-size:16px;letter-spacing:-.3px;font-weight:650}
.cm small{display:block;color:var(--dim);font-size:12px;line-height:1.55}
.cm .row,.cm .split{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
.cm .split{justify-content:space-between}
.cm .stack,.cm section{display:grid;gap:14px}
.cm section{padding:18px;border:1px solid var(--line);border-radius:16px}
.cm button,.cm select,.cm input{font:inherit;color:inherit;max-width:100%;border:1px solid var(--line);background:var(--wash);padding:9px 12px;border-radius:10px;line-height:1.25}
.cm button,.cm select,.cm summary,.cm .switch{cursor:pointer}
.cm button{font-weight:550;font-size:13px;transition:background .16s}
.cm button:hover:enabled{background:var(--tint);box-shadow:inset 0 0 0 1px #249b87}
.cm button:disabled,.cm input:disabled{opacity:.45;cursor:default}
.cm :focus-visible{outline:2px solid #21aa91;outline-offset:3px}
.cm button.primary,.cm button.primary:hover:enabled{background:#087562;color:white;border:1px solid transparent}
.cm .pill{display:inline-flex;align-items:center;gap:6px;border-radius:20px;padding:4px 9px;border:1px solid var(--line);font-size:11px;font-weight:600;background:var(--wash)}
.cm .live{background:#1bcf9322;border-color:#30bb9080}
.cm .stats,.cm .grid,.cm .duo{display:grid;gap:12px;grid-template-columns:repeat(3,minmax(0,1fr))}
.cm .duo{grid-template-columns:repeat(2,minmax(0,1fr))}
.cm .stats{grid-template-columns:repeat(4,minmax(0,1fr));border-top:1px solid var(--line);padding-top:12px}
.cm .stat strong{font-size:18px;font-weight:550}
.cm .note,.cm .warn,.cm .status{padding:12px 14px;border:1px solid #27ae9755;background:var(--tint);border-radius:12px}
.cm .warn{background:#f4a32b14;border-color:#dd9b3b77}
.cm .field{display:grid;align-content:start;gap:5px;font-weight:550;font-size:13px}
.cm .field small{font-weight:400}
.cm input,.cm select{width:100%;font-weight:400;font-size:14px}
.cm .switch{display:flex;justify-content:space-between;align-items:center;gap:12px;border:1px solid var(--line);padding:12px;border-radius:12px}
.cm input[type=checkbox]{appearance:none;flex:none;width:36px;height:21px;border-radius:20px;position:relative;background:#878e974f;padding:0;cursor:pointer}
.cm input[type=checkbox]:checked{background:#0b8d73}
.cm input[type=checkbox]:before{position:absolute;content:'';top:2px;left:2px;width:15px;height:15px;border-radius:50%;background:white;box-shadow:0 1px 3px #0004}
.cm input[type=checkbox]:checked:before{left:17px}
.cm .model{padding:14px;border-radius:14px;border:1px solid var(--line);display:grid;gap:9px}
.cm .model.current{border-color:#20ab9299;background:var(--tint)}
.cm .model strong{font-weight:600}
.cm .micro{font-size:11px;text-transform:uppercase;letter-spacing:1.25px;color:var(--dim)}
.cm .mono{font:12px/1.55 ui-monospace,Menlo,monospace;color:var(--dim);user-select:text}
.cm summary{font-weight:600;padding:5px 0}
.cm details[open] summary{margin-bottom:10px}
.cm .rule{height:1px;background:var(--line)}
.cm .footer{position:sticky;bottom:8px;z-index:2;background:light-dark(#fff,#212629);box-shadow:0 4px 24px #0002;border-radius:13px;border:1px solid var(--line);padding:12px;backdrop-filter:blur(20px)}
.cm pre{white-space:pre-wrap;max-height:230px;overflow:auto;background:var(--wash);font:12px/1.5 monospace;padding:12px;border-radius:12px}
.cm .meter{height:6px;overflow:hidden;border-radius:12px;background:var(--line);margin:7px 0}
.cm .meter div{height:100%;background:#1fbc9b;border-radius:12px}
.cm .surface{border:1px solid var(--line);border-radius:16px;padding:17px;display:grid;gap:14px;background:linear-gradient(125deg,var(--wash),transparent)}
.cm .surface .micro{font-weight:650}
.cm .emblem{display:grid;place-items:center;flex:none;width:39px;height:39px;background:var(--tint);border-radius:12px;color:light-dark(#087562,#88e6cb)}
.cm .choices{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}
.cm .choices button{position:relative;text-align:left;display:flex;flex-direction:column;justify-content:flex-start;gap:8px;padding:13px;border-radius:13px;background:transparent}
.cm .choices button strong{padding-right:17px;line-height:1.35}
.cm .choices button:after{content:'';position:absolute;right:11px;top:15px;width:10px;height:10px;border-radius:50%;border:1px solid var(--dim)}
.cm .choices button[aria-pressed=true]{background:var(--tint);border-color:#19aa91}
.cm .choices button[aria-pressed=true]:after{background:#087562;box-shadow:inset 0 0 0 2px #fff;border-color:#087562}
.cm .choices small{font-weight:400}
.cm .tiles{display:grid;gap:10px;grid-template-columns:repeat(3,minmax(0,1fr))}
.cm .tiles .stat{background:var(--wash);padding:12px;border-radius:12px;display:grid;gap:5px;align-content:start}
.cm .tiles strong{font-size:15px;line-height:1.25;font-weight:600}
.cm button.danger{color:light-dark(#b5312b,#ffa9a2);border-color:#e05c5855;background:#e05c5810}
.cm .surface details{border-top:1px solid var(--line);padding-top:8px}
.cm .surface select,.cm .surface input{background-color:var(--wash)}
.cm .budgets{display:flex;flex-wrap:wrap;gap:6px}
.cm .budgets button{flex:1 0 auto}
.cm .budgets button[aria-pressed=true]{background:var(--tint);box-shadow:inset 0 0 0 1px #19aa91}
.cm .expertRows{display:grid;gap:10px}
.cm .expertLine{display:grid;grid-template-columns:1fr 1fr 1fr .9fr;gap:8px;align-items:center;font-size:13px;font-variant-numeric:tabular-nums}
.cm .expertLine .meter{height:4px;margin:6px 0 0}
.cm .expertLine small{font-size:11px}
.cm .expertLine>div:not(:first-child){text-align:right}
.cm .expertLine .long .meter div{background:#6689dd}
.cm .expertLine+.expertLine{border-top:1px solid var(--line);padding-top:10px}
@container(max-width:415px){.cm .expertLine{font-size:12px;gap:4px}.cm .budgets button{padding:9px}}
@container(max-width:620px){.cm .choices{grid-template-columns:1fr}.cm .choices button{gap:3px}.cm .tiles{grid-template-columns:1fr 1fr}.cm .surface{padding:13px}}
@container(max-width:620px){.cm .grid,.cm .stats{grid-template-columns:1fr 1fr}.cm section{padding:15px}.cm .duo{grid-template-columns:1fr}}
@container(max-width:415px){.cm .grid{grid-template-columns:1fr}}
`
    const el = (className, ...kids) => h('div', { className }, ...kids)
    const hint = (...text) => h('small', null, ...text)
    const title = (text) => h('h3', null, text)
    const strong = (text) => h('strong', null, text)
    const pill = (text, live) => h('span', { className: 'pill' + (live ? ' live' : '') }, text)
    const fmt = (n, d = 0) =>
      Number.isFinite(n) ? n.toLocaleString('en-US', { maximumFractionDigits: d }) : '—'
    const stat = (label, value) => el('stat', hint(label), strong(value))
    const fold = (label, ...kids) => h('details', null, h('summary', null, label), el('stack', ...kids))
    const route = '/api/colibri-engine-manager'
    async function request(data, monitor = false) {
      const background=data?.op==='lim'&&(['start','restart','join','joinLocal','switchLocal','restoreEngine','libraryPrepare','libraryCompare'].includes(data.action)||['strata','llamacpp'].includes(data.key)&&['syncLocal','calibrateExperts','compareMtpStrata','compare'].includes(data.action))
      let response=await sendPanel(background?{...data,background:true}:data,monitor)
      let failures=0
      while(response?.launchTicket){
        await new Promise(resolve=>setTimeout(resolve,failures?1600:950))
        try{
          response=await sendPanel({op:'lim',key:data.key,action:'rpcJob',ticket:response.launchTicket,sessionId:data.sessionId})
          failures=0
        }catch(e){
          if(!(e instanceof TypeError||e.name==='TimeoutError')||++failures>4)throw e
        }
      }
      return response
    }
    async function sendPanel(data, monitor = false) {
      // Only status reads may time out and retry. Never replay a launch.
      const probe=data?.action==='rpcJob'||data?.progressOnly
      const res = await fetch(route, {
        ...(probe&&typeof AbortSignal!=='undefined'&&AbortSignal.timeout?{signal:AbortSignal.timeout(4500)}:{}),
        method: data ? 'POST' : 'GET',
        headers: {
          ...(monitor ? { 'x-colibri-metrics': '1' } : {}),
          'x-colibri-panel': '1',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(data),
      })
      const result = await res.json()
      if (!res.ok) throw Error(result.error || 'Panel unavailable')
      return result
    }
    function SaveReply({ messageId, sessionId, sourceId }) {
      const id = sessionId || sourceId
      const dialog = useRef(null)
      const [name, setName] = useState('response.md')
      const [root, setRoot] = useState('')
      const [busy, setBusy] = useState(false)
      const [status, setStatus] = useState('')
      if (!id || !messageId) return null
      async function run(op) {
        setBusy(true)
        setStatus('')
        try {
          if (op === 'destination') {
            setRoot('')
            dialog.current.showModal()
          }
          const result = await request({ op, sessionId: id, messageId, root, filename: name })
          if (result.root) setRoot(result.root)
          if (result.saved) {
            setRoot('')
            setStatus('Saved · ' + result.saved)
          }
        } catch (e) {
          setStatus(e.message)
        } finally {
          setBusy(false)
        }
      }
      const style = {
        border: '1px solid #84989566',
        borderRadius: 8,
        padding: '7px 12px',
        color: 'inherit',
        cursor: 'pointer',
        background: 'transparent',
      }
      return h(
        'span',
        null,
        h(
          'button',
          {
            type: 'button',
            title: 'Save response to project',
            'aria-label': 'Save response to project',
            onClick: () => run('destination'),
            disabled: busy,
            style: { ...style, border: 0, padding: '4px 7px', fontSize: 12 },
          },
          '↓ Save',
        ),
        h(
          'dialog',
          {
            ref: dialog,
            style: {
              colorScheme: 'light dark',
              borderRadius: 16,
              border: '1px solid #80959066',
              padding: 22,
              width: 'min(440px,92vw)',
              boxShadow: '0 16px 70px #0004',
              margin: 'auto',
            },
            onCancel: (e) => {
              if (busy) e.preventDefault()
            },
          },
          h(
            'form',
            {
              onSubmit: (e) => {
                e.preventDefault()
                if (!busy && root) run('export')
              },
              style: { display: 'grid', gap: 14, fontSize: 14 },
            },
            h('strong', null, 'Save response to project'),
            h(
              'small',
              null,
              'Save the Markdown text as it is, without asking the model to rewrite it. Existing files remain unchanged.',
            ),
            root && h('small', { style: { overflowWrap: 'anywhere' } }, root),
            root &&
              h('input', {
                'aria-label': 'File name',
                style: { ...style, cursor: 'text' },
                required: true,
                value: name,
                onChange: (e) => setName(e.target.value),
                disabled: busy,
              }),
            h('div', { role: 'status' }, busy ? 'Please wait…' : status),
            h(
              'div',
              { style: { display: 'flex', justifyContent: 'flex-end', gap: 8 } },
              h(
                'button',
                { type: 'button', style, disabled: busy, onClick: () => dialog.current.close() },
                'Close',
              ),
              root &&
                h(
                  'button',
                  {
                    type: 'submit',
                    style: { ...style, background: '#087767', color: 'white' },
                    disabled: busy,
                  },
                  'Create file',
                ),
            ),
          ),
        ),
      )
    }
    const limStyles =
      css +
      `
.cm.lim :is(button,a,summary,select,input):focus-visible{outline:2px solid var(--mint);outline-offset:3px}
.cm.lim .limgrid.limExpertGrid{grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
@container(max-width:680px){.cm.lim .limgrid.limExpertGrid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@container(max-width:450px){.cm.lim .limgrid.limExpertGrid{grid-template-columns:1fr}}
.cm.lim .limcard44,.cm.lim .limcard44>*{min-width:0;overflow-wrap:anywhere}
.cm.lim .limexo .limmetrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));gap:8px}
.cm.lim .limexo .limmetrics>.stack,.cm.lim .limpaths{padding:10px 12px;border-radius:12px;background:var(--wash);gap:4px;overflow-wrap:anywhere}
.cm.lim .limexo .clusterbtn{width:100%;min-height:44px;font-weight:650;font-size:14px}

.cm.lim .limpaths summary{cursor:pointer;font-weight:600}
.cm.lim .limpaths[open]>*{margin-bottom:8px}
.cm.lim .limlinks .limlink441{flex:1 1 152px;border:1px solid var(--line);border-radius:10px;text-decoration:none;padding:10px;text-align:center;background:var(--wash)}
.cm.lim .limlinks .limlink441:hover{background:var(--tint);border-color:var(--mint)}
.cm.lim .limcard44{padding:16px;border:1px solid var(--line);border-radius:16px;background:linear-gradient(122deg,var(--tint),transparent 82%);grid-template-columns:minmax(0,1fr);gap:12px}
.cm.lim .limchecks44{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,165px),1fr));gap:7px}
.cm.lim .limchecks44 small{border-radius:8px;padding:7px 10px;background:var(--wash)}
.cm.lim .limcard44 select{width:100%;text-overflow:ellipsis}
.cm.lim .limProtection{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}
.cm.lim .limProtection select{width:auto;max-width:100%}
.cm.lim .limcard44 button:focus-visible{outline:2px solid var(--mint);outline-offset:3px}
@container(max-width:390px){.cm.lim .limcard44 .row>button{flex:1 1 100%}}


@container(min-width:780px){
  .cm.lim .limexo.limdual{grid-template-columns:repeat(2,minmax(0,1fr));align-items:stretch}
  .cm.lim .limexo.limdual .limpaths{grid-column:1/-1}
  .cm.lim .limexo.limdual>.limcard44{padding:20px;align-content:space-between}
  .cm.lim .limtabs button{min-height:38px}
  .cm.lim .limcards{gap:16px}
  .cm.lim .limcard{padding:19px}
  .cm.lim .limcard h3{font-size:17px}
  .cm.lim small{font-size:13px}
}
.cm.lim .limcards .limcard{padding:20px;gap:18px;border-radius:20px}
.cm.lim .limcards .limcardhead{display:grid;grid-template-columns:1fr;gap:14px}
.cm.lim .limcardhead .limrow{gap:13px;flex-wrap:nowrap}
.cm.lim .limcards .limcardhead h3{font-size:clamp(20px,2.1cqw,26px);font-weight:680;line-height:1.13;letter-spacing:-.7px}
.cm.lim .limcardhead .limmark{height:44px;width:44px;flex:none;border-radius:14px}
.cm.lim .limcardhead .limmark svg{height:28px;width:28px}
.cm.lim .limcards .limcard .limpower{max-width:none;grid-template-columns:1fr 1fr}
.cm.lim .limcards .limcard .tail{border:0;padding:0}
.cm.lim .limcards .limcard .limpower button{min-height:41px;padding:8px 4px;font-weight:600}
.cm.lim .limcards .limcard button.limon:disabled{background:var(--wash);border-color:var(--line);color:inherit}
.cm.lim .e46{padding:16px;display:grid;gap:12px;border:1px solid var(--line);border-radius:16px;background:linear-gradient(115deg,#1684bb0d,transparent)}
.cm.lim .e46 progress{width:100%;height:9px;accent-color:#078266}
.cm.lim .e46 .row{gap:6px}
.lim{width:100%;max-width:1200px;margin:0 auto;gap:18px;container-type:inline-size;font-size:13px;font-variant-numeric:tabular-nums}
.lim .limmast{background:linear-gradient(112deg,#0d252c 0%,#10434a 70%,#106761);border-radius:20px;color:#edfffc;padding:24px;position:relative;overflow:hidden;isolation:isolate;--dim:#b3d8d5;--line:#ffffff33}
.lim .limupdates{margin-top:13px;font-size:13px}
.lim .limver{display:inline-flex;align-items:center;gap:8px;font-size:12px;border-radius:20px;padding:5px 11px;font-weight:550}
.lim .limver i{width:7px;height:7px;border-radius:50%;background:#a5e3d6}
.lim .limver i.fresh,.lim501gear.limfresh:after{background:#70e8ff;box-shadow:0 0 0 3px #30cdff24}
.lim .limver i.warn{background:#ffcf80}
.lim .limupdatebox{display:grid;gap:8px;margin-top:10px;padding:14px 16px;border:1px solid #78ddd852;border-radius:13px;background:#051a23a8;overflow-wrap:anywhere}
.lim .limupdatebox :is(small,a,.hint,.limtoggle){color:#d4f4ef}
.lim .limupdatebox a{text-decoration:underline;text-underline-offset:3px}
.lim .limupdatebox pre{max-height:200px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px;line-height:1.6;margin:0;color:#d4f4ef}
.lim .limupdatebox [role=status]:empty{display:none}
.lim501gear.limfresh{position:relative}
.lim501gear.limfresh:after{content:'';position:absolute;right:1px;top:1px;width:7px;height:7px;border-radius:50%;border:1px solid #126b78}

.lim .limstartup{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(224px,100%),1fr));gap:12px;margin:16px 0 0}
.lim .limstartup>div{display:grid;align-content:start;gap:6px;border:1px solid #ffffff29;background:#061f254d;border-radius:12px;padding:13px}
.lim .limstartup small{line-height:1.45;color:#c5e0dc}
.lim .limstartup input:checked{background:#10896b;box-shadow:0 0 0 1px #74edc0}
.lim .limstartup input:focus-visible{outline:2px solid #adf6d8;outline-offset:3px}
.limmast>svg{position:absolute;right:-46px;top:-35px;width:365px;z-index:-1;opacity:.53}
.lim .limmast h2{font-size:clamp(23px,4cqw,35px);font-weight:620;letter-spacing:-1px;margin:12px 0 6px;line-height:1.15}
.lim .limmast button{background:#102e36bd;color:white;border:1px solid #ffffff44}
.lim .limmast button.primary{background:#adf6d8;color:#0c4239}
.lim .eyebrow{letter-spacing:1.5px;font-weight:650;font-size:10px;text-transform:uppercase}
.lim .limmast .eyebrow{color:#9bedcd}
.lim .limcards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(292px,100%),1fr));gap:12px}
.lim .limcard{display:flex;flex-direction:column;gap:14px;border:1px solid var(--line);border-radius:16px;padding:17px;background:linear-gradient(126deg,var(--wash),transparent)}
.lim .limadvanced{padding:12px 14px;border:1px solid var(--line);border-radius:13px;background:var(--wash)}
.lim .limadvanced summary{font-weight:600;cursor:pointer}
.lim .limadvanced[open] summary{margin-bottom:14px}
.cm.lim .limcardhead{display:grid;grid-template-columns:minmax(0,1fr);justify-items:start;gap:8px}

.lim .limcard .tail{margin-top:auto}
.lim .limcard{gap:11px}
.lim .limstate{border-radius:20px;padding:4px 10px;background:var(--wash);font-weight:600}
.lim .limlink441{font-weight:600;color:inherit;text-decoration:underline;text-underline-offset:4px;justify-self:start}
.lim .limcard .tail{border-top:1px solid var(--line);padding-top:12px}
.cm.lim .limcard .tail .limpower{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,100px),1fr));gap:8px;width:100%}
.cm.lim .limpower button{min-height:38px;min-width:0;white-space:normal}
.cm.lim button.limoff,.cm.lim button.limoff:hover:enabled{color:white;background:#b42331;border-color:#b42331}
.cm.lim button.limoff:hover:enabled{background:#971927}
.cm.lim button.limon,.cm.lim button.limon:hover:enabled{color:white;background:#087562;border-color:#087562}
.cm.lim button.limon:hover:enabled{background:#065f4f}
.cm.lim .limpower button.limwaiting:disabled{background:#ffdfa8;border-color:#db9330;color:#663900;opacity:1}
.lim .limcard[data-state=ready][data-tone=idle]{border-color:color-mix(in srgb,#4389dc 26%,var(--line))}
.cm.lim .limsection451{display:flex;align-items:center;gap:9px;font-size:15px;letter-spacing:-.25px}
.cm.lim .limsection451 .limsmall{padding:3px 9px;border-radius:20px;background:var(--wash);font-weight:650;font-variant-numeric:tabular-nums}
.cm.lim .limsection451:after{content:'';flex:1;height:1px;background:var(--line)}
.cm.lim .limstate{background:color-mix(in srgb,var(--state,#718096) 11%,transparent);border:1px solid color-mix(in srgb,var(--state,#718096) 23%,transparent)}
.cm.lim .limcard{box-shadow:0 3px 10px #021d3310;transition:border-color .15s,box-shadow .15s}
/* State accents never participate in grid sizing. */
.cm.lim .limcard{position:relative;isolation:isolate}
.cm.lim .limcard[data-tone=live]{
  border-color:#12ad91;background:radial-gradient(ellipse at 4% 0%,#14c59324,transparent 72%),linear-gradient(115deg,#11a4770b,#16c6cc09);
  box-shadow:0 4px 20px #02987622,inset 0 0 23px #11c8a00c}
.cm.lim .limcard[data-tone=live] h3{color:color-mix(in srgb,currentColor 78%,#0bb297);text-shadow:0 0 14px #11d2a934}
.cm.lim .limcard[data-tone=live] .limstate{--state:#08ad83!important}
.cm.lim .limcard[data-tone=pending] .limstate{--state:#de9420!important}
.cm.lim .limcard[data-tone=error] .limstate{--state:#df574d!important}
.cm.lim .limcard[data-tone=live] .limdot{position:relative}
.cm.lim .limcard[data-tone=live] .limdot:after{content:'';position:absolute;inset:-3px;border-radius:50%;border:1px solid #0bb98e88}
.cm.lim .limcard[data-tone=pending]{border-color:#dd9426;background:linear-gradient(125deg,#ffa92820,transparent);box-shadow:0 3px 15px #e58b1020}
.cm.lim .limcard[data-tone=error]{border-color:#e05d61;background:linear-gradient(125deg,#ed485719,transparent);box-shadow:0 3px 14px #bd33421a}
@supports (mask-composite:exclude){
  .cm.lim .limcard[data-tone=live]:before{
    content:'';position:absolute;pointer-events:none;inset:-1px;border-radius:inherit;padding:2px;
    background:linear-gradient(120deg,#0aab73,#36ddbf 38%,#0ca6b7 74%,#0d9e78);
    mask:linear-gradient(white 0 0) content-box,linear-gradient(white 0 0);mask-composite:exclude}
}
@keyframes lim467Pulse{0%,100%{opacity:.3;transform:scale(.8)}50%{opacity:1;transform:scale(1.16)}}
@keyframes lim467Trace{to{offset-distance:100%}}
@keyframes lim467Warn{from{opacity:0}35%{opacity:1}to{opacity:0}}
@media(prefers-reduced-motion:no-preference){
  .cm.lim .limcard[data-tone=live] .limdot:after{animation:lim467Pulse 3.8s ease-in-out infinite}
  .cm.lim .limcard[data-tone=error]:after{content:'';pointer-events:none;position:absolute;inset:0;border-radius:inherit;box-shadow:0 0 20px #e8384655;opacity:0;animation:lim467Warn .65s ease-out}
  @supports (offset-path:inset(0 round 20px)){
    .cm.lim .limcard[data-trace=true]:after{
      content:'';position:absolute;pointer-events:none;top:0;left:0;width:38px;height:3px;border-radius:100%;
      background:linear-gradient(90deg,transparent,#ffb530 62%,#fff5b4);box-shadow:2px 0 9px #ffa30088;
      offset-path:inset(0 round 19px);offset-anchor:80% 50%;animation:lim467Trace 2.8s linear infinite}
  }
}
.cm.lim .limmast>.limcurrent,.cm.lim .limsection451 small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cm.lim .limsection451 strong,.cm.lim .limsection451 .limsmall{flex:none}
.cm.lim .limsection451 small{letter-spacing:normal}
.cm.lim .limsection451:after{order:1}
.cm.lim .limsection451 small{order:2}
.cm.lim .limcard .limmark{box-shadow:inset 0 1px 2px #ffffff42,0 2px 6px #0414221a}
.cm.lim .limcard:focus-within{box-shadow:0 0 0 2px #41b79c55}
.cm.lim .limlinks{align-items:stretch}
.cm.lim .limlinks .limlink441{display:flex;align-items:center;justify-content:center;flex-basis:130px;color:inherit;background:#448cec12;border-color:#448cec45}
.cm.lim .limtabs{border-radius:13px;border:1px solid var(--line);background:var(--wash);padding:5px}
.cm.lim .limtabs button{flex:1 1 auto;padding:9px 5px}
.cm.lim .limtabs button[aria-pressed=true]{color:white;background:#12675e;box-shadow:0 2px 5px #05251e17}
@container(max-width:520px){.cm.lim .limmast{padding:17px}.cm.lim .limmast>svg{opacity:.22}}
@media(prefers-reduced-motion:reduce){.cm.lim .limcard,.cm.lim button{transition:none}}
.cm.lim .limmast>.limcurrent.limtransfer{white-space:normal;font-variant-numeric:tabular-nums;color:inherit}
.cm.lim .limrpc492{font-variant-numeric:tabular-nums;gap:8px}
.cm.lim .limrpc492 .limpeer492{gap:7px;padding-top:10px;border-top:1px solid var(--line)}
.cm.lim .limrpc492 .limnumbers492{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:7px}
.cm.lim .limrpc492 .limmetric492{background:var(--wash);padding:10px;border-radius:10px;display:grid;gap:3px}
.cm.lim .limrpc492 .limmetric492 strong{font-size:15px}
.lim .limcard44 code{display:block;white-space:pre-wrap;padding:10px;border-radius:10px;background:var(--wash)}
.lim .limmark{width:37px;height:37px;color:white;border-radius:12px;display:grid;place-items:center;flex:none;box-shadow:inset 0 0 0 1px #ffffff30}
.lim .limmark svg{width:24px;height:24px}
.lim .limrow{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.lim .limdot,.limchip i{display:inline-block;width:8px;height:8px;border-radius:50%;flex:none}
.lim .limstate{display:inline-flex;align-items:center;gap:7px;line-height:1.5;font-size:12px}
.lim .limsmall{font-size:11px;opacity:.74}
.lim .limSupportGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,255px),1fr));gap:10px}
.lim .limSupport{display:flex;flex-direction:column;gap:8px;min-width:0;padding:13px;border:1px solid var(--line);border-radius:12px;background:var(--wash)}
.lim .limSupport .split{display:flex;flex-wrap:wrap;align-items:center;gap:7px}
.lim .limSupport .row{margin-top:auto}
.lim .limSupport small{line-height:1.55}
.lim .limFilters{display:grid;gap:10px;padding:14px;background:var(--wash);border:1px solid var(--line);border-radius:14px}
.lim .limFilters .row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.lim .limFilters strong{min-width:72px;font-size:12px}
.lim .limFilters button[aria-pressed=true]{color:inherit;background:rgba(20,184,135,.16);border-color:#14b887}
.lim .limLibrary .limModelRow{border-left:3px solid #17ac91;overflow-wrap:anywhere}
.lim .limLibrary .limModelRow[open]{border-left-color:#4282dc}
.lim .limLibrary .limfield input{min-width:0;width:100%;box-sizing:border-box}
.lim .limfold{padding:0 15px;border:1px solid var(--line);border-radius:14px;background:var(--wash)}
.lim .limfold>summary{padding:13px 0;font-weight:600;line-height:1.45}
.lim .limfold[open]>summary{border-bottom:1px solid var(--line);margin:0 0 14px}
.lim .limfold>.stack{padding-bottom:15px}
.lim .limfold>summary:focus-visible{outline:2px solid #17ac91;outline-offset:2px}
.lim .limtabs{display:flex;flex-wrap:wrap;gap:5px;border-bottom:1px solid var(--line);padding-bottom:10px}
.lim .limtabs button{border:1px solid transparent;background:none;padding:7px 10px}
.lim .limtabs button[aria-pressed=true]{background:var(--tint);box-shadow:inset 0 -2px #1dbb92}
.lim .limgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(180px,100%),1fr));gap:12px}
.lim .limmetrics{grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}
.lim .limmetrics b{font-size:clamp(13px,2.1cqw,17px)}
.lim .limmetrics .limstat{padding:9px 10px}
.lim .limfield{display:grid;gap:5px;font-size:12px;font-weight:550;align-content:start}
.lim .limfield input,.lim .limfield select{width:100%;font-size:13px;font-weight:400}
.lim .limtoggle{display:flex;align-items:center;gap:9px;font-weight:500;cursor:pointer}
.lim .limtoggle input{appearance:none;min-width:32px;width:32px;height:19px;border:none;border-radius:20px;background:#85949888;padding:3px;cursor:pointer;margin:0}
.lim .limtoggle input:after{content:'';display:block;width:13px;height:13px;border-radius:50%;background:#fff;box-shadow:0 1px 3px #0002}
.lim .limtoggle input:checked{background:#098566}
.lim .limtoggle input:checked:after{transform:translateX(13px)}
.lim .limstat{padding:12px;background:var(--wash);border-radius:12px}
.lim .limstat b{font-size:19px;letter-spacing:-.6px}
.lim .limmetrics .limstat b{font-size:clamp(14px,2.4cqw,18px);letter-spacing:-.35px}
.lim .limmetrics .limstat{min-width:0}
.lim .limnote,.lim .limfield,.lim .limcard{overflow-wrap:anywhere;min-width:0}
.lim .limgrid,.lim .limrow,.lim .limfield select{min-width:0}
.lim .limfield select{max-width:100%;text-overflow:ellipsis}
.lim .limmetrics.limfour{grid-template-columns:repeat(4,minmax(0,1fr))}
.lim .limintro:empty{display:none}
@container(max-width:500px){
.lim .limmetrics.limfour{grid-template-columns:repeat(2,minmax(0,1fr))}
.lim .limtabs{display:grid;grid-template-columns:repeat(6,minmax(0,1fr))}
.lim .limtabs button{grid-column:span 2}
.lim .limtabs:not(:has(button:nth-child(6))) button:nth-last-child(-n+2){grid-column:span 3}
.lim .limtabs:has(button:nth-child(6)) button{grid-column:span 2;min-width:0;overflow-wrap:anywhere}
}
.lim .limtabs button:focus-visible,.lim button:focus-visible{outline:2px solid #17ac91;outline-offset:2px}
@container(max-width:365px){.lim .limmetrics .limstat{padding:9px 7px}.lim .limmetrics .limstat b{font-size:13px}.lim .limtabs{gap:3px}.lim .limtabs button{padding:7px 8px}}
@media(prefers-reduced-motion:reduce){.lim .limbar{animation:none}}
.lim .limnote{border-left:3px solid #1cb98a;border-radius:6px;padding:10px 13px;background:var(--tint);line-height:1.55}
.lim .limnote.bad{background:#e79d3817;border-color:#e89530}
.lim .limbar{height:3px;background:linear-gradient(90deg,transparent,#5adab8,transparent);background-size:50% 100%;background-repeat:no-repeat;animation:limwait 1.4s linear infinite}
@keyframes limwait{from{background-position:-100%}to{background-position:200%}}
.limchip{display:inline-flex;align-items:center;gap:6px;color:inherit;background:transparent;border:none;font:inherit;cursor:pointer;padding:4px 7px;border-radius:7px;white-space:nowrap}
.limprofile{font-size:11px;line-height:1.55;border-radius:6px;padding:1px 5px;background:#8194ab20;white-space:nowrap;max-width:10em;overflow:hidden;text-overflow:ellipsis}
.limprofile[data-tools=true]{background:#e2a23524;color:inherit}
.limchip{min-width:0}
@media(max-width:900px){.limprofile{max-width:6em}.lim-control .limmodel{max-width:17vw}}
.lim-control{display:inline-flex;align-items:center;min-width:0;gap:3px}
.limmodel{display:inline-flex;align-items:center;gap:6px;max-width:min(230px,31vw);min-width:0;border:none;background:transparent;color:inherit;font:inherit;cursor:pointer;padding:4px 6px;border-radius:7px}
.limmodel span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.limmodel:hover{background:#83959d22}
.limmodel i{height:8px;width:8px;border-radius:100%;flex:none}
[data-lim-native="replaced"]:not(:disabled){display:none!important}
.lim-control[data-lim-locked] .limmodel{display:none!important}
.lim .limchoice{display:flex;width:100%;align-items:center;text-align:left;gap:10px;padding:12px;border-radius:12px}
.lim .limchoice>span:first-child{min-width:0;flex:1;overflow-wrap:anywhere}
.lim .limchoice .limstate{flex:none}
.lim .limchoice[data-loading=true]:disabled{opacity:1;color:inherit;border-color:#dea626;background:#e8a82c16}
.lim .limchoice[data-loaded=true]{border-color:#13a783;background:var(--tint)}
.lim .limchoice small{display:block;margin-top:3px}
.limchip:hover{background:#83959d22}
.lim .limquick{border-top:1px solid var(--line);padding-top:14px;gap:10px}
.lim .limchoices{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
.lim .limchoices button[aria-pressed=true]{border-color:#19aa88;background:var(--tint);box-shadow:inset 0 0 0 1px #19aa88;font-weight:600}
.lim-control .limchip,.lim-control .limmodel,.lim501gear{display:inline-flex;align-items:center;gap:6px;min-width:0;white-space:nowrap;cursor:pointer;background:transparent;color:inherit;border:0;border-radius:8px;padding:5px 7px;font:inherit}
.lim-control .limchip{flex:none}
.lim-control .limchip i{background:var(--tone);box-shadow:0 0 0 3px color-mix(in srgb,var(--tone) 14%,transparent)}
.lim-control .limmodel{max-width:min(225px,25vw)}
.lim501gear{flex:none;padding:6px;opacity:.8}
.lim-control>.lim501gear:hover,.lim-control>button[aria-expanded=true]{background:#84959d25;opacity:1}
.lim501pop,.lim501dash{position:fixed;inset:auto;margin:0;padding:14px;box-sizing:border-box;color:CanvasText;background:Canvas;border:1px solid color-mix(in srgb,currentColor 15%,transparent);box-shadow:0 16px 54px #07172926,0 3px 10px #0717290d;border-radius:18px;max-width:calc(100vw - 24px);z-index:2147483640;overflow:auto;overscroll-behavior:contain;text-align:left;white-space:normal;font:14px/1.4 -apple-system,BlinkMacSystemFont,Arial,sans-serif}
.lim501pop{width:804px;max-height:80vh;animation:lim501rise .14s ease-out}
.lim501pop .cm.lim{gap:10px}
.lim501pop .lim501grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.lim501pop .lim501grid button{display:flex;flex-direction:column;align-items:flex-start;gap:6px;text-align:left;padding:13px;border-radius:13px;background:var(--wash);font-size:14px}
.lim501pop .lim501grid button:disabled{opacity:.73}
.lim501pop .lim501grid button[data-on=true]{border-color:#1aaa8e99;background:linear-gradient(125deg,#11aa831a,#3598d30c);opacity:1}
.lim501pop .lim501grid button[data-pending=true]{border-color:#d9970a;background:#d9970a16;opacity:1}
.lim501pop .lim501grid .limmark,.lim501tip .limmark{height:30px;width:30px;border-radius:10px}
.lim501pop .lim501grid .limmark svg,.lim501tip .limmark svg{width:19px;height:19px}
.lim501status{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:500;color:var(--dim)}
.lim501status i{background:var(--tone);width:7px;height:7px;flex:none;border-radius:50%}
[data-pending=true] .lim501status i{animation:lim501pulse 1.3s infinite alternate}
.lim501models{width:430px}
.lim501models .limchoice{padding:10px 12px}
.lim501tip{width:348px;max-width:calc(100vw - 24px);max-height:calc(100vh - 28px);overflow:auto;pointer-events:auto;padding:16px;background:linear-gradient(145deg,color-mix(in srgb,var(--accent) 10%,Canvas),Canvas 55%);border-radius:16px}
.lim501tip .lim501summary{display:grid;gap:10px;grid-template-columns:repeat(2,minmax(0,1fr));border-top:1px solid var(--line);padding-top:12px}
.lim501tip .lim501summary strong{font-size:13px;font-weight:600;display:block}
.lim501pop .lim502progress{gap:7px}
.cm .lim505load{display:grid;gap:8px;padding:12px 14px;border:1px solid color-mix(in srgb,#d5962d 36%,var(--line));border-radius:14px;background:color-mix(in srgb,#d5962d 6%,transparent);font-size:13px}
.cm .lim505load .limbar{background-image:linear-gradient(90deg,transparent,#e6a735,transparent)}
.cm .lim505load strong{font-size:13px}
.cm .lim505load .split{gap:6px}
.lim501grid{position:relative}
.lim503wire{padding:9px 11px;background:color-mix(in srgb,#148e80 9%,transparent);border-radius:10px;font-size:12px;gap:4px!important}
.lim503wire small{font-size:11px;line-height:1.45}
.lim502peek{display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap;pointer-events:none;font-size:12px;line-height:1.35}
.lim502peek strong{color:light-dark(#08776b,#72e1ce)}
.lim502peek span{border-inline-start:1px solid #87999966;padding-inline-start:8px}
.lim501tip .lim501status{background:#13ad8212;border:1px solid #8797a336;border-radius:20px;padding:3px 8px}
.lim501pop .lim501grid strong{font-weight:620}
.lim501pop .lim501grid button:hover:enabled{background:var(--tint)}
.lim501tip .lim501summary small{font-size:11px;letter-spacing:.02em}
.lim501tip .lim501name{font:500 12px/1.4 ui-monospace,monospace;overflow-wrap:anywhere}
.lim501tip .lim501status{margin-left:auto}
.lim501dash{inset:0;margin:auto;padding:0;width:1180px;max-height:92vh;height:90vh}
.lim501dash::backdrop{background:#071d2655}
.lim501dash>header{position:sticky;top:0;z-index:20;background:Canvas;display:flex;align-items:center;justify-content:space-between;padding:12px 20px;border-bottom:1px solid #8797a336}
.lim501dash>header button{cursor:pointer;background:#14a38018;border:1px solid #14a38065;color:inherit;border-radius:9px;padding:7px 12px;font:inherit}
.lim501dash>section{padding:20px}
@media(max-width:735px){.lim501pop .lim501grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@keyframes lim501rise{from{opacity:0;transform:translateY(4px)}}
@keyframes lim501pulse{to{opacity:.4}}
@media(prefers-reduced-motion:reduce){.lim501pop,[data-pending=true] .lim501status i{animation:none}}
.lim button{line-height:1.35}
@media(prefers-reduced-motion:reduce){.lim .limbar{animation:none}}
`
    const limTitle = 'Local Inference Manager'
    const titles = {
      colibri: 'GGUF · Metal · MTP',
      ollama: 'Ollama catalog',
      lmstudio: 'GGUF · MLX',
      llamacpp: 'GGUF · llama-server',
      unsloth: 'Studio · Local API',
      splash: 'Metal · DFlash2',
      strata: 'Metal · Strata Desktop',
      exo: 'Cluster · Distributed MLX',
      omlx: 'MLX · Apple Silicon',
    }
    const marks = {
      colibri: ['#077f70', 'M3 5l9 3 8-3-7 8-2 7-2-8z M13 13l9-2'],
      ollama: ['#505b70', 'M6 9V3l3 5h6l3-5v6c5 7 0 12-6 12S1 16 6 9z M9 13h.2M15 13h.2M11 16h2'],
      lmstudio: ['#7159c3', 'M3 13v-2m4 6V7m5 14V3m5 14V7m4 6v-2'],
      llamacpp: ['#b15e28', 'M8 5l-6 7 6 7M16 5l6 7-6 7M14 4l-4 16'],
      unsloth: ['#b24a1f', 'M5 5v8a7 7 0 0 0 14 0V5M9 5v8a3 3 0 0 0 6 0V5'],
      splash: ['#0089bd','M2 9c4-8 9 8 15 0l4-5M2 15c4-8 9 8 15 0l4-5M6 20h8'],
      strata: ['#8159d9','M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5'],
      exo: ['#147a9c','M9 4h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 9v4M6 16v-3h12v3'],
      omlx: ['#285db4', 'M12 3a9 9 0 1 1-.01 0M12 7a5 5 0 1 1-.01 0M12 11v2'],
    }
    function mark(k) {
      const [color, d] = marks[k]
      return h(
        'div',
        { className: 'limmark', style: { background: color } },
        h(
          'svg',
          {
            viewBox: '0 0 24 24',
            fill: 'none',
            stroke: 'currentColor',
            strokeWidth: 1.75,
            strokeLinecap: 'round',
            strokeLinejoin: 'round',
            'aria-hidden': true,
          },
          h('path', { d }),
        ),
      )
    }
    const wave = () =>
      h(
        'svg',
        { viewBox: '0 0 360 232', fill: 'none', 'aria-hidden': true },
        ...Array.from({ length: 26 }, (_, i) =>
          h('path', {
            key: i,
            d:
              'M0 ' +
              (120 + i * 4) +
              ' C 115 ' +
              (255 - i * 6) +
              ' 165 ' +
              (-83 + i * 9) +
              ' 365 ' +
              (85 + i * 5),
            stroke: '#75f4c9',
            strokeWidth: 0.9,
            opacity: 0.35 + i / 48,
          }),
        ),
      )
    const action = (label, onClick, disabled = false, cls = '') =>
      h('button', { type: 'button', onClick, disabled, className: cls }, label)
    const note = (t, bad = false) =>
      t && h('div', { className: 'limnote' + (bad ? ' bad' : ''), role: 'status' }, t)
    const flag = (name, value, fn, disabled = false) =>
      h(
        'label',
        { className: 'limtoggle' },
        h('input', { type: 'checkbox', checked: !!value, disabled, onChange: (e) => fn(e.target.checked) }),
        name,
      )
    const field4 = (name, c) => h('label', { className: 'limfield' }, name, c)
    const input4 = (name, value, fn, placeholder = '', props = {}) =>
      field4(
        name,
        h('input', { value: value ?? '', placeholder, onChange: (e) => fn(e.target.value), ...props }),
      )
    const dropdown = (value, options, fn) =>
      h(
        'select',
        { value: value ?? '', onChange: (e) => fn(e.target.value) },
        ...options.map(([id, n]) => h('option', { key: id, value: id }, n)),
      )
    const gib4 = (v) => (Number.isFinite(v) ? fmt(v, 2) + ' GiB' : '—')
    const perf4 = (t) =>
      el(
        'stack',
        t.cold &&
          el(
            'limgrid',
            stat4('Service startup', fmt(t.setup / 1000, 2) + ' s'),
            stat4('First request', fmt(t.cold.ms / 1000, 2) + ' s'),
            stat4('Startup + response', fmt((t.setup + t.cold.ms) / 1000, 2) + ' s'),
          ),
        t.cold &&
          hint('The first request includes deferred loading. Subsequent medians use a warm model.'),
        t.skipped && hint(t.skipped),
        t.check &&
          el(
            'limnote' + (t.passed ? '' : ' bad'),
            (t.passed ? 'Verified · ' : 'To be verified · ') + t.check,
          ),
        t.idle &&
          el(
            'limgrid',
            stat4('Idle CPU', t.idle.cpu == null ? '—' : fmt(t.idle.cpu, 1) + ' %'),
            stat4('Footprint', gib4(t.idle.footprint)),
            stat4('RSS', gib4(t.idle.rss)),
            stat4('Swap Mac', gib4(t.idle.swap)),
          ),
        !t.check &&
          t.completed != null &&
          hint(
            t.completed
              ? 'End verified · marker received'
              : 'End not verified · check limit and response',
          ),
        (t.nativeRate > 0 || t.decodeRate > 0) &&
          hint(
            'Generation · ' +
              fmt(t.nativeRate || t.decodeRate, 1) +
              ' tok/s ' +
              (t.nativeRate ? 'reported' : 'Estimated by the flow'),
          ),
        hint(
          'Input processing · ' +
            (t.prefillMs > 0 ? fmt(t.prefillMs, 0) + ' ms' : t.prefillRate ? '' : 'N/A') +
            (t.prefillRate > 0 ? (t.prefillMs ? ' · ' : '') + fmt(t.prefillRate, 1) + ' tok/s' : ''),
        ),
      )
    function expertPanel(r,m,p,edit,update,call,btn,performanceOnly=false,trial){
      if(!m)return null
      const id=m.id,mode=p.moeMode||'auto',caps=r.moeCaps
      if(trial?.id===id)return el('stack limcard44',strong('Optimizing expert memory'),hint(trial.name),
        hint(trial.actual==null?'Waiting for the engine reading…':fmt(trial.actual)+' MiB reported'),
        hint('Temporary test. Your saved settings stay unchanged.'))
      const live=r.expertRun?.id===id?r.expertRun:null
      const last=r.expertLast?.id===id?r.expertLast:null
      const metrics=(s,title)=>s&&el('stack limcard44',
        el('split',strong(title),hint('Plan · '+s.strategy)),
        s.reason&&hint(s.reason),
        el('limgrid limmetrics',
          stat4('Target · MiB',s.target??'Auto'),
          stat4('Reported · MiB',s.actual==null?'—':fmt(s.actual)),
          stat4('Direct SSD reads',s.io||'—'),
          stat4('Warm slots',s.slots||'—'),
          stat4('Small batch hits',s.hits==null?'—':fmt(s.hits,1)+'%'),
          stat4('Direct reads · GiB',s.read==null?'—':fmt(s.read/1024,2))),
        hint('Engine counters. Some totals arrive only at shutdown. A dash means no reading.'))
      if(performanceOnly)return live||last?el('stack',metrics(live,'Expert memory · running'),metrics(last,'Expert memory · last session')):null
      if(!(m.moe?.experts>1)&&p.moeMode!=='custom')return !m.moe?hint('Refresh the llama.cpp catalog to detect expert memory support.'):null
      const preset=choice=>update({...Object.fromEntries(Object.entries(p).filter(([k])=>!k.startsWith('moe'))),...choice})
      const change=(key,v)=>update({...p,[key]:v})
      const pick=(key,label,options,initial='auto')=>field4(label,dropdown(p[key]??initial,options,v=>change(key,v)))
      const number=(key,min,max,ph='Auto')=>input4(r.fields[key][0],p[key],v=>change(key,v===''?undefined:Number(v)),ph,{type:'number',min,max,step:1})
      const toggle=[['auto','Automatic'],['on','Request on'],['off','Off']]
      const report=r.calibration?.id===id&&(p.ctx==null||r.calibration.context===p.ctx)&&!edit&&!r.dirty?r.calibration:null
      const ready=r.id===id&&!r.dirty&&!edit&&!r.processing&&!r.lazy&&caps?.cache&&caps.bounded&&!!live
      if(r.rpc?.settings?.enabled)return hint('Expert memory is paused while RPC controls placement. Your local settings are kept.')
      return el('stack limcard44',
        el('split',strong('Expert memory'),hint(m.moe?.experts?[m.moe.arch,m.moe.used?m.moe.used+' of '+m.moe.experts+' experts per token':m.moe.experts+' experts',m.moe.layers&&m.moe.layers+' layers'].filter(Boolean).join(' · '):'Refresh the GGUF catalog')),
        field4('Memory strategy',dropdown(mode,[['auto','Automatic'],['standard','Standard'],...(!caps||caps.cache||mode==='custom'?[['custom','Custom']]:[])],v=>preset({moeMode:v}))),
        hint(mode==='auto'?'Use the native planner for smaller weights and a bounded cache for larger models. Standard is the fallback.':
          mode==='standard'?'Keep normal llama.cpp placement. No LIM expert overrides.':'Keep expert weights on the host and reuse selected experts on Metal. This uses unified memory.'),
        p.gpu===0&&note('CPU-only profile. Select Auto or positive GPU layers for the expert cache.'),
        caps&&!caps.cache&&note('This build lacks expert cache controls. Use Standard or update llama.cpp.',true),
        mode==='custom'&&el('stack',
          el('limgrid limExpertGrid',
            number('moeMiB',0,131072,'Automatic · 0 disables'),
            (!caps||caps.partial||p.moePlacement==='partial')&&pick('moePlacement','Host experts',[['all','All layers'],['partial','First layers']],'all'),
            p.moePlacement==='partial'&&number('moeLayers',1,m.moe?.layers||4096,'Required'),
            (!caps||caps.share||p.moeShare!=null)&&number('moeShare',0,100),
            pick('moeIO','Direct SSD reads',toggle),
            pick('moeLoading','Weight loading',[['mmap','Memory map'],['none','Read into memory'],['dio','Direct load']],'mmap'),
            pick('moeWarm','Expert warmup',toggle)),
          hint('Use Memory map for direct expert reads. Direct load affects initial weight loading. CPU share applies to cache misses. Confirm actual behavior in Performance.')),
        live&&hint((edit||r.dirty?'Still running · ':'Running · ')+live.strategy+(live.actual!=null?' · '+fmt(live.actual)+' MiB reported':'')+(live.reason?' · '+live.reason:'')),
        strong('Optimize for this Mac'),
        el('row',btn('Quick · 1 round',()=>{
          if(window.confirm('Reload this model several times for local tests? This replaces the active prompt cache. Your saved settings stay unchanged.'))call('calibrateExperts',{id})
        },!ready||p.gpu===0||p.thinking),btn('Complete · 3 rounds',()=>{
          if(window.confirm('Repeat the same writing and coding tests three times per candidate? This replaces the active prompt cache and can take up to 10 minutes. Settings stay unchanged.'))call('calibrateExperts',{id,depth:'complete'})
        },!ready||p.gpu===0||p.thinking)),
        p.thinking&&hint('Disable thinking before timing short outputs.'),
        !ready&&hint('Save and load a local MoE profile with a compatible build to compare settings.'),
        report&&el('stack',strong((report.complete===false?'Partial comparison · ':'Local comparison · ')+fmt(report.context)+' tokens'),
          ...report.rows.map(x=>el('split',hint(x.name),strong(fmt(x.ms/1000,2)+' s · '+fmt(x.first)+' ms TTFT · '+(report.depth==='complete'?x.samples+' samples · '+x.spread+' ms range · ':'')+(x.swap==null?'swap unknown':x.swap+' MiB swap growth')+(x.reason?' · Excluded: '+x.reason:'')))),
          ...(report.skipped||[]).map(x=>hint(x.name+' · '+x.reason)),
          hint((report.depth==='complete'?'Median of three round averages. Range is slowest minus fastest. ':'Mean of one round. ')+'Time per 40 tokens including first token. Lower is better. Results last until the profile changes or LIM closes.'),
          report.best?btn('Use recommendation · '+report.best.name,()=>preset(report.best.choice),false,'primary'):note(report.complete===false?'Incomplete test. Keep your saved profile and retry when memory is available.':'Fewer than two eligible results. Keep your saved profile.'),
          report.best&&hint('Review the recommendation, then choose Save or Save and load.')))
    }
    const stat4 = (n, v) => el('limstat', hint(n), h('b', null, v))
    function badge451(text,color){
      return h('div',{className:'limstate',style:{'--state':color}},h('i',{className:'limdot',style:{background:'var(--state)'}}),text)
    }
    function exoStatus(r) {
      const s=r.cluster
      return !s?'Checking status':!s.stable?'Reconnecting':r.role==='worker'?'Sharing resources':!s.primary?'Waiting for coordinator':s.failed?'Load failed':s.downloading?'Downloading':s.saved?s.saved.label:s.loading?'Loading':r.processing||s.active?'In use':r.id&&!r.lazy?'Loaded':'Connected'
    }
    function status4(r) {
      if(r.rpc?.sharing)return badge451(r.rpc.owner?'Worker · in use':'Sharing','#0caa80')
      if(r.transition)return badge451(r.transition,r.leaving?'#cc7917':r.transition==='Loading'?'#8352ce':'#4282dc')
      if(r.live&&r.unverified&&!r.fault&&!r.processing)return badge451('Check status','#d9970a')
      if(r.key==='exo'&&r.live&&!r.fault){
        const s=r.cluster
        const title=exoStatus(r)
        return badge451(title,s?.failed?'#de544b':s?.saved?'#d7982f':s?.loading||s?.downloading?'#458ede':s?.stable&&(s.primary||r.role==='worker')?'#0caa80':'#d7982f')
      }
      if(!r.live&&!r.external&&!r.fault&&r.setup){
        const color=({ready:'#4282dc',link:'#d7982f',models:'#d7982f',config:'#d7982f',build:'#d7982f'})[r.setup.state]||'#98a5af'
        return badge451(r.setup.label,color)
      }
      const [text, color] =
        r.external && r.session
          ? {
              idle: ['External · free', '#dca035'],
              loaded: ['External · model loaded', '#de544b'],
              unknown: ['External · uncertain use', '#de544b'],
              blocked: ['Not verified', '#de544b'],
            }[r.session.state] || ['Port in use', '#df6a4d']
          : r.fault
            ? ['Error', '#df574d']
            : r.processing
              ? ['Processing', '#397ed0']
              : r.external
                ? ['Port in use', '#df6a4d']
                : r.live
                  ? r.lazy
                    ? ['On first request', '#e7ab32']
                    : r.id
                      ? ['Running', '#15b68a']
                      : [r.known && !r.hasModels ? 'No chat models' : 'Waiting', '#e7ab32']
                  : r.issue
                    ? r.sourceHint && !r.exe
                      ? ['To be prepared', '#d59825']
                      : r.exe
                        ? ['Setup required', '#e39835']
                        : ['Not detected', '#99a6ae']
                    : ['Off', '#97a3ad']
      return badge451(text,color)
    }
    function CancelTransfer({ticket,busy,fail}){
      const [sent,setSent]=useState(false)
      return h('button',{type:'button',className:'limoff',disabled:sent||busy,
        title:'Stop this distributed load. Keep the Worker paired.',
        onClick:async()=>{
          if(sent||busy)return
          setSent(true)
          try{await request({op:'lim',key:'llamacpp',action:'cancelRpcLoad',ticket})}
          catch(error){
            if(error.message!=='This load has already ended.'){fail(error.message);setSent(false)}
            else window.dispatchEvent(new Event('lim-refresh'))
          }
        }},sent||busy?'Cancelling…':'Cancel load')
    }
    function LoadCard({t,fail,chat=false,start}){
      const [,tick]=useState(0)
      useEffect(()=>{
        const timer=setInterval(()=>tick(x=>x+1),1000)
        return ()=>clearInterval(timer)
      },[])
      const age=Math.max(0,Date.now()-(t.seen||Date.now()))
      const seconds=start==null?t.seconds+Math.floor(age/1000):Math.floor((performance.now()-start)/1000)
      return el('lim505load',
        el('split',strong(t.phase),pill(seconds+' s')),
        el('limbar'),
        age>4000?hint('Waiting for a fresh status update…'):!chat&&t.pressure>=2&&note((t.pressure===4?'Critical':'High')+' Mac memory pressure. Close unused apps or try a smaller model.',true),
        t.rows?.length>0&&rpcTransfer({...t,managed:false},age>4000?undefined:fail))
    }
    function rpcTransfer(t,fail){
      if(t?.managed||t?.strata)return h(LoadCard,{key:t.key||'strata',t,fail})
      if(!t?.rows?.length)return null
      const count=t.rows.length
      return el('stack limcard44',el('split',strong(count+' worker'+(count===1?'':'s')+' connected'),
        fail&&t.key==='llamacpp'&&t.cancelId&&h(CancelTransfer,{key:t.cancelId,ticket:t.cancelId,busy:t.cancelling,fail})),
        h('progress',{max:100,value:t.percent??undefined,'aria-label':'Estimated weight transfer',style:{width:'100%',accentColor:'#0caa80'}}),
        hint((t.percent==null?'':('~'+t.percent+'% · '))+transfer492(t)),
        t.rows.some(x=>x.cache==='warm')&&hint('Cached tensors available. Remaining transfer size is unknown.'))
    }
    function transfer492(t) {
      const rate=(t.rate/1048576).toFixed(1)
      const eta=t.eta?(' · ~'+(t.eta>=60?Math.ceil(t.eta/60)+' min':t.eta+' s')+' transfer left'):''
      return (t.sent/1048576).toFixed(1)+' MiB sent · '+rate+' MiB/s'+eta
    }
    function rpcLabel(r){
      if(!r.rpc?.settings.enabled)return 'Local inference · RPC off'
      const n=r.rpc.traffic?.rows?.length||r.rpc.linked?.length
      if(n)return 'Distributed inference · '+n+(n===1?' worker':' workers')
      return r.transition?'Checking workers…':'Distributed inference · idle'
    }
    function strataFacts(s){
      if(!s)return null
      const last=s.lastPrompt
      return el('stack',
        strong('Launch settings'),
        el('limgrid limmetrics limfour',
          stat4('Prompt checkpoint limit',s.singleChat?'1 requested':'Desktop default'),
          stat4('Inactive chat cache',s.singleChat?'Off requested':'Desktop default'),
          stat4('Shared expert slots',s.slots!=null?fmt(s.slots)+' requested':'Desktop default'),
          stat4('Prefill chunk',s.prefill?fmt(Number(s.prefill))+' tokens requested':'Desktop default')),
        strong('Reported by Strata'),
        el('limgrid limmetrics',
          stat4('Metal',s.metal?'Active':'Not confirmed'),
          stat4('Shared expert cache',s.unusedSlots?'Bypassed':'Not reported'),
          stat4('Inactive chat cache',s.parking===false?'Off':'Not reported'),
          stat4('Expert mapping',s.mapped?'Active · mmap':'Not reported'),
          s.freeMiB!=null&&stat4('Free VRAM at load',fmt(s.freeMiB)+' MiB'),
          s.kernelRows&&stat4('Metal kernel block',fmt(s.kernelRows)+' rows')),
        s.kernelRows&&hint('Kernel rows do not confirm the prefill chunk size.'),
        s.unusedSlots&&hint('Metal bypasses the shared expert cache. Changing its slot count will not free memory here.'),
        s.parking===false&&hint('Inactive chats are not cached. The active chat can still reuse its prefix.'),
        last?hint('Last logged prompt · '+fmt(last.reused)+' of '+fmt(last.input)+' tokens reused · '+fmt(last.read)+' processed · '+fmt(last.count)+(last.count===1?' checkpoint':' checkpoints')):
          hint('No prompt checkpoint count reported yet.'))
    }
    function transitionState(d,changing){
      const stage=d?.stage||''
      const raw=stage.split(' · ')[0]
      const phase=raw==='Verification'?'Checking':raw||(d?.testing?'Test':changing?.confirmed?'Syncing':changing?'Preparing':'')
      const launching=['Starting','Loading','Joining cluster','Restoring model','Loading model','Switching model'].includes(phase)
      // The release clock covers engine-specific shutdown steps, even between status updates.
      const leaving=!!stage&&(Number.isFinite(d.stopMs)||/^(Stopping|Checking saved state|Unloading model|Waiting for shutdown|Shutting down)\b/.test(phase))
      const key=stage&&d.phaseKey?d.phaseKey:leaving?d?.active:changing?.key
      return {phase,launching,leaving,key,waiting:leaving&&changing?.key!==key?changing?.key:null,
        managed:!leaving&&d?.rpcProgress?.managed&&d.rpcProgress.key===key&&
          launching?d.rpcProgress:null}
    }
    function worker492(t) {
      if(!t?.rows?.length)return null
      const metric=(label,value,detail)=>el('limmetric492',hint(label),strong(value),hint(detail))
      const weightTotal=t.weights?.reduce((a,b)=>a+b,0)
      return el('stack limcard44 limrpc492',el('split',strong('RPC activity'),badge451('Connected','#0caa80')),
        weightTotal&&hint('Target split · '+t.weights.map(n=>(100*n/weightTotal).toFixed(1)+'%').join(' / ')+' · remote first'),
        ...t.rows.map(x=>{
          const s=x.stats,mb=n=>(n/1048576).toFixed(1),pct=n=>n==null?'—':n+'%'
          return el('stack limpeer492',el('split',strong(x.name),x.cache&&hint('Weight cache · '+(x.cache==='warm'?'populated':x.cache)),hint(x.speed?'Link sample · '+x.speed.toFixed(1)+' MiB/s':'')),
            el('limnumbers492',
              metric('↑ Sent',mb(x.sent)+' MiB',mb(x.up)+' MiB/s'),
              metric('↓ Received',mb(x.received)+' MiB',mb(x.down)+' MiB/s'),
              s&&metric('Host CPU',pct(s.cpu),s.cores?s.cores+' logical cores':'System total'),
              s&&metric('Host RAM',s.available==null?'—':gib4((s.total-s.available)/1073741824)+' used',s.available==null?'Unavailable':gib4(s.available/1073741824)+' available')),
            !s&&hint('Waiting for resource data…'),
            s?.linux&&hint('RPC process · CPU '+pct(s.usage)+' · RAM '+(s.rss==null?'—':mb(s.rss)+' MiB RSS')))
        }))
    }
    function progressText(d) {
      if(d?.stage&&d.rpcProgress?.rows?.length)return d.stage+' · '+transfer492(d.rpcProgress)
      if (!d?.stage || !Number.isFinite(d.stopMs)) return d?.stage
      return d.stage + ' · ' + Math.floor(d.stopMs / 1000) + ' s'
    }
    function useHub(light = false, visible = true, sessionId, isCurrent = () => true, chatId) {
      const [data, set] = useState(null),
        [error, fail] = useState(''),
        [pending, work] = useState(false)
      const busy = useRef(false),
        seq = useRef(0)
      async function run(action = 'view', key = 'colibri', extra = {}) {
        const changing = action !== 'view' && action !== 'cancel'
        if (action === 'compare' && !busy.current)
          set((old) => old && { ...old, rows: old.rows.map((row) => ({ ...row, results: undefined })) })
        if (changing) {
          if (busy.current) return
          busy.current = true
          work(true)
          if(action==='calibrateExperts')set(old=>old&&{...old,message:'',rows:old.rows.map(row=>
            row.key===key?{...row,calibration:undefined}:row)})
          fail('')
        }
        const t = ++seq.current
        try {
          const body={op:'lim',action,key,light,sessionId,...extra}
          if(chatId&&action==='join'&&key==='exo')body.dashboardChat=chatId
          let d=await request(body)
          while(d?.exoChallenge){
            if(!isCurrent()||!window.confirm((d.exoChallenge.title||'Leave EXO?')+'\n\n'+d.exoChallenge.message+(d.exoChallenge.title?'':'\n\nCancel to stay in the cluster or select OK to leave now.'))){
              // Discard progress from the declined operation, including responses still in flight.
              ++seq.current
              set(old=>old&&{...old,busy:false,stage:'',phaseKey:undefined,rpcProgress:undefined,stopMs:undefined})
              window.dispatchEvent(new Event('lim-refresh'))
              return null
            }
            d=await request({...body,exoConsent:d.exoChallenge.token})
          }
          // An idle poll can beat the final launch ticket. Only that ticket may end the transition.
          if(light&&!changing&&busy.current&&!d.busy&&!d.stage)return d
          if(d?.rpcProgress)d.rpcProgress.seen=Date.now()
          if (changing) ++seq.current
          if (t === seq.current || changing) {
            if (extra.progressOnly) {
              set(old => old && { ...old, message:d.expertTrial?'':old.message, expertTrial:d.expertTrial, testing:d.testing, stage: d.stage, phaseKey:d.phaseKey, rpcProgress:d.rpcProgress, stopMs: d.stopMs })
            } else set(d)
            if (light && !changing && !d.paused && !d.busy && d.active &&
                d.rows?.some(r => r.key === d.active && r.live && r.id && !r.fault) &&
                extra.afterTurn) fail('')
          }
          if (changing) window.dispatchEvent(new Event('lim-refresh'))
          return d
        } catch (e) {
          if (changing) ++seq.current
          if(changing){
            set(old=>old&&{...old,expertTrial:undefined,stage:'',phaseKey:undefined,rpcProgress:undefined,stopMs:undefined})
            window.dispatchEvent(new Event('lim-refresh'))
          }
          // A protective stop can end a trial before the final dashboard snapshot.
          if (action==='calibrateExperts' && isCurrent()) {
            try {
              const snapshot=await request({op:'lim',action:'view',key,light:false})
              if(isCurrent())set(snapshot)
            } catch {}
          }
          if (!extra.progressOnly && (changing || t === seq.current)) fail(e.message)
        } finally {
          if (changing) {
            busy.current = false
            work(false)
          }
        }
      }
      useEffect(() => {
        if (!visible) return
        let done = false, opening = true, idle = 0,
          timer
        async function poll() {
          let next
          if (!document.hidden && (light || !busy.current))
            next=await run('view', 'colibri', { inspect: !light, openDashboard:opening&&!light })
          if(next)opening=false
          if (!done && !light) {
            const rpc=next?.rows?.find(x=>x.key==='llamacpp')?.rpc
            idle=next&&!next.active&&!next.busy&&!rpc?.pending&&!rpc?.pairing?Math.min(idle+1,5):0
            timer = setTimeout(poll, rpc?.pending||rpc?.pairing?1200:next?.active?4800:Math.max(10000,idle*6000))
          }
        }
        function refresh() {
          idle=0
          if (!document.hidden && (light || !busy.current)) void run('view','colibri',{inspect:!light})
        }
        poll()
        window.addEventListener('lim-refresh', refresh)
        document.addEventListener('visibilitychange', refresh)
        return () => {
          done = true
          clearTimeout(timer)
          window.removeEventListener('lim-refresh', refresh)
          document.removeEventListener('visibilitychange', refresh)
        }
      }, [visible, light, sessionId])
      useEffect(() => {
        if (light || !pending || !visible) return
        let cancelled = false, timer
        async function progress() {
          if (cancelled || !busy.current) return
          if (!document.hidden) await run('view', 'colibri', { light: true, progressOnly: true })
          if (!cancelled && busy.current) timer = setTimeout(progress, 700)
        }
        timer = setTimeout(progress, 220)
        return () => { cancelled = true; clearTimeout(timer) }
      }, [pending, light, visible])
      useEffect(()=>{
        if(light||!visible||!data?.testing)return
        let stopped=false,timer
        async function monitor(){
          if(!document.hidden&&!busy.current)await run('view','colibri')
          if(!stopped)timer=setTimeout(monitor,800)
        }
        timer=setTimeout(monitor,500)
        return ()=>{stopped=true;clearTimeout(timer)}
      },[data?.testing,light,visible])
      return { data, run, error, busy: pending || data?.busy, fail }
    }
    // Use the native label wrapper, including portalled menus. Never replace
    // Harness labels, badges, click handlers or provider registrations.
    function modelDots(data) {
      if (!data || !globalThis.CSS?.escape) return ''
      const rule = (target, color) =>
        target +
        '::before{content:"";display:inline-block;width:7px;height:7px;margin-right:6px;vertical-align:1px;border-radius:50%;background:' +
        color +
        '}'
      return data.rows
        .map((r) => {
          if (!r.provider) return ''
          const label = '[data-provider-id="' + CSS.escape(r.provider) + '"][data-model-id]'
          const row = (id) => label + '[data-model-id="' + CSS.escape(id) + '"]'
          let css = rule(label, '#98a2ae')
          const ids = r.modelIds ?? r.models?.map((m) => m.id)
          if (!r.issue && !r.external && ids?.length) {
            css += rule(
              label + ':is(' + ids.map((id) => '[data-model-id="' + CSS.escape(id) + '"]').join(',') + ')',
              '#e7ab32',
            )
          }
          if (r.live && r.id && !r.lazy) css += rule(row(r.id), '#14b887')
          return css
        })
        .join('')
    }
    const quickLabels = {
      read: 'Reading',
      write: 'Writing',
      edit: 'Edit',
      search: 'Search',
      terminal: 'Terminal',
      computer: 'Computer Use',
      composio: 'Composio',
      codex: 'Codex subagent',
    }
    const profiles4 = {
      chat: ['Quick chat', []],
      files: ['Essential files', ['read', 'write', 'edit']],
      dev: ['Development', ['read', 'write', 'edit', 'search', 'terminal']],
      custom: ['Custom', null],
    }
    function profileName(flags) {
      return (
        Object.keys(profiles4).find(
          (k) =>
            profiles4[k][1] &&
            Object.keys(quickLabels).every((x) => !!flags[x] === profiles4[k][1].includes(x)),
        ) || 'custom'
      )
    }
    function thinkingResult(last) {
      const n = last.reasoningTokens
      return hint(
        'Reasoning observed · ' +
          (n === 0 && last.reasoning
            ? 'Detected, inconsistent counter'
            : n != null
              ? fmt(n) + ' tokens reported'
              : last.reasoning
                ? 'Detected · token count unavailable'
                : 'Not detected · token count unavailable'),
      )
    }
    function thinkingInfo(k, r, m) {
      if(k==='splash'&&m.splash?.thinking===false)return 'Thinking · fixed by the model family.'
      if (k === 'lmstudio') {
        if (m.canDisableThinking) return 'Thinking · can be disabled.'
        return m.thinkingOptions?.length
          ? 'Thinking · cannot be disabled. Supported levels · ' + m.thinkingOptions.join(', ')
          : 'Thinking · control not detected. Check the model card in LM Studio and update the catalog.'
      }
      if (k === 'unsloth' && r.thinkingControl?.id === m.id && r.thinkingControl.kind === 'fixed')
        return 'Thinking · the model does not specify whether thinking can be disabled.'
      if (['ollama', 'unsloth'].includes(k)) {
        const c = r.thinkingControl
        if (!c || c.id !== m.id) return 'Thinking · load the model to check the controls.'
        return (
          'Thinking · ' +
          {
            absent: 'unsupported by this model.',
            fixed: 'cannot be disabled. Supported values · ' + (c.available || []).join(', '),
            legacy: 'on/off requested. Supported levels unknown.',
            switch: 'can be disabled.',
            unknown: 'the engine does not report a control.',
          }[c.kind]
        )
      }
      return 'Thinking · requested through the model template. Check the result after the first request.'
    }
    function phaseTimes(row) {
      if (!row) return null
      const time = ms => Number.isFinite(ms) && ms >= 0 ? fmt(ms / 1000, 3) + ' s' : 'N/A'
      const p = row.phases || {}
      return el('stack',
        el('limgrid limmetrics',
          p.combined != null ? stat4('Starting and loading', time(p.combined)) : stat4('Service startup', time(p.service)),
          p.combined == null && stat4('Loading', time(p.load)),
          Number.isFinite(row.prefillMs)&&row.prefillMs>0&&stat4('Prompt processing',time(row.prefillMs)),
          stat4('Generation',row.fragments===1?'Single chunk':row.generation===0?'N/A':time(row.generation))),
        hint('Time to first text includes prompt processing. Generation runs from the first to the last response chunk. N/A means timing is unavailable.'))
    }
    function tokenParts(row) {
      if (!row) return null
      const num = (v) => (Number.isSafeInteger(v) && v >= 0 ? fmt(v) : 'N/A')
      const initial =
        row.initialInput ?? (row.resumeInput == null ? (row.input ?? row.usage?.prompt_tokens) : undefined)
      const tools = (row.sent ?? row.tools) === 0 ? 0 : row.toolTokens
      const rest = Number.isSafeInteger(tools) && initial >= tools ? initial - tools : undefined
      const continued = row.resumed || row.calls > 1
      return el(
        'stack',
        el(
          'limgrid limmetrics',
          stat4('Initial input', num(initial)),
          stat4('Chat and instructions', num(rest)),
          stat4('Tool schemas', num(tools)),
          continued && stat4('Continuations', num(row.resumed ?? row.calls - 1)),
          continued && stat4('Continuation · input', num(row.resumeInput)),
          continued && stat4('Continuation · output', num(row.resumeOutput)),
        ),
        hint(
          'Totals include continuations. Input tokens include cached tokens. N/A means the engine does not report this value separately.',
        ),
      )
    }
    function composition47(c){
      if(!c)return null
      const entries=[['instructions','Instructions'],['history','Chat history'],['user','Current user message'],['tools','Tool definitions'],['results','Tool results']]
      const total=Object.values(c.sizes).reduce((a,b)=>a+b,0)
      if(!total)return null
      return h('details',{className:'limadvanced'},h('summary',null,'Input breakdown · '+fmt(total)+' bytes'),
        hint('Initial request after LIM filters. JSON field sizes exclude chat templates. Token counts are estimates.'),
        ...entries.map(([key,label])=>el('stack',
          el('split',strong(label),hint(fmt(c.sizes[key])+' B · ≈ '+fmt(Math.ceil(c.sizes[key]/4))+' tokens')),
          h('progress',{value:c.sizes[key],max:total,'aria-label':label}))),
        c.compared>0&&hint(c.firstDiff>=0?'First changed message · '+(c.firstDiff+1):'Unchanged leading messages checked · '+c.compared),
        c.sizes.results>total/2&&hint('Tool results dominate this request. Ask for narrower searches or a range of file lines.'))
    }
    function efficiency46(l,k){
      if(!l)return null
      const input=l.usage?.prompt_tokens??l.input,hit=l.cached
      const valid=Number.isSafeInteger(input)&&input>0&&Number.isSafeInteger(hit)&&hit>=0&&hit<=input
      const pct=valid?100*hit/input:null,p=l.prefixChanges,info=l.inference||{}
      const gguf=String(info.format||'').toLowerCase()==='gguf'
      const request=info.flash,reported=info.reported
      const code=typeof reported==='boolean'?reported?'Active · confirmed':'Deactivated · confirmed':
        request!=null&&(k!=='lmstudio'||gguf)?(request?'Enable requested':'Disable requested'):k==='lmstudio'&&!gguf?info.format?'Unavailable · engine managed':'Automatic · not reported':'Automatic · not reported'
      const removed=(l.frameSaved||0)+(l.savedChars||0)+(l.runtimeSaved||0)
      return el('e46',
        el('split',strong(k==='colibri'?'Prefix and inference':'Context efficiency'),k!=='colibri'&&badge451(valid?fmt(pct,1)+'% reused':'Reuse not measured',valid&&hit>0?'#0caa80':'#8796a2')),
        k!=='colibri'&&valid&&h('progress',{value:hit,max:input,'aria-label':'Tokens retrieved from cache'}),
        k!=='colibri'&&valid&&hint(fmt(hit)+' cached tokens · '+fmt(input-hit)+' new out of '+fmt(input)+' input tokens'),
        composition47(l.composition),
        p&&el('row',...[[p.intro,'Instructions'],[p.tools,'Tool definitions']].map(([changed,label])=>badge451(label+(changed?' changed':' stable'),changed?'#d7982f':'#0caa80'))),
        p?.shorter&&hint('The history sent is shorter than the previous turn. The engine could recalculate part of the context.'),
        p?.thinking&&hint('Reasoning settings changed.'),
        info.storage==='persist'&&hint('Persistent cache requested'+(Number.isSafeInteger(info.diskEntries)?' · '+(k==='omlx'?'Indexed blocks':'Prompt found')+' at startup '+fmt(info.diskEntries):'')),
        k==='splash'&&l.fromDisk>0&&hint(fmt(l.fromDisk)+' prefix tokens restored from SSD on this turn.'),
        l.diskRead&&hint('llama.cpp reported an SSD cache read for this request.'),
        l.pagedRead&&hint('oMLX confirmed paged cache reuse without identifying RAM or SSD as the source.'),
        !valid&&hint('The engine did not return a usable KV count. A short time alone does not measure reuse.'),
        valid&&hit===0&&hint('No tokens recovered. Check if the model has been reloaded or if the beginning of the conversation has changed.'),
        l.stabilized&&hint('Tool order restored.'),
        (!!removed||!!l.selectionsRemoved)&&hint(fmt(removed)+' characters saved · '+fmt(l.selectionsRemoved||0)+' model switch notices removed'),
        el('limgrid',stat4('Flash Attention',code),
          stat4('KV precision',info.actualKV?info.actualKV.toUpperCase()+' · confirmed':info.kvUnavailable?'Unavailable · native only':info.kv?info.kv.toUpperCase()+' · requested':info.compression&&info.compression!=='native'?info.compression+(info.converted?' · '+info.converted+' layers confirmed':' · requested'):'Automatic · not reported')),
        info.actualKV&&info.kv&&info.actualKV!==info.kv&&note('Requested precision · '+info.kv.toUpperCase(),true),
        typeof reported==='boolean'&&request!=null&&reported!==request&&note('The engine configuration differs from the request.',true),
        hint('The prefix comparison is about the messages sent. Only the engine can confirm the recovered tokens.'))
    }
    function usageGrid(input, output, cached, first, count) {
      const valid = (n) => Number.isSafeInteger(n) && n >= 0
      const known = valid(input) && valid(cached) && cached <= input
      const num = (n) => (valid(n) ? fmt(n) : 'N/A')
      return el(
        'limgrid limmetrics',
        stat4('Input', num(input)),
        stat4('Output', num(output)),
        stat4('Tools', num(count)),
        known&&stat4('Reused tokens',num(cached)),
        known&&stat4('Uncached tokens',num(input-cached)),
        stat4('First text', Number.isFinite(first) ? fmt(first / 1000, 2) + ' s' : 'N/A'),
      )
    }
    // Restrict replacement to the nearest unambiguous composer, regardless of
    // slot wrapper depth. Restore native controls on unmount or preset change.
    function bindPicker(root) {
      if (!root || !root.querySelector('.limmodel')) return
      const selector = 'button[style*="--dsh-model-anchor"]'
      let scope = root.parentElement
      for (let n = 0; scope && n < 8; n++, scope = scope.parentElement) {
        if (scope === document.body || scope.querySelectorAll('.lim-control').length !== 1) break
        const options = scope.querySelectorAll(selector)
        if (options.length > 1) break
        if (!options.length) continue
        let native
        const release = () => {
          native?.removeAttribute('data-lim-native')
          root.removeAttribute('data-lim-locked')
        }
        const update = () => {
          const list = scope.querySelectorAll(selector)
          const next =
            list.length === 1 && scope.querySelectorAll('.lim-control').length === 1 ? list[0] : null
          if (next !== native) {
            release()
            native = next
          }
          if (!native) return
          root.toggleAttribute('data-lim-locked', native.disabled)
          native.setAttribute('data-lim-native', 'replaced')
        }
        update()
        const observer = new MutationObserver(update)
        observer.observe(scope, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ['disabled'],
        })
        return () => {
          observer.disconnect()
          release()
        }
      }
    }
    // Keep popovers in the browser's top layer, outside the composer's clipping area.
    function Anchored({anchor,kind,onDismiss,children,tipId,accent}){
      const host=useRef(null)
      useEffect(()=>{
        const node=host.current, trigger=anchor.current
        if(!node||!trigger)return
        const tip=kind==='tip'
        const dismiss=(restore=false)=>{
          onDismiss()
          if(restore)trigger.focus({preventScroll:true})
        }
        const place=()=>{
          const b=trigger.getBoundingClientRect(), gap=10
          const above=b.top-gap-12,below=innerHeight-b.bottom-gap-12
          const up=above>=Math.min(node.scrollHeight+2,innerHeight*.8)||above>=below
          node.style.maxHeight=Math.max(60,Math.min(innerHeight*.8,up?above:below))+'px'
          node.style.left=Math.max(12,Math.min(innerWidth-node.offsetWidth-12,b.left+(b.width-node.offsetWidth)/2))+'px'
          node.style.top=(up?b.top-gap-node.offsetHeight:b.bottom+gap)+'px'
        }
        if(node.showPopover){node.setAttribute('popover','manual');node.showPopover()}
        place()
        const observer=new ResizeObserver(place)
        observer.observe(node);observer.observe(trigger)
        const outside=e=>{if(!node.contains(e.target)&&!trigger.contains(e.target))dismiss()}
        const keys=e=>{
          if(e.key==='Escape'){e.preventDefault();e.stopPropagation();dismiss(!tip);return}
          if(tip||!node.contains(e.target))return
          if(e.target.tagName==='INPUT'){
            if(e.key==='ArrowDown'){e.preventDefault();node.querySelector('.limchoice:enabled')?.focus()}
            return
          }
          const grid=node.querySelector('.lim501grid')
          const stride=grid?getComputedStyle(grid).gridTemplateColumns.split(' ').length:1
          const step={ArrowLeft:-1,ArrowRight:1,ArrowDown:stride,ArrowUp:-stride}[e.key]
          if(!step)return
          e.preventDefault();e.stopPropagation()
          const items=[...node.querySelectorAll('button')]
          const i=items.indexOf(e.target)
          for(let offset=1;offset<=items.length;offset++){
            const item=items[(i+offset*step+items.length*items.length)%items.length]
            if(item&&!item.disabled){item.focus();break}
          }
        }
        window.addEventListener('resize',place)
        document.addEventListener('scroll',place,true)
        document.addEventListener('pointerdown',outside,true)
        document.addEventListener('focusin',outside,true)
        document.addEventListener('keydown',keys,true)
        if(!tip)(node.querySelector('input,button[aria-pressed=true]:enabled')||node.querySelector('button:enabled'))?.focus({preventScroll:true})
        return ()=>{
          observer.disconnect()
          window.removeEventListener('resize',place)
          document.removeEventListener('scroll',place,true)
          document.removeEventListener('pointerdown',outside,true)
          document.removeEventListener('focusin',outside,true)
          document.removeEventListener('keydown',keys,true)
          if(node.hidePopover&&node.matches(':popover-open'))node.hidePopover()
        }
      },[])
      return h('div',{ref:host,className:'lim501pop lim501'+kind,style:kind==='tip'?{'--accent':accent}:undefined,role:kind==='tip'?'tooltip':'dialog',
        id:tipId,'aria-label':kind==='tip'?undefined:kind==='models'?'Local models':'Inference engines',
        onKeyDown:e=>e.stopPropagation()},children)
    }
    function ChatDashboard({back,chatId}){
      const modal=useRef(null),guard=useRef({})
      useEffect(()=>{
        const node=modal.current
        node.showModal()
        return ()=>node.close()
      },[])
      function close(e){
        e.preventDefault()
        if(guard.current.pending)return
        if(guard.current.dirty&&!window.confirm('Discard unsaved changes?'))return
        modal.current.close()
        back()
      }
      return h('dialog',{className:'lim501dash',ref:modal,onCancel:close,'aria-label':limTitle,onKeyDown:e=>e.stopPropagation()},
        h('header',null,strong(limTitle),action('← Back to chat',close)),
        h('section',null,h(Dashboard,{chatGuard:guard,chatId})))
    }
    const exoRoles={main:'Coordinator + compute',control:'Coordinator only',worker:'Compute only'}
    function exoFacts(row,metric){
      return el('lim501summary',
        metric('Cluster',row.namespace),metric('Role',exoRoles[row.role]||'Not configured'),
        metric('Connected computers',row.cluster?.count??'—'),metric('Downloads',row.online?'Enabled':'Disabled'))
    }
    function engineState(r,running){
      if(r.external)return ['External','#98a2ae']
      if(r.fault)return [r.key==='exo'&&!r.live?'Retry join':'Error','#df574d']
      if(r.issue)return ['Setup required','#98a2ae']
      if(r.key==='exo'){
        if(!r.role)return ['Set role in Service','#98a2ae']
        if(!r.live)return ['Available','#98a2ae']
        if(r.role==='worker')return ['Compute only','#9571d9']
        if(r.cluster?.failed)return ['Load failed','#df574d']
        if(r.cluster?.saved&&!r.lazy)return [r.cluster.saved.label,'#d9970a']
        if(!r.cluster?.primary||!r.cluster.stable)return ['Waiting for cluster','#d9970a']
      }
      if(r.live&&(r.processing||running))return ['Processing','#397ed0']
      if(r.live&&r.unverified)return ['Check status','#d9970a']
      if(r.live&&r.lazy)return ['Standby','#d9970a']
      if(r.live&&r.id)return ['Active','#14b887']
      if(r.draftRequired)return ['Draft required','#d79727']
      if(!r.hasModels&&(r.known||r.needsModel))return [r.known?'No chat models':'Check catalog','#98a2ae']
      return r.live?['Waiting','#d9970a']:['Available','#98a2ae']
    }
    function stateLabel([text,color]){
      return el('lim501status',h('i',{style:{background:color}}),text)
    }
    function niceName(row,id,entry){
      if(!id)return 'Choose model'
      const label=entry?.name&&entry.name!==id?entry.name:
        (Object.hasOwn(row?.names||{},id)?row.names[id]:row?.id===id?row.modelName:null)
      return label||id.split('/').pop()||id
    }
    function ChatSummary({row,profile,running,modelName}){
      const info=row.chatInfo||{}, a=row.audit
      const cache=a?.cached==null?'Not reported':a.cached===0?'0 reused':fmt(a.cached)+' reused'
      const tools=Object.keys(quickLabels).filter(key=>row.toolFlags?.[key])
      const metric=(label,value)=>h('div',{key:label},hint(label),strong(value))
      return h('div',{className:'cm lim'},
        el('limrow',mark(row.key),strong(row.name),stateLabel(engineState(row,running))),
        row.id&&el('lim501name',modelName||niceName(row,row.id)),
        row.key==='exo'&&exoFacts(row,metric),
        row.role!=='worker'&&el('lim501summary',
          metric('Profile',profiles4[profile]?.[0]||'—'),
          metric('Tool groups',row.toolFlags?(tools.length?tools.length+' enabled':'Off'):'—'),
          metric('Thinking request',info.thinking||'—'),
          metric('Context',info.ctx?fmt(info.ctx)+' tokens':'—'),
          info.mtp&&metric('MTP setting',info.mtp),
          row.toolScope&&metric('Scope',({turn:'Next turn',session:'This chat',model:'Model',engine:'Engine'})[row.toolScope]||'Default')),
        a&&el('stack lim503wire',
          el('split',strong('Last delivery'),hint(fmt(a.bytes/1024,1)+' KiB')),
          a.received!=null&&hint(a.received+' messages in → '+a.messages+' sent'),
          hint(a.user+' user · '+a.assistant+' assistant · '+a.system+' system · '+a.results+' tool results'),
          hint(a.tools+' tools sent'+(a.removed?' · '+a.removed+' folder reminder'+(a.removed===1?'':'s')+' removed':'')),
          el('split',hint(a.multi?'Turn total':'Input tokens'),strong((a.input==null?'Unknown':fmt(a.input))+' · '+cache)),
          a.selections>0&&hint('Model switch notices removed · '+fmt(a.selections)),
          a.cached!=null&&a.input>0&&el('stack',
            h('div',{style:{background:'var(--line)',height:5,borderRadius:6,overflow:'hidden'}},
              h('div',{style:{width:(100*a.cached/a.input)+'%',background:'var(--accent)',height:'100%'}})),
            hint(fmt(a.input-a.cached)+' new · '+fmt(100*a.cached/a.input,1)+'% reused')),
          a.source&&hint(a.source),
          a.multi&&hint('Message counts cover the first request.')),
        row.dirty&&hint('Saved changes pending reload.'))
    }
    function Chip(props) {
      return h(SessionChip, { ...props, key: props.sessionId })
    }
    function SessionChip({ sessionId, useSessions, getDirectory }) {
      const visible = useSessions((s) => s.byId[sessionId]?.projectionValues?.agentPreset === 'colibri-mode')
      const ref = useRef(null)
      // A quick return to the same chat must not reactivate an earlier catalog operation.
      const liveSession=useRef(null)
      if(!visible)liveSession.current=null
      else if(liveSession.current?.id!==sessionId)liveSession.current={id:sessionId}
      const visit=liveSession.current
      const valid=()=>!!visit&&liveSession.current===visit
      const { data: d, run, busy, error, fail } = useHub(true, visible, sessionId, valid)
      const [updateDot,setUpdateDot]=useState(false)
      useEffect(()=>{
        if(!visible)return
        let live=true
        const update=()=>{if(!document.hidden)request({op:'updates',action:'view'}).then(x=>{if(live)setUpdateDot(!!x.notify)}).catch(()=>{})}
        const t=setTimeout(update,24000)
        return ()=>{live=false;clearTimeout(t)}
      },[visible])
      useEffect(()=>{if(d?.updates)setUpdateDot(!!d.updates.notify)},[d?.updates])
      const dots = useMemo(() => modelDots(d), [d])
      const chosen = useSessions((s) => {
        const selection = s.byId[sessionId]?.projectionValues?.modelSelection
        return (
          selection?.next?.provider ||
          selection?.pending?.provider ||
          selection?.lastUsed?.provider ||
          selection?.provider
        )
      })
      const lastUsed = useSessions(s=>s.byId[sessionId]?.projectionValues?.modelSelection?.lastUsed)
      const blank = useSessions((s) => {
        const session = s.byId[sessionId]
        return visible && (session?.blank ?? session?.projectionValues?.sessionListMetadata?.blank) === true
      })
      const running = useSessions((s) => visible && !!s.byId[sessionId]?.running)
      const wasRunning = useRef(false)
      const [opened, open] = useState(false)
      useEffect(() => {
        if (visible && wasRunning.current && !running) void run('view', 'colibri', { afterTurn: true })
        wasRunning.current = running
        if (!visible) open(false)
      }, [running, visible, sessionId])
      // During cold starts only. Normal generation uses the native running signal.
      useEffect(() => {
        if (
          !visible ||
          !running ||
          !d?.automatic ||
          d.rows.some((r) => r.live && r.id && (!chosen || r.provider === chosen))
        )
          return
        let stopped = false,
          timer,
          attempt = 0
        async function probe() {
          if (stopped) return
          const next = await run()
          if (
            !stopped &&
            ++attempt < 6 &&
            !next?.rows.some((r) => r.live && r.id && (!chosen || r.provider === chosen))
          )
            timer = setTimeout(probe, 1500)
        }
        timer = setTimeout(probe, 850)
        return () => {
          stopped = true
          clearTimeout(timer)
        }
      }, [running, visible, sessionId, chosen, d?.automatic])
      const directory = useMemo(() => {
        try {
          if (visible) return getDirectory?.(sessionId)
        } catch {}
      }, [sessionId, visible, getDirectory])
      const [directoryState, update] = useState(null)
      const [changing, change] = useState(null)
      const [exoPeek,peekExo]=useState(false)
      const [failed, markFailed] = useState(null)
      const exoLoadFailed=useRef(false)
      const [query, search] = useState('')
      const picker = useRef(null)
      const gear=useRef(null)
      const [tip,setTip]=useState(false)
      const timerTip=useRef(null)
      const tipId=useMemo(()=> 'limInfo-'+Math.random().toString(36).slice(2),[])
      function hideTip(){clearTimeout(timerTip.current);setTip(false)}
      function queueTip(){if(!opened&&!changing){clearTimeout(timerTip.current);timerTip.current=setTimeout(()=>setTip(true),320)}}
      useEffect(()=>{if(!visible||opened||changing)hideTip();return ()=>clearTimeout(timerTip.current)},[visible,opened,changing])
      function closeMenus(){open(false);hideTip();peekExo(false)}
      function openModels(){
        hideTip()
        if(opened==='models')return closeMenus()
        search('')
        open('models')
        void run('view','colibri',{resident:true,libraryCheck:true})
        directory.load().catch(()=>{if(valid())fail('Harness catalog not available.')})
      }
      const lock = useRef(false)
      useEffect(() => {
        update(null)
        markFailed(null)
        search('')
        if (!directory?.store?.subscribe) return
        const sync = () => update(directory.store.getSnapshot())
        sync()
        return directory.store.subscribe(sync)
      }, [directory])
      useEffect(() => {
        if (!visible || running || busy || opened==='dashboard' || (!opened && !['ollama', 'lmstudio','exo'].includes(d?.active))) return
        const timer = setTimeout(
          () => {
            if (!document.hidden)
              void run('view', 'colibri', { resident: true, menu: !!opened })
          },
          opened ? 2200 : 15000,
        )
        return () => clearTimeout(timer)
      }, [d, running, busy, visible, opened])
      useEffect(() => {
        liveSession.current=visit
        return ()=>{if(liveSession.current===visit)liveSession.current=null}
      }, [visit])
      const previousProvider = useRef(chosen)
      useEffect(() => {
        const changed = previousProvider.current !== chosen
        previousProvider.current = chosen
        if (visible && chosen && changed) {
          const timer = setTimeout(() => run(), 600)
          return () => clearTimeout(timer)
        }
      }, [chosen, visible, sessionId])
      const root = useRef(null)
      const current = d?.rows.find((r) => r.key === d.active && r.live)
      useEffect(() => {
        if(exoLoadFailed.current && current?.key==='exo' && failed && current.id===failed && !current.lazy &&
           !current.fault && current.cluster?.stable && current.cluster.primary && !busy && !changing) {
          markFailed(null)
          fail('')
        }
      },[current,failed,busy,changing])
      const canChoose = !!(directory?.load && directory?.store?.getSnapshot)
      const transition=transitionState(d,changing)
      // During a handoff the destination can be known before its daemon is live.
      // Keep the button mounted, but never offer the previous engine's catalog.
      const showModels = visible && canChoose && !!(current || changing || transition.launching)
      useEffect(
        () => (visible && canChoose ? bindPicker(root.current) : undefined),
        [visible, canChoose, showModels, sessionId, chosen, current?.key],
      )
      // Poll only for the lifetime of a manual switch. Ignore late replies.
      useEffect(() => {
        if (!visible || !changing) return
        let done = false, timer
        async function progress() {
          if (!done && lock.current && !document.hidden) await run()
          if (!done && lock.current) timer = setTimeout(progress, 700)
        }
        timer = setTimeout(progress, 220)
        return () => { done = true; clearTimeout(timer) }
      }, [visible, changing, sessionId])
      useEffect(()=>{
        if(opened==='models'&&!showModels)closeMenus()
      },[opened,showModels])
      if (!visible) return null
      const owner = d?.rows.find((r) => r.key === d.pinned)
      const inactive = owner && owner !== current
      const mismatch = current && (d?.choice?.provider || chosen) && current.provider !== (d?.choice?.provider || chosen)
      const target =
        (directory && current) ||
        owner ||
        (d?.automatic && d.rows.find((r) => r.provider === chosen)) ||
        current ||
        d?.rows.find((r) => r.provider === chosen)
      const paused = !!d?.paused && !changing
      const cause=current?.fault||target?.fault||(paused&&d?.rows.find(row=>row.fault)?.fault)
      const lowMemory=/insufficient memory|memory pressure|out of memory|not enough memory/i.test([cause,error].join(' '))
      const fault = lowMemory ? (cause||error)+' · Free memory or choose a smaller model or quantization.' : error || cause || (paused ? 'Change not completed. Choose the engine and model again.' : null)
      const phase = transition.phase || 'Preparing'
      const profileKey = !paused && current?.toolFlags ? profileName(current.toolFlags) : null
      const joining=changing?.key==='exo'&&changing.join
      const elapsed=changing?Math.floor((performance.now()-changing.start)/1000):0
      const detail=d?.rpcProgress?.strata&&transition.key==='strata'&&!transition.leaving?d.rpcProgress.phase:
        joining&&phase==='Joining cluster'?'Joining cluster · '+changing.namespace:
        phase==='Checking'&&d?.stage?d.stage.replace(/^Verification/,phase):d?.stage||phase
      const progress=changing&&(transition.managed&&transition.key===changing.key?
        h(LoadCard,{key:changing.key,t:d.rpcProgress,chat:true,start:changing.start}):el('stack lim502progress',
        el('split',strong(detail),pill(elapsed+' s')),
        el('limbar')))
      const loading =
        !!changing ||
        !!d?.stage ||
        (!paused && running && d?.automatic && (!current || inactive || mismatch || !current.id))
      const [caption, tint] =
        !directory && inactive
          ? [owner.name + ' · off', '#98a2ae']
          : loading
            ? [phase + '…'+(changing?' '+elapsed+' s':''), '#d9970a']
            : running || current?.processing
              ? ['Processing', '#397ed0']
              : fault
                ? [lowMemory?'Low memory':paused ? 'Select again' : 'Error', '#df574d']
                : current
                  ? [current.name, current.id && !current.lazy && !current.unverified ? '#14b887' : '#d9970a']
                  : [target ? target.name + ' · off' : 'Engine', '#98a2ae']
      const ids = (r) => r?.modelIds || r?.models?.map((m) => m.id) || []
      const group = (state, row) => state?.groups?.find((g) => g.id === row?.provider)?.models || []
      const models = group(directoryState, current)
      const selected = paused || (current?.key==='exo' && current.live && !current.id && !current.lazy) ? null : d?.choice ?? directoryState?.current
      const chosenId = current && selected?.provider === current.provider && ids(current).includes(selected.model)
        ? selected.model : null
      const ready = current?.id && !current.lazy && !current.unverified && !fault
      const preview =
        blank && !paused &&
        !running &&
        !busy &&
        !changing &&
        !owner &&
        !chosenId &&
        !directoryState?.pending &&
        current &&
        d.firstModel?.provider === current.provider &&
        !d.rows.some((r) => r.provider === (selected?.provider || chosen))
          ? d.firstModel.model
          : null
      const pendingId = changing?.id || (transition.launching && d?.rpcProgress?.key===transition.key ? d.rpcProgress.modelId : null)
      const highlighted = pendingId || (changing ? (changing.confirmed && current?.key===changing.key ? current.id : null)
        : chosenId || preview || current?.id)
      const landing=changing||pendingId?d?.rows.find(x=>x.key===(changing?.key||transition.key)):current
      const captionModel = niceName(landing,highlighted,group(directoryState,landing)?.find(m=>m.id===highlighted))
      // Residency and the model used by the last Harness turn can differ.
      const awaitingTurn = !blank && !running && !loading && !fault && chosenId && lastUsed?.model &&
        (lastUsed.provider!==current.provider || lastUsed.model!==chosenId)
      const modelPending = loading
      const modelLabel = modelPending
        ? (pendingId || (changing?.confirmed && highlighted) ? captionModel : phase+'…')
        : current?.known && !current.hasModels
        ? 'No chat models'
        : preview
        ? 'Auto · ' + captionModel
        : awaitingTurn ? 'Next turn · ' + captionModel
        : !chosenId && ready && mismatch
          ? 'Loaded · ' + captionModel
          : !chosenId && (!current?.id || paused || fault || mismatch)
          ? 'Choose model'
          : captionModel
      const status = (id) =>
        changing?.id === id
          ? [phase, '#dd9510']
          : failed === id
            ? ['Error', '#df574d']
            : awaitingTurn && id===chosenId ? [ready && current.id===id?'Loaded · next turn':'Next turn','#d9970a']
            : current.unverified && id===current.id ? ['Check status','#d9970a']
            : ready && id === current.id && !changing
              ? ['Loaded', '#11af80']
              : id === current?.id && current.lazy
                ? ['First request', '#dd9510']
                : !models.some((m) => m.id === id)
                  ? ['Link required', '#98a2ae']
                  : current?.key==='exo'&&current.cluster?.saved?.model===id
                    ? [current.cluster.saved.label,'#dd9510']
                    : ['Available', '#98a2ae']
      async function joinFromChat(row){
        if(lock.current||busy||running)return
        lock.current=true
        peekExo(false)
        change({key:'exo',join:true,namespace:row.namespace,start:performance.now()})
        fail('');markFailed(null)
        try{
          const ok=await run('joinLocal','exo',{role:row.role,namespace:row.namespace,online:row.online,startup:row.startup,preferred:row.preferred,
            expectedOwner:d.pinned||null,expectedActive:d.active||null})
          if(!valid())return
          if(!ok){await run();return}
          const joined=ok.rows.find(x=>x.key==='exo')
          if(!joined?.live)throw Error('EXO has not confirmed the connection.')
          if(row.role==='worker'){closeMenus();return}
          change(old=>old&&{...old,confirmed:true,id:ok.choice?.model})
          if(canChoose){
            await directory.load()
            if(!valid())return
            const id=ok.choice?.model
            if(!id||!group(directory.store.getSnapshot(),joined).some(m=>m.id===id)){
              search('');open('models');return
            }
          }
          closeMenus()
        }catch(e){if(valid())fail(e.message||'Unable to join EXO.')}
        finally{lock.current=false;change(null)}
      }
      async function pick(r, id) {
        if (lock.current || busy || running) return
        lock.current = true
        exoLoadFailed.current=false
        change({ id, key: r.key, start:performance.now() })
        fail('')
        markFailed(null)
        try {
          let state = directory.store.getSnapshot()
          if (id && !group(state, r).some((m) => m.id === id)) {
            if(r.autoLink===false||(r.autoSync===false&&r.registered))
              throw Error('Connect the model from Service → Harness Connection.')
            if (!await run('beginLocal', r.key, {
              expectedActive: d.active || null, expectedOwner: d.pinned || null,
            }) || !valid()) return
            const loaded = await directory.load()
            if (!valid()) return
            state = loaded?.groups ? loaded : directory.store.getSnapshot()
            if (!group(state, r).some((m) => m.id === id)) {
              const synced = await run('syncLocal', r.key, { implicit:true,
                expectedActive: d.active || null,
                expectedOwner: d.pinned || null,
              })
              if (!synced || !valid()) return
              await directory.load()
              if (!valid()) return
              state = directory.store.getSnapshot()
              if (!group(state, r).some((m) => m.id === id))
                throw Error('Model not yet registered. Reopen the selector.')
            }
          }
          if (!valid()) return
          const ok = await run('switchLocal', r.key, {
            id,
            expectedOwner: d.pinned || null,
            expectedActive: d.active || null,
          })
          if(ok?.keptActive){markFailed(null);fail('');return}
          if (ok===null) return // User stayed in EXO. No model failed.
          if (!ok || !valid()) {
            if (valid()) {
              exoLoadFailed.current=r.key==='exo'
              markFailed(id)
              await run()
            }
            return
          }
          if (id) {
            const entry = group(state, r).find((m) => m.id === id)
            if (!entry) {
              closeMenus()
              fail('Connect the model with Synchronize models.')
              return
            }
            if (ok.choice?.provider !== r.provider || ok.choice?.model !== id)
              throw Error('Local selection not confirmed.')
          }
          if (valid()) {
            change(old=>old&&{...old,confirmed:true})
            closeMenus()
            await run('view', 'colibri', { resident: true })
          }
        } catch (e) {
          if (valid()) {
            markFailed(id)
            fail(e.message || 'Selection failed.')
          }
        } finally {
          lock.current = false
          change(null)
        }
      }
      const available = ids(current)
      const missing = available.some((id) => !models.some((m) => m.id === id))
      const entries = available.filter((id) =>
        [id, niceName(current,id,models.find((m) => m.id === id))]
          .join(' ')
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
      )
      const modelControl =
        showModels &&
        h(
          'button',
          {
            type: 'button',
            className: 'limmodel',
            disabled: !!(running || busy || modelPending),
            ref:picker,'aria-busy':modelPending,'aria-haspopup':'dialog','aria-expanded':opened==='models',
            'aria-label':'Model · '+modelLabel,
            onClick:openModels,
          },
          h('i', {
            style: {
              background: fault
                ? '#df574d'
                : modelPending
                  ? '#dd9510'
                  : awaitingTurn || (current?.lazy && current.id === highlighted)
                    ? '#dd9510'
                    : ready && current.id === highlighted
                      ? '#11af80'
                      : '#98a2ae',
            },
          }),
          h('span', null, modelLabel),
          '⌄',
        )
      const modelDialog = showModels && opened==='models' &&
        h(Anchored,{anchor:picker,kind:'models',onDismiss:closeMenus},
            !current ? el('cm lim',progress || hint(modelLabel)) : el(
              'cm lim',
              el(
                'split',
                el('limrow', mark(current.key), h('h3', null, current.name)),
                hint(available.length+' '+(available.length===1?'model':'models')),
              ),
              note(fault, true),
              progress,
              current.key==='exo'&&!chosenId&&!changing&&note(d?.message||current.cluster?.saved?.reason),
              preview &&
                hint(
                  'This chat will use ' +
                    captionModel +
                    '. You can choose another local model.',
                ),
              available.length > 5 && input4('Search', query, search, 'Model name'),
              !entries.length && hint(available.length ? 'No results' : 'No chat models'),
              ...entries.map((id) => {
                const m = models.find((x) => x.id === id)
                const label=niceName(current,id,m)
                const [state, color] = status(id)
                const text=id===chosenId&&state==='Available'?'Selected':state
                return h(
                  'button',
                  {
                    key: id,
                    type: 'button',
                    className: 'limchoice',
                    'aria-label':label+' · '+text,
                    disabled: !!(busy || running || changing || (!m && (current.autoLink===false || (current.autoSync===false && current.registered)))),
                    'data-loading': changing?.id === id,
                    'data-loaded': text === 'Loaded',
                    'aria-pressed': id === chosenId,
                    onClick: () => pick(current, id),
                  },
                  h('span', null, strong(label), label !== id && hint(id)),
                  el('limstate', h('i', { className: 'limdot', style: { background: color } }), text),
                )
              }),
              action('Refresh models',async()=>{
                await run('view','colibri',{resident:true})
                if(valid())await directory.load().catch(()=>{if(valid())fail('Harness catalog not available.')})
              },busy||running||!!changing),
              missing &&
                action(
                  'Synchronize models',
                  async () => {
                    const ok = await run('syncLocal', current.key, {
                      expectedActive: d.active,
                      expectedOwner: d.pinned || null,
                    })
                    if (ok&&valid())
                      await directory
                        .load()
                        .catch(() => {if(valid())fail('Reopen the selector after synchronization.')})
                  },
                  busy || running,
                ),
            ),
        )
      const exoRow=d?.rows?.find(r=>r.key==='exo')
      const engineMenu=opened==='engines'&&h(Anchored,{anchor:ref,kind:'engines',onDismiss:closeMenus},
        el('cm lim',
          el('split',h('h3',null,'Inference engines'),exoPeek&&!changing&&exoRow?
            h('span',{className:'lim502peek',role:'tooltip'},strong(exoRow.namespace),
              h('span',null,exoRoles[exoRow.role]),h('span',null,exoRow.online?'Downloads enabled':'Local files only'),
              exoRow.cluster&&h('span',null,'Computers · '+exoRow.cluster.count)):hint('Local Inference Manager')),
          note(fault,true),progress||note(progressText(d)||(!fault&&(d?.message||current?.notice))),
          !changing&&d?.lastStop?.warning&&note(d.lastStop.warning,true),
          !canChoose&&hint('Choose the model in Harness.'),
          el('lim501grid',...(d?.rows||[]).map(r=>{
            const waiting=transition.waiting===r.key
            const pending=transition.key===r.key
            const other=!canChoose&&owner&&owner!==r
            const state=other?['New chat required','#98a2ae']:waiting?['Waiting','#98a2ae']:pending?[phase,'#d9970a']:engineState(r,r.live&&running)
            const disabled=running||busy||changing||other||r.external||r.issue||
              (r.key==='exo'&&(!r.role||r.live&&(r.role==='worker'||!r.cluster?.primary||!r.cluster.stable)))||
              (r.needsModel&&!r.hasModels)||(r.key!=='exo'&&r.known&&!r.hasModels&&!r.live&&!!current)
            return h('button',{type:'button',key:r.key,'data-on':!!r.live,'data-pending':!!pending,
              'aria-label':r.name+' · '+state[0],'aria-description':r.key==='exo'&&state[0]==='Available'?'Join '+r.namespace+' as '+exoRoles[r.role]:undefined,'aria-pressed':!!r.live,disabled:!!disabled,title:r.issue||r.fault||(r.draftRequired?'Prepare DFlash2 in Splash → Service.':null)||(r.key!=='exo'&&r.known&&!r.hasModels?'Add a model in '+r.name+' and update the catalog in Overview.':undefined),
              ...(r.key==='exo'?{onMouseEnter:()=>peekExo(true),onMouseLeave:()=>peekExo(false),
                onFocus:e=>{if(e.currentTarget.matches(':focus-visible'))peekExo(true)},onBlur:()=>peekExo(false)}:{}),
              onClick:async()=>{
                if(r.key==='exo'&&!r.live)return joinFromChat(r)
                if(canChoose){
                  if(r===current&&!fault){openModels();return}
                  const list=ids(r)
                  const candidate=[r.id,r.selected,list.length===1&&list[0]].find(id=>id&&list.includes(id))||''
                  return pick(r,candidate)
                }
                if(!r.live){
                  const ok=await run('start',r.key,{id:r.selected})
                  if(!ok||ok.rows.find(x=>x.key===r.key)?.notice)return
                }
                closeMenus()
              }},el('limrow',mark(r.key),strong(r.name)),
              stateLabel(state))
          }))))
      const trigger={type:'button','aria-haspopup':'dialog'}
      return h('span',{className:'lim-control',ref:root},
        h('style',null,limStyles+(showModels?'':dots)),
        h('button',{...trigger,className:'limchip',ref,'aria-expanded':opened==='engines',
          'aria-label':'Inference engine · '+caption,'aria-describedby':tip&&current&&!opened?tipId:undefined,
          onMouseEnter:queueTip,onMouseLeave:hideTip,onBlur:hideTip,
          onFocus:e=>{if(e.currentTarget.matches(':focus-visible'))queueTip()},
          onClick:()=>{
            hideTip()
            if(opened==='engines')return closeMenus()
            open('engines')
            run('view','colibri',{inspect:true,libraryCheck:true}).then(x=>{if(x)fail('')})
          }},h('i',{style:{'--tone':tint}}),caption,'⌄'),
        modelControl||(canChoose&&h('span',{className:'limmodel',title:'Choose an engine first'},
          h('span',null,d?.choice?.model?'On pause · '+niceName(owner,d.choice.model):'Choose engine'))),
        h('button',{type:'button',ref:gear,className:'lim501gear'+(updateDot?' limfresh':''),title:updateDot?'LIM update available':'Open LIM dashboard',
          'aria-label':'Open Local Inference Manager dashboard'+(updateDot?' · Update available':''),'aria-haspopup':'dialog',disabled:!!changing,
          onClick:()=>{hideTip();open('dashboard')}},
          h('svg',{width:17,height:17,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.75,strokeLinejoin:'round','aria-hidden':true},
            h('path',{d:'M10 2h4l.6 2.7 2 .9 2.4-1.3 2.8 3-1.6 2.2.7 2 2.1 1-.7 3.8-2.7.2-1.5 1.8.4 2.5-3.6 1.5-1.6-2h-2.6l-1.6 2-3.6-1.5.4-2.5-1.5-1.8-2.7-.2-.7-3.8 2.1-1 .7-2-1.6-2.2 2.8-3 2.4 1.3 2-.9Z'}),
            h('circle',{cx:12,cy:12,r:3.6}))),
        engineMenu,modelDialog,
        tip&&current&&!opened&&h(Anchored,{anchor:ref,kind:'tip',accent:marks[current.key][0],tipId,onDismiss:hideTip},
          h(ChatSummary,{row:current,profile:profileKey,running,modelName:models.find(m=>m.id===current.id&&m.name!==m.id)?.name})),
        opened==='dashboard'&&h(ChatDashboard,{chatId:sessionId,back:()=>{
          closeMenus()
          gear.current?.focus({preventScroll:true})
          void run('view','colibri',{resident:true})
          directory?.load?.()?.catch(()=>fail('Harness catalog not available.'))
        }}))
    }
    // No explicit model on service activation. Colibrì resolves its default before applying the common loading policy.
    const serviceTarget = row => row.key==='colibri'?'':row.key==='splash'?
      (row.models.find(m=>m.id===row.selected&&m.splash?.ready)||row.models.find(m=>m.splash?.ready))?.id||'':row.selected||''
    const engineTabs = ['Service', 'Models', 'Assistant', 'Performance', 'Installation']
    const groupSettings = (label, ...kids) =>
      h('details', { className: 'limfold' }, h('summary', null, label), el('stack', ...kids))
    async function selectPath(hub,kind,done) {
      try {
        const {path}=await request({op:'lim',action:'pick',kind})
        if(path) await done(path)
      } catch(e) {hub.fail(e.message)}
    }
    function LibraryPanel({hub}){
      const {data:d,busy,run}=hub
      const [filter,select]=useState('All')
      const [tags,setTags]=useState([])
      const [draft,setDraft]=useState({})
      const [prep,setPrep]=useState(null)
      async function prepareModel(row,k){
        const job={name:row.name,path:row.path,engine:k}
        setPrep(job)
        const result=await run('libraryPrepare','colibri',{engine:k,path:row.path})
        setPrep(result?{...job,complete:true}:null)
      }
      function progress(){
        if(!prep)return null
        const steps=prep.engine==='exo'?['Checking model files','Identifying model source','Preparing EXO configuration','Completed']:
          ['Checking model files','Preparing Colibrì metadata','Completed']
        const current=prep.complete?steps.length-1:Math.max(0,steps.findIndex(label=>d.stage===label+'…'))
        return h('div',{role:'status','aria-live':'polite',className:'limSupport'},
          strong(prep.name+' · '+names[prep.engine]),el('row',...steps.map((label,i)=>
            badge451((i<current||prep.complete?'✓ ':i===current?'● ':'')+label+(i===current&&!prep.complete?'…':''),
              i<current||prep.complete?'#13ac83':i===current?'#4282dc':'#8992a2'))))
      }
      const rows=d.libraryRows||[]
      const formats=['All',...['GGUF','Safetensors','Other'].filter(v=>rows.some(r=>r.data.format===v))]
      const options=['MLX','Colibrì Native','Dense','MoE','MTP','Possible duplicates']
      const has=(row,v)=>v==='Possible duplicates'?row.duplicate:v==='MTP'?!!row.data.mtp&&row.data.mtp!=='Not detected':v===row.data.variant||v===row.data.kind
      const candidates=rows.filter(r=>r.duplicate)
      const activeFormat=formats.includes(filter)?filter:'All'
      const applyAlias=async(row,repo)=>{
        if(await run('libraryAlias','colibri',{path:row.path,repo:repo.trim()}))setDraft({})
      }
      const alias=row=>row.exo?.editable&&el('stack',
        input4('EXO repository ID',draft[row.path]??row.exo.manual??'',value=>setDraft(old=>({...old,[row.path]:value})),row.exo.id||'organization/model',{disabled:busy||d.active==='exo',maxLength:96}),
        hint(d.active==='exo'?'Stop EXO to edit imports.':'Use the exact published ID for these weights. The folder stays in place.'),
        el('row',action('Save repository',()=>applyAlias(row,draft[row.path]),busy||d.active==='exo'||!draft[row.path]?.trim()),
          row.exo.manual&&action('Use automatic detection',()=>applyAlias(row,''),busy||d.active==='exo')))
      const names={colibri:'Colibrì',llamacpp:'llama.cpp',omlx:'oMLX',exo:'EXO',splash:'Splash'}
      function support(row,k){
        const state=row.status[k],reason=row.reason[k]
        const done=state==='Verified',available=state==='Compatible',unsupported=state==='Unsupported'
        const exo=k==='exo'&&row.exo
        const prepare=!done&&(k==='colibri'&&row.prepareGGUF||
          exo&&!exo.download&&!row.data.issue&&(!exo.issue||exo.issue==='Missing repository information')&&
          !exo.card&&exo.suggestion&&state==='Preparation required')
        const setup=state==='Preparation required'||prepare
        const button=prepare?action('Prepare for '+names[k],()=>prepareModel(row,k),busy||!!d.active,'primary'):
          !done&&!available&&!unsupported&&!setup?action('Check compatibility',()=>run('libraryProbe','colibri'),busy):null
        const detail=done?'Loaded successfully with this build.':unsupported?'':prepare?
          d.active?'Stop the active engine to prepare this model.':exo?
          'Identify local weights and create a card for this cluster. No download.':'Create metadata beside the GGUF. The weights stay in place.':
          row.data.issue?'Finish the download, then refresh.':
          available?'Load to verify · Select this model in chat.':
          exo?.card&&reason?.includes('offline')?'Start EXO and select this model in chat.':
          exo?.issue==='Missing repository information'?'Enter the original repository in Technical details.':
          reason==='Model not recognized in the downloaded text catalog'?'Check the model card and completed downloads in EXO.':
          reason
        return h('div',{className:'limSupport',key:k},
          el('split',strong(names[k]),done?badge451('Ready','#13ac83'):available?badge451('Available','#4282dc'):unsupported?badge451('Unsupported','#8992a2'):
            setup?badge451('Setup needed','#d2841b'):button),
          detail&&hint(detail),prepare&&el('row',button))
      }
      const visible=rows.filter(r=>(activeFormat==='All'||r.data.format===activeFormat)&&tags.every(v=>has(r,v)))
      const size=n=>n>1073741824?(n/1073741824).toFixed(2)+' GiB':(n/1048576).toFixed(1)+' MiB'
      const browse=path=>run('libraryOpen','colibri',{path})
      return h('details',{className:'limfold limLibrary',onToggle:e=>{if(e.target===e.currentTarget&&e.currentTarget.open&&!busy)void run('view','colibri',{libraryCheck:true})}},
        h('summary',null,'Model Library'+(d.libraryRows?' · '+rows.length+' entries · '+size(rows.reduce((a,b)=>a+b.data.bytes,0)):'')),
        el('stack',
          el('split',el('stack',strong('Shared models'),hint(d.paths.models)),
            el('row',action('Open in Finder',()=>browse(d.paths.models),busy),
              action('Refresh library',()=>run('libraryScan','colibri'),busy,'primary'))),
          hint('Choose a folder to see where it runs. Refresh checks metadata only. Preparing a model is a separate, one-time step.'),
          fold('Model status guide',
            el('limSupportGrid',...[
              ['Ready','#13ac83','Loaded successfully with this build. It may be off now.'],
              ['Available','#4282dc','Recognized. Load it in chat to verify.'],
              ['Setup needed','#d2841b','Follow the instructions for that engine.'],
              ['Unsupported','#8992a2','This engine does not recognize this format.']
            ].map(([label,color,description])=>h('div',{key:label,className:'limSupport'},el('row',badge451(label,color)),hint(description)))),
            hint('If recognition is uncertain, Check compatibility refreshes the index without starting an engine.')),
          d.libraryRows&&el('limFilters',
            el('row',strong('Format'),...formats.map(v=>action(v,()=>select(v),busy,v===activeFormat?'primary':''))),
            el('row',strong('Features'),...options.map(v=>h('button',{key:v,type:'button','aria-pressed':tags.includes(v),disabled:busy||!tags.includes(v)&&!rows.some(r=>has(r,v)),onClick:()=>setTags(old=>old.includes(v)?old.filter(x=>x!==v):[...old,v])},v))),
            el('split',hint(visible.length+' of '+rows.length+' entries · '+size(visible.reduce((a,r)=>a+r.data.bytes,0))),
              (tags.length>0||activeFormat!=='All')&&action('Clear filters',()=>{select('All');setTags([])},busy))),
          candidates.length>0&&el('stack',
            el('row',badge451(candidates.length+' possible duplicates','#d2841b'),
              action('Compare weights',()=>run('libraryCompare','colibri'),busy||!!d.active)),
            hint(d.active?'Stop the engine before comparing weights.':'Reads all candidate weights once using SHA-256. Large files can take several minutes. No files are removed.')),
          d.libraryRows&&!visible.length&&hint(rows.length?'No matching models.':'Add one folder per model, then refresh.'),
          ...visible.map(row=>h('details',{key:row.key||row.path,className:'limfold limModelRow'},
            h('summary',null,row.name+' · '+[row.data.format,row.data.variant,size(row.data.bytes)].filter(Boolean).join(' · ')+(row.matches?(row.matches.length?' · Identical weights':' · Different weights'):row.duplicate?' · Possible duplicate':'')),
            el('stack',
              row.duplicate&&hint(row.matches?(row.matches.length?'Identical weights · '+row.matches.join(' · '):'Different weight contents'):'Matching format and weight sizes. Compare to verify.'),
              prep?.path===row.path&&progress(),
              el('limSupportGrid',...Object.keys(names).filter(k=>row.status[k]).map(k=>support(row,k))),
              fold('Technical details',
                hint(row.path),
                el('row',...[row.data.arch,row.data.kind,row.data.quant,row.data.mtp].filter(v=>v&&v!=='Unknown'&&v!=='Not detected').map(v=>pill(String(v)))),
                row.exo?.id&&hint('EXO repository · '+row.exo.id),
                row.exo?.card&&hint('EXO card · '+row.exo.card+' · '+row.exo.namespace),
                alias(row),
                ...Object.keys(names).filter(k=>row.status[k]).map(k=>hint(names[k]+' · '+row.status[k]+' · '+row.reason[k])),
                el('row',action('Show folder',()=>browse(row.path),busy),action('Recheck compatibility',()=>run('libraryProbe','colibri'),busy)))))),
          hint('Deleting shared weights affects every linked engine.')))
    }
    function Workspace({hub,open}) {
      const {data:d,busy,run}=hub
      const pick=create=>selectPath(hub,'folder',path=>{
        if(!d.libraryExists||window.confirm('Change the engine folder? The links of the five projects will be set to the new folder. The files remain where they are.'))return run('workspace','colibri',{path,create,shared:true})
      })
      return el('stack limcard44',
        el('split',strong('LIM workspace'),hint(d.libraryExists?'Linked':'To be created')),
        hint(d.library||'Choose a folder to get started.'),
        hint('Engines contains private builds and caches. LLMs holds shared weights. Desktop apps keep their native libraries.'),
        el('row',action('Create LIM in...',()=>pick(true),busy,d.libraryExists?'':'primary'),
          action('Use existing folder',()=>pick(false),busy)),
        ...(d.paths?['engines','models'].map(kind=>{
          const change=path=>{
            if(window.confirm('Change this path? No files will move. Existing builds stay registered. Custom model locations are preserved.'))
              return run('libraryPaths','colibri',{kind,path})
          }
          return el('stack',el('split',strong(kind==='engines'?'Engine installations':'Shared model library'),
            el('row',action('Change',()=>selectPath(hub,'folder',change),busy),action('Reset to default',()=>change(''),busy))),hint(d.paths[kind]))
        }):[]))
    }
    const appLinks={
      strata:'https://github.com/Niko1221/Strata/releases/latest',
      ollama:'https://ollama.com/download/mac',
      lmstudio:'https://lmstudio.ai/download',
      unsloth:'https://unsloth.ai/docs/basics/unsloth-studio'
    }
    function officialLink(url,label){
      return h('a',{href:url,target:'_blank',rel:'noopener noreferrer',className:'limlink441'},label+' ↗')
    }
    function AppSetup({hub,r}){
      const [copied,done]=useState('')
      const cmd='curl -fsSL https://lmstudio.ai/install.sh | bash'
      const check=()=>hub.run('view',r.key,{inspect:true})
      return el('stack limcard44',
        el('split',strong('Application and library'),action('Check again',check,hub.busy)),
        hint(r.exe?'Command found · '+r.exe:r.setup?.help||r.issue),
        r.issue&&officialLink(appLinks[r.key],'Installation of '+r.name),
        r.key==='lmstudio'&&el('stack',
          strong('Headless startup'),
          hint('LIM tries llmster first. If unavailable, the desktop app may open.'),
          groupSettings('How to install llmster',
            hint('Optional. Review the official guide before running the installer in Terminal.'),
            h('code',null,cmd),
            el('row',action('Copy command',async()=>{
              try{await navigator.clipboard.writeText(cmd);done('Copied')}catch{done('Select the command and press ⌘C.')}
            }),hint(copied),officialLink('https://lmstudio.ai/docs/developer/core/headless','Official guide')))),
        hint('The models remain in the original library.'))
    }
    function setupTab(r){
      return r.live||r.external||r.key==='exo'&&!r.issue||['ready','models'].includes(r.setup?.state)?'Service':'Installation'
    }

    function familyOptions(selective,change,basic,setBasic,busy){
      return el('stack limcard44',
        field4('Colibrì Build',dropdown(selective?'selective':'complete',[
          ['complete','Complete · all families'],
          ['selective','Selective · only models in LLMs']
        ],value=>change(value==='selective'))),
        hint(selective
          ?'Add the models in LLMs first. A new family can request a new build.'
          :'Only one version with all registry executables, even if LLMs is empty. It takes more time and space.'),
        flag('CPU only',basic,setBasic,busy),
        hint(basic?'Metal disabled for this build.':'Metal where supported. The GPU actually used depends on the model and profile.'))
    }
    function familyInfo(f){
      if(!f?.executables?.length)return null
      return groupSettings((f.scope==='complete'?'Full':'Selective')+' · '+f.executables.length+' executables',
        strong('Metal support detected'),hint(f.metal.join(' · ')||'None'),
        strong('Other executable'),hint(f.executables.filter(a=>!f.metal.includes(a)).join(' · ')||'None'),
        hint('The chat catalog shows only compatible models. Metal support does not measure GPU activity.'))
    }
    function SourcePanel({hub,r,go}) {
      const {run,busy,data:d}=hub
      const {repo:official,source,checks,update}=r.sourceInfo||{}
      const [target,setTarget]=useState(null)
      const tested=r.key==='splash'?'4250b8664936b2cfb21d556bea517c9dfe1961a8':''
      const [method,methodSet]=useState('auto'),[archive,file]=useState(''),
        [repo,project]=useState(official),[ref,branch]=useState(tested||'HEAD'),
        [selective,selectScope]=useState(false),[basic,base]=useState(false),[apply,use]=useState(true),[keepRoot,keep]=useState(!!r.config.root&&!!r.libraryAvailable)
      if(!official)return h(AppSetup,{r,hub})
      const state=r.setup?.state, saved=source
      const choice=r.setup?.found||[]
      const local=method==='local'
      const args={method,archive,privateRust:r.key==='exo',repo:local?official:repo.trim()||official,ref:local?'HEAD':ref.trim()||'HEAD',basic,apply,keepRoot,...(r.key==='colibri'?{selective}:{})}
      const blocked=busy||r.live||r.external||d.active===r.key
      function install(compile,retry=false){
        const origin=retry?source.source:local?archive:args.repo+' @ '+args.ref
        if(!window.confirm(origin+'\n\n'+(compile?'Building runs third-party code and may download dependencies. Proceed only if you know the source.':'Save these sources without compiling them?')))return
        run('download',r.key,{...args,repo:retry?official:args.repo,trust:args.repo,source:source?.source,compile,retry,confirm:true})
      }
      const remote=!local&&update?.repo===args.repo&&update.ref===args.ref?update:null
      const choices=el('stack',
        flag('Use this version after verification',apply,use,busy),
        r.config.root&&flag('Keep the current model library',keepRoot,keep,busy),
        keepRoot&&hint(r.config.root))
      const downloading=el('stack limcard44',
          el('split',strong('Install from sources'),hint(official)),
          r.key==='splash'&&hint('Metal · Python 3.12–3.14 · Xcode Metal Toolchain. Build scans the shared library. Choose Download DFlash2 below only for the families you need.'),
          r.key==='exo'&&hint('You need Git, Xcode CLI, Python, uv and Node.js with npm. If Rust is missing, Download and build it prepares it in Tools from rust-lang.org, without changing the PATH of the Mac.'),
          r.key==='exo'&&el('stack',
            el('row',h('label',{className:'pill',style:{cursor:'pointer'}},'Compare build JSON',h('input',{hidden:true,type:'file',accept:'.json',disabled:busy,onChange:async ev=>{
              const f=ev.target.files[0];ev.target.value=''
              if(!f)return
              try{
                if(f.size>4096)throw Error()
                const v=JSON.parse(await f.text())
                if(v.format!=='lim/exo-1'||typeof v.build!=='string'||!v.build||v.build.length>220||!Number.isSafeInteger(v.wire)||v.wire<0||
                  (v.commit!=null&&(typeof v.commit!=='string'||!/^[0-9a-f]{40}$/.test(v.commit)))||
                  (v.lock!=null&&(typeof v.lock!=='string'||!/^[0-9a-f]{64}$/.test(v.lock))))throw Error()
                setTarget(v)
              }catch{setTarget(null);hub.fail('Invalid EXO build card.')}
            }}))),
            target&&el('stack',strong('Reference Build · Protocol '+target.wire),hint(target.build),
              r.cluster?.compatibility?note((()=>{
                const local=r.cluster.compatibility
                if(local.wire!==target.wire||local.build!==target.build)return 'Different protocol or build.'
                if((target.lock&&local.lock&&target.lock!==local.lock)||(target.commit&&local.commit&&target.commit!==local.commit))return 'Coincident builds, different sources or dependencies.'
                return target.lock&&local.lock&&target.commit&&local.commit?'Build, protocol, revision, and dependencies file match.':'Build and protocol coincide. Incomplete origin.'
              })()):hint('Start the node for comparison.'),
              target.commit?action('Use official revision · '+target.commit.slice(0,10),()=>{project('exo-explore/exo');branch(target.commit);methodSet('zip')},busy):hint('Official revision not available.'),
              hint('The choice only sets the revision and the official repository. To install it stop EXO and confirm Download and build.'))),
          d.libraryExists&&hint('Destination · '+(d.paths?.engines||d.library)+'/'+(r.key==='llamacpp'?'llama.cpp':r.key)),
          groupSettings('Method, version and repository',field4('Source',dropdown(method,[['auto','GitHub · ZIP, then Git if necessary'],['zip','GitHub · ZIP only'],['git','GitHub · Git only'],['local','ZIP on Mac']],methodSet)),
          local?el('row',action('Choose ZIP',()=>selectPath(hub,'file',file),busy),hint(archive||'No file chosen')):
            groupSettings('Version and repository',input4('Public repository',repo,project,official),input4('Branch, tag or commit',ref,branch,'HEAD'),
              hint('HEAD follows the default version. For a fork it indicates owner/project.'))),
          !local&&tested&&el('row',action('Tested revision',()=>{project(official);branch(tested)},busy||args.repo===official&&args.ref===tested),action('Latest upstream',()=>{project(official);branch('HEAD')},busy||args.repo===official&&args.ref==='HEAD')),
          !local&&hint(tested&&args.ref===tested&&args.repo===official?'Tested with LIM 6.1.3':args.ref==='HEAD'?'Latest version of the main branch':'Chosen version · '+args.ref),
          r.key==='omlx'&&flag('Basic MLX without additional kernels',basic,base,busy),
          r.key!=='colibri'&&choices,
          (r.live||r.external||d.active===r.key)&&note('Stop the engine before installing a version.'),
          el('row',action('Check Mac requirements',()=>run('requirements',r.key,args),busy),
            !local&&action('Look for updates on GitHub',()=>run('upstream',r.key,args),busy)),
          checks&&el('limchecks44',...checks.map(s=>hint(s))),
          remote&&el('stack',hint((remote.sha===saved?.sha?'Sources already updated':saved?.sha?'Version different from the one downloaded':'Version available on GitHub')+' · control of the '+new Date(remote.date).toLocaleString('en-US')),
            remote.published&&strong('Published on '+new Date(remote.published).toLocaleDateString('en-US',{dateStyle:'long'})),
            remote.summary&&hint(remote.summary),
            groupSettings('Technical identifier',hint(remote.sha))),
          el('row',action(local?'Import and compile':'Download and build',()=>install(true),blocked||!d.libraryExists||(local&&!archive),'primary'),
            action(local?'Import without compiling':'Download without building',()=>install(false),blocked||!d.libraryExists||(local&&!archive))),
          saved&&groupSettings('Technical details of the sources',hint(saved.source),hint(saved.hash?'SHA-256 archive · '+saved.hash:'Git · '+saved.sha)))
      const needsBuild=state==='build'||saved&&!r.installs.some(v=>!v.missing&&v.source===saved.source)
      return el('stack',
        r.key==='colibri'&&state!=='root'&&familyOptions(selective,selectScope,basic,base,busy),
        r.key==='colibri'&&state!=='root'&&choices,
        r.key==='colibri'&&blocked&&hint('Turn off Colibrì to compile a new version.'),
        r.key==='colibri'&&saved&&!needsBuild&&el('stack',
          hint('Reuse already downloaded sources without a new download.'),
          action('Recompile from saved sources',()=>install(true,true),blocked)),
        state==='link'&&el('stack limcard44',strong('Versions already available'),hint('Verify and connect a local version without downloading the project.'),
          ...choice.map(v=>el('stack',strong(v.label),hint(v.exe),action('Verify and connect',()=>{
            if(window.confirm('Check and run the local engine in '+v.exe+'?'))run('install',r.key,{config:{...v,label:r.installs.find(x=>x.exe===v.exe)?.label||v.label}})
          },blocked,'primary')))),
        needsBuild&&el('stack limcard44',strong('Sources already present'),hint(r.setup.source),
          r.key==='omlx'&&flag('Basic MLX without additional kernels',basic,base,busy),
          el('row',action('Check Mac requirements',()=>run('requirements',r.key,args),busy),
          action('Build this version',()=>{
            if(saved)return install(true,true)
            if(window.confirm('Compile and run local sources in '+r.setup.source+'?'))run('buildVersion',r.key,{confirm:true,privateRust:r.key==='exo',basic,...(r.key==='colibri'?{selective,apply}:{}),config:{...r.config,exe:r.setup.source,output:r.setup.output||'',label:'Local · '+new Date().toLocaleString('en-US')}})
          },blocked,'primary')),checks&&el('limchecks44',...checks.map(s=>hint(s)))),
        state==='root'&&h(Workspace,{hub}),
        state==='download'?downloading:state!=='root'&&groupSettings('Download another version or look for updates',downloading))
    }
    function Connections({r,hub}){
      const c=r.connection
      if(!c)return null
      const {run,busy}=hub
      const set=extra=>run('connection',r.key,{link:c.link,sync:c.sync,...extra})
      const clean=c.obsolete.length&&r.models.length&&c.revision!=null&&c.canonical===r.provider&&!r.duplicate
      return el('stack limcard44',el('split',strong(c.registered?'Connected provider':'Provider to connect'),hint('Key · '+c.credential)),
        flag('Connect automatically on activation',c.link,v=>set({link:v}),busy),
        flag('Add new models to the Harness catalog',c.sync,v=>set({sync:v}),busy||!c.link),
        hint(c.pending?c.pending+' To be connected':r.models.length?'Catalog aligned for available models':'No model available'),
        c.error&&note(c.error,true),
        !!clean&&groupSettings('Items absent from the catalog · '+c.obsolete.length,
          hint('Make sure the library is accessible. The files on the disk remain intact.'),
          ...c.obsolete.map(id=>el('split',hint(id),action('Remove from Models',()=>{
            if(window.confirm('Remove only the registration of '+id+' From Harness?'))run('prune',r.key,{confirm:true,revision:c.revision,ids:[id]})
          },busy)))))
    }
    function macHealth(d,run,busy){
      const m=d.macCheck, pressure=m?.pressure, growth=m?.delta
      const risk=pressure>=2||growth>=256
      return groupSettings('Mac resources and engine ports',
        el('split',hint('Read memory pressure, swap and inactive engine ports on demand. No profiles are changed.'),
          action('Check Mac',()=>run('inspectMac','colibri'),busy)),
        m&&el('stack',
          hint('Snapshot · '+new Date(m.at).toLocaleTimeString('en-US')+' · Run again to refresh.'),
          el('limgrid',stat4('Unified memory',d.ram+' GiB'),
            stat4('Memory pressure',({1:'Normal',2:'High',4:'Critical'})[pressure]||'Not measured'),
            stat4('Swap',m.swap==null?'Not measured':fmt(m.swap,2)+' GiB'),
            growth!=null&&stat4('Swap change',fmt(growth,1)+' MiB')),
          risk&&note('Before starting another model, close heavy apps or reduce context and cache budgets. Review Models for engine-specific suggestions.',true),
          m.listeners.length?note('Inactive ports in use or unavailable · '+m.listeners.map(x=>x.key+' '+x.port).join(', ')+'. Check Service before starting. LIM will not terminate an unknown process.',true):
            hint('No busy ports detected for inactive engines. This does not rule out background processes.')),
        el('split',hint('Save engine status, aggregate token counts and the last Mac snapshot. No messages, model names, paths, network addresses or keys.'),
          action('Export diagnostics',()=>run('exportHealth','colibri'),busy)),
        hint('Estimates assume fully resident weights plus known cache budgets. Actual use varies with memory mapping, streaming, context and runtime overhead.'),
        ...d.rows.map(row=>{
          const model=row.models.find(x=>x.id===(row.id||row.selected))||row.models[0]
          const p=model?.capabilities?.plan
          return el('stack',el('split',strong(row.name),hint(!p?.weights?'Estimate unavailable':fmt(p.weights+p.extra,2)+' GiB · '+model.id)),
            (risk||p?.large)&&hint(model?.capabilities?.advice))
        }))
    }
    function Communication({r,hub}){
      const [id,pick]=useState('')
      const m=r.models.find(x=>x.id===id)||r.models.find(x=>x.id===(r.id||r.selected))||r.models[0]
      if(!m)return null
      return groupSettings('Communication by model',
        field4('Edit profile',dropdown(m.id,r.models.map(a=>[a.id,a.id]),pick)),
        h(ModelPolicy,{key:m.id+JSON.stringify(m.communication),m,r,hub}))
    }
    function ModelPolicy({m,r,hub}){
      const c=m.communication||{}, a=m.capabilities||{}
      const [profile,set]=useState(c.tools?profileName(c.tools):'inherit'),
        [tools,change]=useState(c.tools||r.toolFlags),[strategy,select]=useState(c.strategy||'inherit')
      return el('stack limcard44',
        m.history&&el('stack',
          el('split',strong('Last load'),pill(m.history.result+' · '+fmt(m.history.ms/1000,1)+' s')),
          hint('Mac pressure · '+({1:'Normal',2:'High',4:'Critical'}[m.history.peak]||'Not reported')+
            (m.history.growth!=null?' · Peak swap increase '+fmt(m.history.growth)+' MiB':'')),
          hint(fmt(m.history.loads)+' loads · '+fmt(m.history.critical)+' critical · '+fmt(m.history.turns)+' completed turns'+
            (m.history.lastTurn!=null?' · Last '+fmt(m.history.lastTurn/1000,1)+' s':''))),
        m.history?.peak===4&&note('Critical pressure on the last load with these settings.',true),
        a.plan?.weights>0&&hint((r.key==='strata'?'Known GGUF files · ':'Full weight size · ')+fmt(a.plan.weights,2)+' GiB + known buffers or draft · '+fmt(a.plan.extra,2)+' GiB. Context and runtime overhead vary.'),
        (a.warning||a.plan?.large)&&note('Review memory before loading. Consider a shorter context or smaller cache.',true),
        hint([a.arch,m.format,m.bytes>0&&gib4(m.bytes/2**30),a.metal&&'Metal',a.mtp&&'MTP'].filter(Boolean).join(' · ')),
        hint(a.advice),
        field4('Tools',dropdown(profile,[['inherit','Follow the engine'],...Object.entries(profiles4).map(([v,[s]])=>[v,s])],set)),
        profile==='custom'&&el('limchoices',...Object.entries(quickLabels).map(([key,label])=>flag(label,tools[key],v=>change({...tools,[key]:v})))),
        field4('Compaction',dropdown(strategy,[['inherit','Follow the engine'],['local','Local'],['auto','Automatic'],['native','Native']],select)),
        hint(strategy==='native'?'Harness can ask the model to summarize.':strategy==='auto'?'The summary may require additional inference.':strategy==='local'?'Local summary without model calls.':'Use the engine strategy.'),
        el('split',hint('Only for this model in Local Inference Manager.'),
          action('Save profile',()=>hub.run('policy',r.key,{id:m.id,profile,tools,strategy}),hub.busy,'primary')))
    }

    function SoftwareUpdates({state,locked}) {
      const [expanded,expand]=useState(false),[notes,showNotes]=useState(false)
      const [work,setWork]=useState(''),[error,fail]=useState(''),[live,setLive]=useState(null)
      const [confirmedTag,ask]=useState('')
      useEffect(()=>{setLive(null)},[state])
      const u=live||state
      useEffect(()=>{
        if(!u?.scheduled)return
        let closed=false,timer
        async function poll(){
          try{
            const next=await request({op:'updates',action:'view'})
            if(closed)return
            if(!next.scheduled){setLive(next);window.dispatchEvent(new Event('lim-refresh'));return}
          }catch{}
          if(!closed)timer=setTimeout(poll,1000)
        }
        timer=setTimeout(poll,1000)
        return ()=>{closed=true;clearTimeout(timer)}
      },[u?.scheduled])
      if(!u)return null
      const wait=!!(work||u.stage)
      const disabled=wait||locked
      const tag=u.latest
      const confirm=confirmedTag===tag&&!!tag
      const url='https://github.com/carmelosammarco/Local-Inference-Manager/releases/tag/lim-v'+tag
      const label=u.scheduled?'Restart pending':u.stage?'Checking…':u.fault?'Update issue':u.skip?'Version skipped':u.later?'Reminder set':
        u.available?'Update available':u.checked?'Up to date':'Software updates'
      const receipt={
        installed:u.ready?'Update confirmed. LIM '+u.version+' is running and the dashboard is ready.':'Update installed. Checking LIM '+u.version+'.',
        restored:'The update failed. Your previous plugin was restored.',
        changed:'Your Harness profile changed. Review it and check again.',
        cancelled:'Restart cancelled. No update is pending.',
        declined:'Harness did not accept the quit request. Nothing was installed. Try again when ready.',
        permission:'macOS blocked the quit request. Review Automation permissions or install manually.',
        reopened:'Harness reopened before installation. Nothing was installed. Retry when ready.',
        process:'Could not verify the Harness session. Check for extra instances and try again.',
        integrity:'The saved package failed verification. Download the official release again.',
        expired:'Harness did not finish quitting in time. No update is pending.',
        manual:'Open Harness Plugins and reinstall the saved recovery package. '+(u.recovery||'')
      }[u.result]
      async function change(action,value){
        if(wait)return
        fail('')
        setWork(action==='install'?'Verifying the release and preparing recovery…':action==='check'?'Checking GitHub…':'Saving…')
        let timer
        if(action==='install')timer=setInterval(async()=>{
          try{const x=await request({op:'updates',action:'view'});if(x.stage)setWork(x.stage)}catch{}
        },700)
        try{
          const x=await request({op:'updates',action,value})
          setLive(x)
          if(action==='install'||action==='check'||action==='undo')expand(true)
          if(action==='later'||action==='skip')expand(false)
          if(action!=='install')showNotes(false)
          ask(false)
          window.dispatchEvent(new Event('lim-refresh'))
        }catch(e){fail(e.message)}
        finally{clearInterval(timer);setWork('')}
      }
      const show=expanded||u.notify||u.scheduled||receipt||error
      return el('limupdates',
        h('button',{type:'button',className:'limver','aria-expanded':expanded,
          onClick:()=>expand(!expanded),title:'Software updates'},
          h('i',{className:u.notify?'fresh':u.fault?'warn':''}),'LIM '+u.version+' · '+label+'  '+(expanded?'▴':'▾')),
        show&&el('limupdatebox',
          receipt&&el('split',hint(receipt+(u.reopenFailed?' LIM could not confirm the automatic restart. Check the version shown above.':'')),action('Dismiss',()=>change('dismiss'),wait)),
          u.scheduled ? el('stack',strong('Restarting Harness for LIM '+tag),
            hint('Respond to any save prompts. Harness will reopen after installation. Cancelling quit cancels the update.'),
            el('row',action('Cancel update',()=>change('cancel'),wait))) :
          el('stack',
            u.available&&(expanded||u.notify)&&el('stack',
              el('split',strong('LIM '+tag+' is available'),action(notes?'Hide notes':"What's new",()=>showNotes(!notes))),
              notes&&el('stack',h('pre',null,u.notes||'See the release on GitHub.'),officialLink(url,'Full release notes')),
              u.manual&&hint('This profile requires manual installation. Download the TGZ and open Harness → Plugins.'),
              !confirm&&el('row',
                u.manual?officialLink(url,'Download on GitHub'):action('Update now',()=>ask(tag),disabled,'primary'),
                u.skip||u.later?action('Restore notification',()=>change('undo',tag),wait):
                  action('Remind me later',()=>change('later',tag),wait),
                !u.skip&&action('Skip this version',()=>change('skip',tag),wait)),
              confirm&&el('stack',hint('Save work in all windows first. LIM will verify '+tag+', ask Harness to quit, install and reopen the app. Cancelling quit cancels the update. Worker and engines stay unchanged.'),
                el('row',action('Update and restart',()=>change('install',tag),disabled,'primary'),action('Cancel',()=>ask(false),wait)))),
            expanded&&el('stack',
              flag('Automatically check for updates',u.auto,v=>change('auto',v),wait),
              hint('Stable releases · Once a day when idle · '+(u.checked?'Last verified '+new Date(u.checked).toLocaleString():'No successful check yet')),
              el('row',action('Check for updates',()=>change('check'),disabled),officialLink('https://github.com/carmelosammarco/Local-Inference-Manager/releases','All releases'))),
            locked&&hint('Wait for the current operation to finish. Disconnect active RPC leases before updating.')),
          h('div',{role:'status'},work||u.stage||error||u.fault||'')))
    }

    function Dashboard({chatGuard,chatId}={}) {
      const guard = useRef({})
      function leave(next) {
        if (busy || guard.current.pending) return
        if (
          (guard.current.draft || guard.current.paths) &&
          !window.confirm('Discard unsaved changes?')
        )
          return
        if (next) go(next)
        else choose('')
      }
      const hub = useHub(false,true,undefined,undefined,chatId)
      let { data: d, run, error, busy } = hub
      const previousLoad = useRef(null)
      useEffect(()=>{
        const row=d?.rows?.find(x=>x.key==='exo'&&x.live)
        if(!row){previousLoad.current=null;return}
        if(row.fault)previousLoad.current=row.fault
        else if(row.id&&!row.lazy&&row.cluster?.primary&&row.cluster.stable&&previousLoad.current===error){
          previousLoad.current=null
          hub.fail('')
        }
      },[d,error])
      const [key, choose] = useState(''),
        [compare, select] = useState({}),
        [full, setFull] = useState(false),
        [tab, go] = useState('Service')
      if(chatGuard)chatGuard.current={
        get dirty(){return guard.current.paths||guard.current.draft||guard.current.chatEdit},
        get pending(){return guard.current.pending||busy}
      }
      const style = h('style', null, limStyles)
      if (!d) return el('cm lim', style, error || 'Checking installations…')
      const transition=transitionState(d)
      const phase=busy&&(transition.leaving||transition.launching)?transition.phase:''
      if(phase&&d.phaseKey&&d.rows.some(row=>row.key===d.phaseKey)){
        d={...d,active:d.phaseKey,rows:d.rows.map(row=>{
          if(row.key===d.phaseKey)return {...row,live:true,transition:phase,leaving:transition.leaving,...(row.rpc&&d.rpcProgress?.rows?{rpc:{...row.rpc,traffic:d.rpcProgress,linked:d.rpcProgress.rows.map(x=>x.name),linkedIds:d.rpcProgress.rows.map(x=>x.id)}}:{})}
          return row.live&&!row.external?{...row,live:false,id:null,processing:false}:row
        })}
      }
      const r = d.rows.find((x) => x.key === key),
        active = d.rows.find((x) => x.key === d.active)
      const chooseEngine = (x, t) => {
        choose(x.key)
        go(t || (x.issue ? 'Installation' : 'Service'))
        hub.fail('')
      }
      const btn = (name, fn, off, cls) => action(name, fn, !!(busy || off), cls)
      function power(x){
        if(x.transition){
          const label=x.leaving?'Stopping…':x.transition+'…'
          return btn(label,undefined,true,'limwaiting')
        }
        if(x.live)return btn('Stop',()=>{if(!x.rpc?.owner||window.confirm('Disconnect '+x.rpc.owner+'? This interrupts its model.'))run('stop',x.key,{confirmOwner:x.rpc?.confirmation})},x.external||x.processing,'limoff')
        const blocked=x.external||x.issue||x.processing||(x.setup&&x.setup.state!=='ready'&&!(x.rpc?.settings.enabled&&x.rpc.settings.role==='worker'&&x.rpc.build))||
          (x.needsModel&&!x.models.length)||(x.key==='exo'&&!x.role)
        const retry=x.fault&&!blocked
        return btn(retry?'Retry':'Start',()=>{
          const mac=d.macCheck
          if(mac&&Date.now()-mac.at<60000&&(mac.pressure>=2||mac.delta>=256)&&
            !window.confirm('The last Mac check showed memory pressure or growing swap. Start '+x.name+' anyway?'))return
          return x.key==='exo'?run('join','exo'):run('start',x.key,{id:serviceTarget(x)})
        },
          blocked,retry?'limoff':'limon')
      }
      const card = (x) => {
        const cluster=x.key==='exo'&&x.live?x.cluster:null
        const loading=cluster?.loading||cluster?.downloading
        const waiting=x.key==='exo'&&(!cluster?.stable||(x.role!=='worker'&&(!cluster.primary||cluster.saved)))
        const tone=x.transition?'pending':x.external?'idle':x.fault||cluster?.failed?'error':
          !x.live?'idle':loading||waiting||x.lazy||(x.key!=='exo'&&!x.id&&!x.processing&&!x.rpc?.sharing)?'pending':'live'
        return h(
          'div',
          {key:x.key, role:'group','aria-label':x.name,'data-engine':x.key,'data-state':x.setup?.state,
            'data-tone':tone,'data-trace':tone==='pending'&&!!(x.transition||loading),className:'limcard'},
          el('limcardhead', el('limrow',mark(x.key),h('h3',null,x.name)),status4(x)),
          el('tail',el('limpower',
            btn('Manage',()=>chooseEngine(x,setupTab(x))),power(x))),
        )
      }
      const picks = d.rows
        .filter((x) => !x.issue && !x.external && x.models.some((m) => m.id === compare[x.key]))
        .map((x) => ({ key: x.key, id: compare[x.key] }))
      const reports = d.rows.flatMap((x) =>
        (x.results || []).map((t) =>
          el(
            'limnote',
            strong(x.name + ' · ' + t.name),
            hint(t.id),
            perf4(t),
            t.trials && hint('Median of 3 at hot · overall speed'),
            hint(
              'First text ' +
                fmt(t.first, 0) +
                ' ms · ' +
                fmt(t.rate, 1) +
                ' Tok/s · Total ' +
                fmt(t.ms / 1000, 2) +
                ' s · ' +
                fmt(t.usage?.completion_tokens) +
                ' Outgoing token',
            ),
            hint(
              'Input · ' +
                fmt(t.usage?.prompt_tokens) +
                ' token · Cache · ' +
                (t.cached == null ? 'N/A' : fmt(t.cached)),
            ),
            t.trials &&
              h(
                'details',
                null,
                h('summary', null, 'Individual tests'),
                ...t.trials.map((v, i) =>
                  hint(
                    i +
                      1 +
                      ' · ' +
                      fmt(v.first, 0) +
                      ' ms to first text · ' +
                      fmt(v.rate, 1) +
                      ' tok/s · ' +
                      fmt(v.ms / 1000, 2) +
                      ' s',
                  ),
                ),
              ),
            thinkingResult(t),
            t.reason === 'length' && hint('At least one test has reached the limit of the test.'),
          ),
        ),
      )
      const showProgress=busy&&(!phase||r||d.testing)
      const stopWarning=!busy&&(!r||r.key===d.lastStop?.key)&&d.lastStop?.warning
      const alert =
        (stopWarning || error || d.message || showProgress || d.quietSeconds || d.rpcProgress) &&
        el(
          'stack',
          note(error, true),
          stopWarning&&note(stopWarning,true),
          d.quietSeconds&&note((d.quietPhase?d.quietPhase+' · ':'')+'No observed engine progress for '+d.quietSeconds+' s. Loading or prompt processing can take time. If needed, stop the turn in chat and check the last output before retrying.',true),
          note(d.message !== error ? d.message : '', !!error),
          rpcTransfer(d.rpcProgress,hub.fail),
          showProgress && !d.rpcProgress &&
            el(
              'stack',
              el('limbar'),
              el(
                'split',
                strong(progressText(d) || 'Operation in progress...'),
                d.testing && action('Stop', () => run('cancel')),
              ),
            ),
        )
      if (r)
        return el(
          'cm lim',
          style,
          el(
            'split',
            btn('‹ Overview', () => leave()),
            status4(r),
          ),
          el('limrow', mark(r.key), h('h2', null, r.name), hint(titles[r.key])),
          alert,
          r.fault&&r.fault!==error&&r.fault!==d.message&&note(r.fault,true),
          r.duplicate&&note('More links in Models · '+r.provider,true),
          r.issue&&tab!=='Service'&&note(r.issue,true),
          !busy && d.lastStop?.key === r?.key && d.lastStop && hint('Last shutdown · ' + fmt(d.lastStop.ms / 1000, 2) + ' s'),
          h(
            'div',
            { className: 'limtabs', role: 'group', 'aria-label': 'Management ' + r.name },
            ...(r.key==='llamacpp'?[...engineTabs.slice(0,4),'Cluster','Installation']:engineTabs).map((t) =>
              h(
                'button',
                {
                  key: t,
                  type: 'button',
                  'aria-pressed': tab === t,
                  disabled: !!busy,
                  onClick: () => {
                    if (tab !== t) leave(t)
                  },
                },
                t,
              ),
            ),
          ),
          tab==='Models'&&h(Communication,{key:r.key,r,hub,tab,guard}),
          (r.key !== 'colibri' || tab === 'Service' || tab === 'Installation') &&
            h(Details, { key: r.key + tab + (tab==='Installation'?JSON.stringify([r.config.exe,r.config.root,r.config.python,r.config.metalDir,r.config.port]):''), r, tab, hub, go: r.key === 'colibri' ? leave : go, guard }),
          r.key === 'colibri' && h(Panel, { key: tab, tab, go, guard, hubBusy: busy }),
        )
      const current=phase&&d.phaseKey?progressText(d):d.quietSeconds?'Waiting for engine progress · '+d.quietSeconds+' s':d.recovery?'Switch failed · Recovery available below':error?String(error):active?.live
        ? active.key==='exo'?'EXO   ·   '+(active.fault?'Error':exoStatus(active))
          : active.name+'   ·   '+(active.fault?'Error':active.id||(active.known&&!active.hasModels?'No chat models':'Waiting for a chat model'))
        : 'No engine running. Select Start on an engine card.'
      return el(
        'cm lim',
        style,
        el(
          'limmast',
          wave(),
          el(
            'split',
            el('eyebrow', d.chip + '   ·   ' + d.ram + ' GiB'),
            btn('↻  Refresh', () => run('view', 'colibri', { inspect: true })),
          ),
          h('h2', null, limTitle),
          h('small',{className:d.rpcProgress?'limcurrent limtransfer':'limcurrent',title:current},current),
          d.updates&&h(SoftwareUpdates,{state:d.updates,locked:busy||d.updates?.locked}),
          el(
            'limstartup',
            el(
              '',
              flag(
                'Auto-start on send',
                d.automatic,
                (v) => run('automatic', 'colibri', { value: v }),
                busy,
              ),
              hint(
                d.automatic
                  ? 'The first message starts the selected engine. Join EXO explicitly here or in chat.'
                  : 'Start an engine here or in chat.',
              ),
            ),
            el(
              '',
              flag(
                'Deferred loading',
                d.deferred,
                (v) => run('deferred', 'colibri', { value: v }),
                busy,
              ),
              hint(
                d.deferred
                  ? 'The model loads at the first message.'
                  : 'The model loads as soon as you select it or start the engine.',
              ),
            ),
          ),
        ),
        el('stack limcard44',
          h('label',{className:'split limProtection'},
          strong('Memory protection'),
          dropdown(d.protection||'balanced',
            [['balanced','Balanced'],['conservative','Conservative'],['monitor','Monitor only']],
            v=>run('protection','colibri',{value:v}))),
          h('details',null,h('summary',null,'How it works'),
            el('stack',
              hint('Applies to future loads across all nine engines. LIM never interrupts a response in progress.'),
              d.protection==='monitor'?hint('Monitor only shows warnings without blocking loads.'):
                el('stack',
                  hint('Before loading, LIM checks your Mac’s memory pressure. If it is critical, LIM checks again after 0.65 seconds. If it is still critical, LIM blocks the load.'),
                  hint(d.protection==='conservative'?'Conservative can stop a load after 2 seconds of critical pressure, or 4 seconds of high pressure with at least 512 MiB of extra swap (256 MiB for large models).':'Balanced can stop a load after 4 seconds of critical pressure.'),
                  hint('Once LM Studio or EXO starts loading, LIM only warns you. Stopping a shared service could interrupt other users.'))))),
        el('limsection451',strong('Engines'),el('limsmall',String(d.rows.length)),
          d.lastStop&&hint('Last shutdown · '+d.lastStop.name+' · '+fmt(d.lastStop.ms / 1000, 2)+' s')),
        alert,
        el('limcards',...d.rows.map(card)),
        !d.libraryExists&&d.rows.some(x=>x.setup?.state==='root')&&Workspace({hub}),
        d.recovery&&el('stack limcard44',strong('Previous service available'),
          hint('Restore the previous model without resending the message. Select it in chat to continue.'),
          btn('Restore '+d.recovery.name,()=>run('restoreEngine',d.recovery.key,{ticket:d.recovery.ticket}),false,'limon')),
        macHealth(d,run,busy),
        d.paths&&h(LibraryPanel,{hub}),
        d.libraryExists&&groupSettings('Storage & paths · '+d.library,Workspace({hub})),
        h(
          'details',
          null,
          h('summary', null, 'Compare performance'),
          el(
            'stack',
            hint('A first request and six hot tests. The test restarts the services and replaces the cache.'),
            flag('Complete · reading, cache, long response, HTML and resources at rest', full, setFull, busy),
            hint(
              'Footprint and RSS are different measures of the same group of processes. Don\'t add them. Pressure and swaps are about the Mac.',
            ),
            ...d.rows
              .filter((x) => x.key!=='exo'&&!x.issue && !x.external && x.models.length)
              .map((x) =>
                field4(
                  x.name,
                  dropdown(compare[x.key], [['', 'Exclude'], ...x.models.map((m) => [m.id, m.label])], (id) =>
                    select({ ...compare, [x.key]: id }),
                  ),
                ),
              ),
            d.rows.some((x) => x.external) && hint('Manage external sessions before comparison.'),
            btn(
              'Start comparison',
              () => run('compare', 'colibri', { picks, full }),
              d.active==='exo'||!picks.length || d.rows.some((x) => x.external),
              'primary',
            ),
            ...reports,
          ),
        ),
      )
    }
    function ExternalSession({ r, call, busy }) {
      const [pending, set] = useState(null)
      const s = r.session
      const startAllowed = !r.issue && (!r.needsModel || r.models.length > 0)
      const pendingNow = pending && pending.token === s?.token ? pending : null
      async function perform(action, confirmed = false) {
        if (!confirmed && s.confirm) {
          set({ action, token: s.token })
          return
        }
        set(null)
        await call(action, {
          token: s.token,
          confirm: confirmed,
          id: action === 'externalStart' ? r.selected || '' : '',
        })
      }
      return el(
        'stack limnote' + (s?.confirm ? ' bad' : ''),
        el('split', strong('External session'), s?.pid && hint('PID ' + s.pid)),
        hint(
          s?.reason ||
            (s?.state === 'idle'
              ? 'No resident model detected.'
              : s?.state === 'loaded'
                ? 'Model in memory. There may be requests in progress.'
                : 'Undeterminable activity.'),
        ),
        s?.models?.length > 0 && strong(s.models.join(', ')),
        s?.app && hint('The closure also concerns the desktop app. Save the work before proceeding.'),
        s?.token &&
          hint(
            'Close and start ends the external session and starts the engine under LIM. Any other managed engine will stop.',
          ),
        pendingNow
          ? el(
              'stack',
              strong('Confirm the closure of ' + r.name + '?'),
              hint('Requests in progress may be interrupted. The model files remain on the disk.'),
              el(
                'row',
                action('Cancel', () => set(null), busy),
                action(
                  pendingNow.action === 'externalStart' ? 'Confirm and start' : 'Confirmation of closure',
                  () => perform(pendingNow.action, true),
                  busy,
                  'primary',
                ),
              ),
            )
          : el(
              'row',
              action('Check again', () => call('externalCheck'), busy),
              s?.token && action('Just close', () => perform('externalStop'), busy),
              s?.token &&
                startAllowed &&
                action('Close and start', () => perform('externalStart'), busy, 'primary'),
            ),
      )
    }
    function CardCheck({ r, id, call, busy, go }) {
      const [report, show] = useState(null)
      const [pending, wait] = useState(false)
      const result = r.live && report?.id === id ? report : null
      async function run() {
        wait(true)
        show(null)
        try {
          const data = await call('cardCheck', { id })
          if (data?.cardReport) show(data.cardReport)
        } finally { wait(false) }
      }
      return el('stack',
        el('split', strong('LM Studio Compatibility'),
          r.live ? action(pending ? 'Checking…' : 'Compatibility check', run, busy || pending || !id)
                 : action('Service', () => go('Service'))),
        !result && hint(r.live ? 'Check whether this model offers Thinking Off. This only reads the local catalog.' : 'Start LM Studio to check reasoning options.'),
        result && hint(result.state === 'ready' ? 'Thinking Off is available.' :
          result.state === 'restricted' ? 'This model does not list Off. You can still chat.' :
          'No reasoning options reported. You can still chat.'),
        result?.options.length > 0 && hint('Reported options · ' + result.options.join(', ')),
        result && result.state !== 'ready' && hint('If you need Thinking Off, check the exact model and runtime in LM Studio. Refresh the catalog and check again after any changes.'))
    }
    function StudioAuth({ row, hub }) {
      const btn = action
      const [visible, reveal] = useState(''),
        [pending, wait] = useState(false),
        [message, notify] = useState(''),
        [manual, edit] = useState(false)
      const input = useRef(null)
      const a = row.authentication || {}
      useEffect(() => {
        if (!visible) return
        const hide = () => reveal('')
        const timer = setTimeout(hide, 15000)
        window.addEventListener('blur', hide)
        document.addEventListener('visibilitychange', hide)
        return () => {
          clearTimeout(timer)
          window.removeEventListener('blur', hide)
          document.removeEventListener('visibilitychange', hide)
        }
      }, [visible])
      async function act(action, copy = false) {
        if (pending || hub.busy) return
        if (
          action === 'keyRotate' &&
          !window.confirm('Generate a new key and revoke the previous Local Inference Manager?')
        )
          return
        const value = input.current?.value.trim()
        if (action === 'keyManual' && !value) return notify('Enter the Studio key.')
        if (input.current) input.current.value = ''
        reveal('')
        wait(true)
        notify('')
        try {
          const data = await request({
            op: 'lim',
            key: 'unsloth',
            action,
            confirm: action === 'keyRotate',
            ...(action === 'keyManual' ? { value } : {}),
          })
          if (action === 'keyShow') {
            if (copy) {
              try {
                await navigator.clipboard.writeText(data.key)
                notify('Key copied to the clipboard.')
              } catch {
                notify('Copy not available. Use Show and select the key.')
              }
            } else if (!document.hidden) reveal(data.key)
          } else {
            edit(false)
            notify(
              action === 'keyRotate'
                ? 'Replaced key.'
                : action === 'keyCheck'
                  ? 'Login verified.'
                  : 'Preference saved. Start Studio to verify.',
            )
            await hub.run()
          }
        } catch (e) {
          notify(e.message)
        } finally {
          wait(false)
        }
      }
      const lock = pending || hub.busy
      return el(
        'stack',
        el(
          'split',
          strong('Authentication'),
          pill(
            a.error
              ? 'Check the permissions'
              : a.verified
                ? 'Verified'
                : a.stored
                  ? 'Saved'
                  : 'First start',
            a.verified,
          ),
        ),
        hint(
          (a.manual ? 'Manual · Studio account' : 'Automatic · separate profile') +
            ' · Key in a private local file, in clear.',
        ),
        el('mono', 'Studio · http://127.0.0.1:' + row.port + '/v1'),
        hint('Harness · http://127.0.0.1:' + row.gateway + '/v1 · Use Synchronize models.'),
        a.stored
          ? h('input', {
              type: 'text',
              readOnly: true,
              spellCheck: false,
              autoComplete: 'off',
              value: visible || 'sk-unsloth-••••••••••••',
              onFocus: (e) => e.target.select(),
              'aria-label': 'Unsloth API key',
              style: { width: '100%', fontFamily: 'monospace' },
            })
          : hint('The first activation generates and verifies the key.'),
        el(
          'row',
          a.stored &&
            btn(visible ? 'Hide' : 'Show', () => (visible ? reveal('') : act('keyShow')), lock),
          a.stored && btn('Copy', () => act('keyShow', true), lock),
          btn('Check', () => act('keyCheck'), lock || !row.live),
          !a.manual && btn('Regenerate', () => act('keyRotate'), lock || !row.live || !a.stored),
        ),
        visible && hint('Visible for 15 seconds.'),
        a.pending && hint('Previous revocation to be completed. Press Verify.'),
        !row.live &&
          el(
            'row',
            btn(manual ? 'Cancel' : 'Use existing key', () => edit(!manual), lock),
            a.manual && btn('Back to automatic', () => act('keyAuto'), lock),
          ),
        manual &&
          !row.live &&
          el(
            'stack',
            hint('Use the Studio profile that\'s already set up on your Mac. The key is verified at startup.'),
            h('input', {
              type: 'password',
              ref: input,
              autoComplete: 'new-password',
              placeholder: 'sk-unsloth-…',
              'aria-label': 'Existing key',
            }),
            btn('Save key', () => act('keyManual'), lock),
          ),
        message && h('small', { role: 'status' }, message),
      )
    }
    function Cluster({r,call,busy,go}){
      const [role,setRole]=useState(r.role||''),[ns,setName]=useState(r.namespace),[online,setOnline]=useState(r.online)
      const [startup,setStartup]=useState(r.startup||'ask'),[preferred,setPreferred]=useState(r.preferred||'')
      const policies={ask:'Ask every time',resume:'Resume last model',preferred:'Preferred model'}
      const dirty=role!==r.role||ns!==r.namespace||online!==r.online||startup!==(r.startup||'ask')||preferred!==(r.preferred||'')
      const missing=ns===r.namespace&&role!=='worker'&&startup==='preferred'&&!r.models.some(m=>m.id===preferred)
      const s=r.cluster,locked=busy||r.external
      const names={main:'Coordinator + compute',worker:'Compute only',control:'Coordinator only'}
      const main=r.role!=='worker'
      const available=!!(s?.stable&&s.primary)
      const model=r.models.find(m=>m.id===r.id)
      const count=r.models.length
      const url='http://127.0.0.1:'+r.port+'/'
      const advice=!role?'Choose a role. To use this Mac alone select Coordinator + compute.':
        role==='worker'?'This Mac offers memory and computing. Manage models from your primary Mac.':
        role==='control'?'Send requests from here. At least one other Mac is required to run the model.':
        'Use chat on this Mac. On the others choose Compute only.'
      return el('stack limexo'+(r.live&&main?' limdual':''),
        el('stack limcard44',
          el('split',strong(r.live?r.namespace:'Join the cluster'),hint('Port '+r.port)),
          r.issue?action('Open Installation',()=>go('Installation'),busy):
            action(r.live?'Leave cluster':'Join cluster',()=>call(r.live?'stop':'join'),
              locked||(!r.live&&(dirty||!role)),r.live?'clusterbtn limoff':'clusterbtn limon'),
          r.live?el('stack',
            el('limmetrics',el('stack',hint('Role'),strong(names[r.role])),
              el('stack',hint('Local library'),strong(r.online?'Downloads enabled':'Local files only'))),
            s?el('split',strong('Connected computers · '+s.count),hint('Including this Mac')):note('Node status not available.',true),
            s?.other>0&&note('Incompatible devices detected · '+s.other+'. Match the EXO version and dependencies on each Mac.',true),
            s?.compatibility&&h('details',{className:'limadvanced'},h('summary',null,'Compatibility · protocol '+s.compatibility.wire),
              el('stack',hint(s.compatibility.build),hint(s.compatibility.commit?'Source revision · '+s.compatibility.commit.slice(0,12):'Official revision not available'),
                hint(s.other==null?'Device compatibility could not be verified.':'Incompatible devices detected · '+s.other),
                action('Export build JSON',()=>call('exoManifest'),busy),hint('Compare this file under Installation on your other Mac.'))),
            main&&hint('Startup model · '+policies[r.startup||'ask']+(r.startup==='preferred'?' · '+r.preferred:'')),
            !main&&hint(advice),
            main&&!available&&hint('Waiting for a stable coordinator. Check that there is only one coordinator.')):
          el('stack',
            field4('Role of this Mac',dropdown(role,[['','Choose a role'],...Object.entries(names)],setRole)),
            hint(advice),
            input4('Cluster name',ns,setName,'LIM-Home',{maxLength:48}),
            hint('Use the same cluster name, EXO version and API port on all Macs ('+r.port+').'),
            role!=='worker'&&el('stack',
              ns!==r.namespace?hint('New clusters start with Ask every time.'):el('stack',
                field4('Startup model',dropdown(startup,Object.entries(policies),setStartup)),
                startup==='preferred'&&field4('Preferred model',dropdown(preferred,[['','Choose a model'],...r.models.map(m=>[m.id,m.label||m.id])],setPreferred)),
                hint(startup==='ask'?'Join first, then choose a model in chat.':startup==='resume'?
                  'Resume the saved model when possible, or use the last selection.':
                  !r.models.length?'Join with Ask every time to discover models, then stop EXO to set a preference.':
                  missing?'Choose an available model.':'If unavailable or in conflict, LIM waits for your choice.'))),
            flag('Allow downloads from dashboard and cluster',online,setOnline,locked),
            hint(online?'The cluster can download models to this Mac\'s library.':'This Mac will only use local files.'),
            hint('Use only trusted networks. Nodes share inference data. The name is not a password.'),
            dirty&&action('Save node',()=>call('cluster',{role,namespace:ns,online,startup,preferred}),locked||missing||!role||!/^[a-zA-Z0-9_-]{1,48}$/.test(ns),'primary'),
            !/^[a-zA-Z0-9_-]{1,48}$/.test(ns)&&note('Use 1 to 48 letters without accents, numbers, hyphens or underscores.',true)),
          !r.issue&&hint(r.live?'Leave the cluster to change startup, role, cluster name or downloads.':dirty?'Save changes before joining the cluster.':role?'Join here, from Overview or from the chat engine menu.':'First, choose the role of your Mac.')),
        r.live&&main&&el('stack limcard44',
          el('split',strong('Cluster models'),hint(count===1?'1 available':count+' available')),
          s?.failed?note('Failed start. Check memory and weights in the dashboard.',true):
            s?.saved?note([s.saved.label,s.saved.model,s.saved.reason].filter(Boolean).join(' · ')):s?.loading?note('Loading…'):r.id&&!r.lazy&&available?note('In memory · '+(model?.label||r.id)):
            hint(count?'Select a model in LIM or press Start in the dashboard.':r.online?'Open Download Models and choose the target Mac.':'No model available. To download on this Mac exit and enable downloads.'),
          s?.downloading&&hint('Download in progress · '+s.downloading),
          el('row limlinks',officialLink(url,'Open local dashboard'),r.online&&officialLink(url+'#/downloads','Download models')),
          hint('Start loads a model. Stop frees up the memory and preserves the files. Use Harness for the chat.'),
          el('row',action('Model profiles',()=>go('Models'),busy||!count),action('Update catalog',()=>call('scan'),busy||!available))),
        h('details',{className:'limpaths'},h('summary',null,'Library of this Mac'),
          hint(r.config.root||'Select the folder in Installation'),
          hint('LIM synchronizes the models recognized by EXO. If you copy files by hand, check the catalog after you restart the node.'),
          action('Paths and versions',()=>go('Installation'),busy)))
    }
    function RpcPanel({r,call,busy,go}){
      const s=r.rpc,base=s.settings,[draft,set]=useState(null),[host,address]=useState('')
      const c=draft||base,worker=c.role==='worker',locked=r.live||busy,dirty=!!draft
      const edit=x=>set({...c,...x})
      const button=(name,fn,off,cls)=>action(name,fn,busy||!!off,cls)
      const stop=()=>{if(!s.owner||window.confirm('Disconnect '+s.owner+'? This interrupts its model.'))call('stop',{confirmOwner:s.confirmation})}
      const ready=c.enabled&&!dirty
      const renderPeer=p=>{
        const linked=s.linkedIds?.includes(p.id)||s.traffic?.rows?.some(row=>row.id===p.id)
        return h('div',{key:p.id+!!p.client,className:'stack limcard44'},
          el('split',strong(p.name),badge451(linked?'In use':p.client?'Trusted':p.state||'Unchecked',linked||p.state==='Ready'?'#0caa80':p.state==='Busy'?'#cc7917':'#788ba1')),
          hint([p.host,p.version&&'RPC '+p.version,p.ram&&gib4(p.ram/1073741824)+' system RAM'].filter(Boolean).join(' · ')),
          ...(p.devices||[]).map(d=>{
            const ids=c.picks?.[p.id]||p.devices.map(a=>a.id)
            const text=d.id+' · '+d.name+' · '+(d.free==null?'Available RAM unknown · ':gib4(d.free/1024)+' available of ')+gib4(d.total/1024)
            return c.mode!=='auto'&&c.selected.includes(p.id)?flag(text,ids.includes(d.id),on=>edit({picks:{...c.picks,[p.id]:on?[...ids,d.id]:ids.filter(a=>a!==d.id)}}),locked):hint(text)
          }),
          el('split',!worker&&c.mode!=='auto'&&flag('Use worker'+(c.selected.includes(p.id)?' · '+(c.selected.indexOf(p.id)+1):''),c.selected.includes(p.id),on=>edit({selected:on?[...c.selected,p.id]:c.selected.filter(v=>v!==p.id)}),locked),
          button('Forget',()=>{if(window.confirm('Remove trust for '+p.name+' in both roles?'))call('rpcForget',{peer:p.id})},!!s.linked||!!s.owner)))
      }
      return el('stack',
        el('stack limcard44',el('split',strong('Distributed inference'),badge451(s.build?'RPC '+s.build:'Rebuild required',s.build?'#0caa80':'#cc7917')),
          !s.build&&button('Open Installation',()=>go('Installation')),
          flag('Enable RPC',c.enabled,v=>edit({enabled:v}),locked||!s.build&& !c.enabled),
          hint('Off keeps inference on this Mac. Enable only on a trusted private network. RPC is experimental.'),
          c.enabled&&field4('This Mac',dropdown(c.role,[['both','Coordinator + compute'],['remote','Coordinator only'],['worker','Worker only']],role=>edit({role}))),
          c.enabled&&hint(worker?'Offer hardware to one paired Mac. No local GGUF required.':c.role==='remote'?'Use remote devices. The Mac still handles chat, model files and some CPU work.':'Split layers across remote devices and this Mac’s GPU.'),
          c.enabled&&(worker?input4('Device IDs · optional',c.device,v=>edit({device:v}),'Auto · MTL0 or MTL0,CPU'):
            field4('Distribution',dropdown(c.mode,[['auto','Automatic · all ready workers'],['selected','Selected workers'],['advanced','Advanced · layer weights']],mode=>edit({mode})))),
          c.enabled&&!worker&&c.mode==='advanced'&&el('stack',input4('Relative weights',c.split,v=>edit({split:v}),'2,1'),hint('One weight per remote device in selection order, then local Metal if enabled.')),
          c.enabled&&worker&&flag('Cache large weights on this Mac',!!c.cache,v=>edit({cache:v}),locked),
          c.enabled&&worker&&hint('Tensors stay on disk until cleared. Use only on trusted hardware.'),
          c.enabled&&worker&&s.cache?.count>0&&button('Clear weight cache · '+gib4(s.cache.bytes/1073741824),()=>{
            if(window.confirm('Remove cached weights from this Mac? Original models stay in place.'))call('clearWorkerCache',{confirm:true})
          },locked||dirty),
          dirty&&el('row',button('Save settings',async()=>{if(await call('rpcSave',{settings:c}))set(null)},locked,'limon'),button('Discard',()=>set(null))),
          locked&&hint('Stop llama.cpp to apply changes.')),
        note(s.error,true),
        worker492(s.traffic),
        c.enabled&&!worker&&c.mode==='auto'&&hint('Automatic checks available RAM, device type and the median of three link samples before loading. Use Worker 1.0.2 or LIM 4.9.3.'),
        ready&&el('stack',
        worker?el('stack limcard44',
          el('split',strong(s.owner?'In use by '+s.owner:s.sharing?'Sharing resources':'Worker stopped'),s.sharing?button('Stop sharing',stop,false,'limoff'):button('Start sharing',()=>call('start'),r.external,'limon')),
          s.sharing&&hint(s.ips.join(' · ')+' · TCP 50491'),
          ...(s.devices||[]).map(d=>hint(d.id+' · '+d.name)),
          s.sharing&&!s.owner&&!s.pending&&button(s.pairing?'Close pairing':'Allow pairing · 2 min',()=>call(s.pairing?'rpcCancel':'rpcOpen'))):
          el('stack limcard44',el('split',strong('Trusted workers'),button('Discover',()=>call('rpcDiscover'),r.live)),
            hint('Start sharing and allow pairing on the worker. Compare both codes before approving.'),
            ...(s.found||[]).map(f=>el('split',hint(f.name+' · '+f.host),button('Pair',()=>call('rpcPair',{host:f.host}),r.live||s.pending))),
            input4('Private IPv4 address',host,address,'192.168.1.25'),
            el('row',button('Pair by IP',()=>call('rpcPair',{host:host.trim()}),!host||r.live||s.pending),button('Refresh status',()=>call('rpcRefresh'),r.live),button('Open Service',()=>go('Service')))),
        (s.pending||s.confirm)&&el('stack limcard44',strong((s.pending||s.confirm).name),h('h2',null,(s.pending||s.confirm).code),hint('Only approve if both screens show this exact code.'),
          el('row',s.pending?.incoming?button('Approve',()=>call('rpcApprove',{code:s.pending.code,allow:true}),false,'limon'):s.confirm?button('Confirm match',()=>call('rpcConfirm',{code:s.confirm.code}),false,'limon'):hint('Waiting for worker approval…'),button('Cancel',()=>call('rpcCancel')))),
        ...s.peers.filter(p=>!!p.client===worker).map(renderPeer),
        !worker&&hint('Only ready, paired devices can receive data. No worker available? Disable RPC to use this Mac alone.')))
    }
    function SplashDrafts({r,hub}){
      const families=new Map()
      for(const m of r.models){
        if(!m.splash)continue
        const {repo,family,ready}=m.splash
        const group=families.get(repo)||{family,total:0,count:0}
        group.total++
        if(ready)group.count++
        families.set(repo,group)
      }
      return el('stack limcard44',
        el('split',strong('DFlash2'),hint('One draft per family')),
        !families.size&&hint('No supported targets found. Add a compatible GGUF or MLX model to LLMs and update the catalog in Service.'),
        ...[...families].map(([repo,g])=>h('div',{className:'stack',key:repo},
          el('split',strong(g.family),badge451(g.count===g.total?'Ready':'Draft required',g.count===g.total?'#10aa86':'#d79727')),
          hint(g.count+' of '+g.total+' models paired · '+repo),
          g.count<g.total&&action('Download DFlash2',()=>{
            if(window.confirm('Download '+repo+' from Hugging Face into the Splash cache? Drafts can exceed 1 GB. Your main models stay in place.'))
              hub.run('splashDraft','splash',{repo,confirm:true})
          },hub.busy||!!hub.data.active,'primary'))),
        !!hub.data.active&&[...families.values()].some(g=>g.count<g.total)&&hint('Stop the active engine to prepare drafts.'))
    }
    function Details({ r, tab, hub, go, guard }) {
      const { data: d, run, busy, fail } = hub,
        k = r.key,
        c = r.config
      const folders = ['colibri', 'llamacpp', 'omlx','exo','splash'].includes(k)
      const activePath = folders && r.installs.find((x) => (x.exe || '') === c.exe && colPathMatch(x))
      function colPathMatch(x) {
        return k === 'colibri'
          ? (x.python || '') === c.python &&
              (x.metalDir || '') === (c.metalDir || '') &&
              (!x.root || x.root === c.root)
          : (x.root || '') === c.root && Number(x.port) === Number(c.port)
      }
      const [config, install] = useState({ ...c, label: activePath?.label || '' }),
        [adding, addVersion] = useState(false),
        [build, setBuild] = useState(false),
        [basicBuild, setBasic] = useState(false),
        [selectiveBuild, setSelectiveBuild] = useState(false),
        [selected, select] = useState(''),
        [edit, set] = useState(null),
        [toolDraft, draftTools] = useState(null),
        [preview, peek] = useState(null)
      useEffect(()=>{
        guard.current.chatEdit=!!(edit||toolDraft)
        return ()=>{guard.current.chatEdit=false}
      },[edit,toolDraft])
      const id =
        [selected, r.id, r.selected].find((v) => v && r.models.some((x) => x.id === v)) ||
        r.models[0]?.id ||
        ''
      const m = r.models.find((x) => x.id === id)
      const tools = toolDraft?.value || c.tools
      const allow = (value) => draftTools({ value, expected: toolDraft?.expected || c.tools })
      const defaultCtx = Math.min(8192, m?.cap || 8192)
      const profile = edit || { ctx: defaultCtx, continuation: true, ...c.profiles?.[id] }
      const call = (action, body = {}) => run(action, k, body)
      const btn = (name, fn, off, cls) => action(name, fn, !!(busy || off), cls)
      const col = k === 'colibri'
      const dirtyPaths =
        col &&
        tab === 'Installation' &&
        (adding ||
          ['exe', 'python', 'metalDir', 'root'].some((key) => (config[key] || '') !== (c[key] || '')) ||
          config.label !== (activePath?.label || ''))
      useEffect(() => {
        if (!guard || !col) return
        guard.current.paths = dirtyPaths
        return () => {
          guard.current.paths = false
        }
      }, [dirtyPaths, col, guard])
      const chooseModel = () =>
        field4(
          'Model',
          dropdown(
            id,
            r.models.map((x) => [x.id, x.splash&&!x.splash.ready?x.label+' · Draft required':x.label]),
            (v) => {
              select(v)
              set(null)
              peek(null)
            },
          ),
        )
      const save = async () => {
        if (await call('profile', { id, profile })) set(null)
      }
      const docs = (mid) =>
        el(
          'stack',
          el(
            'row',
            btn('Export JSON', () => call('export', { id: mid })),
            h(
              'label',
              { className: 'pill', style: { cursor: 'pointer' } },
              'Import JSON',
              h('input', {
                hidden: true,
                type: 'file',
                accept: '.json',
                disabled: busy,
                onChange: async (e) => {
                  const f = e.target.files[0]
                  e.target.value = ''
                  if (!f) return
                  try {
                    if (f.size > 65536) throw Error()
                    const v = JSON.parse(await f.text())
                    if (
                      v.format !== 'lim/4' ||
                      v.key !== k ||
                      v.kind !== (mid ? 'model' : 'engine') ||
                      (mid && v.id !== mid)
                    )
                      throw Error()
                    peek(v)
                  } catch {
                    fail('File not compatible with this selection.')
                  }
                },
              }),
            ),
          ),
          preview &&
            el(
              'stack',
              strong('Check before importing'),
              h('pre', null, JSON.stringify(preview, null, 2)),
              el(
                'row',
                btn('Cancel', () => peek(null)),
                btn(
                  'Import',
                  async () => {
                    if (await call('import', { id: mid, doc: preview })) {
                      peek(null)
                      set(null)
                      install({ ...config, root: preview.root, port: preview.port })
                      go('Service')
                    }
                  },
                  false,
                  'primary',
                ),
              ),
            ),
        )
      const pick = (field, kind) => async () => {
        try {
          const { path } = await request({ op: 'lim', action: 'pick', kind })
          if (path) install({ ...config, [field]: path })
        } catch (e) {
          fail(e.message)
        }
      }
      const access = el(
        'stack',
        !col && strong('Harness connection'),
        h(Connections,{r,hub}),
        hint('Provider · ' + r.provider),
        hint('OpenAI Chat Completions · http://127.0.0.1:' + r.gateway + '/v1'),
        btn(r.registered ? 'Synchronize models' : 'Connect to Harness', () => call('sync'), !r.models.length),
        hint('Adds only the missing entries. If required, use Models → Fetch with the engine active.'),
      )
      if (tab === 'Installation')
        return el(
          'stack',
          !adding&&folders&&activePath&&!activePath.missing&&el('split',strong('Selected version'),hint(activePath.title||activePath.label)),
          !adding&&col&&!activePath?.missing&&familyInfo(activePath?.families),
          !adding&&h(SourcePanel,{r,hub,go}),
          !adding&&k==='splash'&&!r.issue&&h(SplashDrafts,{r,hub}),
          !adding&&r.setup?.state==='config'&&folders&&note(r.issue,true),
          k==='llamacpp'&&note(r.rpc?.build?'Metal + RPC '+r.rpc.build+' · Configure in Cluster.':'Build once for Metal and RPC. Sharing stays off by default.'),
          !adding&&!r.issue&&r.setup?.state!=='build'&&el('row',btn('Check installation',()=>call('verify')),btn('Open Service',()=>go('Service'))),
          !adding && r.diagnostic && note(r.diagnostic),
          h('details',{className:'limfold',open:adding||r.setup?.state==='config'||undefined},
          h('summary',null,folders?'Saved versions and manual paths':'Manual paths and port'),
          el('stack',
          folders &&
            strong(
              r.issue?'Manual configuration':'Chosen version · '+(activePath?.title||activePath?.label||'Local'),
            ),
          folders &&
            el(
              'stack',
              el(
                'row',
                btn(adding ? 'Cancel addition' : '+ Add version', () => {
                  install(
                    adding
                      ? { ...c, label: activePath?.label || '' }
                      : { ...c, exe: r.sourceHint || '', python: '', metalDir: '', label: '' },
                  )
                  setBuild(!adding && !!r.sourceHint)
                  setBasic(false)
                  setSelectiveBuild(false)
                  addVersion(!adding)
                }),
              ),
              adding
                ? el(
                    'stack',
                    field4(
                      'Source',
                      dropdown(
                        build ? 'source' : 'ready',
                        [
                          ['ready', 'Prebuilt version'],
                          ['source', 'Sources to prepare'],
                        ],
                        (v) => setBuild(v === 'source'),
                      ),
                    ),
                    strong(build ? 'Prepare a separate copy' : 'Connect a ready-made version'),
                    hint(
                      'Choose a trusted local copy. You can reuse the current models. The check runs the local code without loading the weights.',
                    ),
                    build
                      ? el(
                          'limnote',
                          strong(
                            col
                              ? 'Colibrì · Make and Metal'
                              : k === 'llamacpp'
                                ? 'llama.cpp · Release and Metal'
                                : k==='exo'?'EXO · MLX and dashboard':'oMLX · Python and MLX',
                          ),
                          hint(
                            col
                              ? 'Choose which families to include in the new version.'
                              : k === 'llamacpp'
                                ? 'Only llama-server. If CMake is missing, download it in an isolated environment.'
                                : k==='exo'?'Requires Git, Xcode CLI, uv, Node.js, npm and Rust. Choose the repository folder.': 'Create an isolated environment, download dependencies, and prepare kernels with Xcode.',
                          ),
                          col && familyOptions(selectiveBuild,setSelectiveBuild,basicBuild,setBasic,busy),
                          k === 'omlx' &&
                            flag(
                              'Without custom kernels',
                              basicBuild,
                              setBasic,
                              busy,
                            ),
                          h(
                            'details',
                            null,
                            h('summary', null, 'Requirements and commands'),
                            hint(
                              col
                                ? 'Python 3.10+, Xcode tools, recommended libomp. make -B ' +
                                    (basicBuild ? '' : 'METAL=1 ') +
                                    (selectiveBuild?'<detected families>':'<all families>')
                                : k === 'llamacpp'
                                  ? 'Requires Xcode Command Line Tools and CMake or Python. Builds llama-server and ggml-rpc-server together with Metal and Accelerate. RPC stays off until enabled in Cluster.'
                                  : k==='splash'?'Python 3.12–3.14 and Xcode with Metal. Builds kernels and a private Python environment.':k==='exo'?'npm ci, npm run build and uv sync --frozen --extra mlx --no-dev': 'Python 3.11–3.13, Git and Xcode with Metal for kernels. python -m venv and make ' +
                                    (basicBuild ? 'install-no-kernels' : 'install'),
                            ),
                            hint(
                              'Managed builds go into the engine’s Builds folder. Choose a different destination below if needed. Removing a link keeps all files.',
                            ),
                            input4(
                              'Destination',
                              config.output,
                              (v) => install({ ...config, output: v }),
                              'Automatic · engine Builds folder',
                            ),
                            btn('Choose destination', pick('output', 'folder')),
                            k !== 'colibri' &&
                              input4(
                                'Python for preparation',
                                config.python,
                                (v) => install({ ...config, python: v }),
                                'Automatic',
                              ),
                            k !== 'colibri' && btn('Choose Python', pick('python', 'file')),
                          ),
                        )
                      : hint(
                          col
                            ? 'Project with c/coli and Python.'
                            : k === 'llamacpp'
                              ? 'Select a compiled llama-server binary or its build/bin directory.'
                              : k==='splash'?'Choose the splash launcher beside build/ and .venv/.':k==='exo'?'Select .venv/bin/exo with dashboard/build available.': 'You need the omlx CLI, also in .venv/bin.',
                        ),
                    input4(
                      'Version name',
                      config.label,
                      (v) => install({ ...config, label: v }),
                      'Ex. December test',
                      { maxLength: 45 },
                    ),
                  )
                : hint(
                    'Choose a saved version. The tools and profiles per model remain valid on the same engine.',
                  ),
              !adding &&
                r.installs.length > 0 &&
                el(
                  'stack',
                  ...r.installs.map((v) =>
                    el(
                      'limnote',
                      el(
                        'split',
                        strong(v.title||v.label),
                        v === activePath
                          ? hint(v.missing?'Absent path':'Selected')
                          : btn(
                              'Use this version',
                              async () => {
                                const next = { ...c, ...v, root: v.root || c.root }
                                if (await call('install', { config: next })) install(next)
                              },
                              r.live || r.external || v.missing,
                            ),
                      ),
                      col&&v!==activePath&&familyInfo(v.families),
                      v.detail && groupSettings('Technical details',hint(v.detail)),
                      v.source &&
                        btn('New build', () => {
                          install({
                            ...c,
                            root: v.root,
                            exe: v.source,
                            metalDir: '',
                            label: '',
                            python: v.python || '',
                          })
                          setBuild(true)
                          setBasic(false)
                          setSelectiveBuild(false)
                          addVersion(true)
                        }),
                      h(
                        'details',
                        null,
                        h('summary', null, 'Paths'),
                        v.source && hint('Sources · ' + v.source),
                        hint('Engine · ' + (v.exe || 'Automatic')),
                        hint('Models · ' + (v.root || c.root)),
                      ),
                    ),
                  ),
                ),
            ),
          !adding && hint('Detected path · ' + (r.exe || 'No executable')),
          folders && r.sourceHint && !adding && hint('Sources found · ' + r.sourceHint),
          !adding && r.python && hint('Python · ' + r.python),
          !adding &&
            r.installs.length > 0 &&
            field4(
              'Saved installations',
              dropdown(
                config.label,
                [['', 'Custom path'], ...r.installs.map((x) => [x.label, x.title||x.label])],
                (label) => {
                  const link = r.installs.find((x) => x.label === label)
                  install({
                    ...config,
                    ...link,
                    root: col ? link?.root || c.root : (link?.root ?? config.root),
                    label,
                  })
                },
              ),
            ),
          folders &&
            !adding &&
            r.installs.some((x) => x.label === config.label) &&
            el(
              'row',
              btn('Remove link', async () => {
                const x = r.installs.find((x) => x.label === config.label)
                if (
                  x &&
                  window.confirm(
                    'Remove "' +
                      x.label +
                      '” from the list? The files and the configured path will remain unchanged.',
                  ) &&
                  (await call('forgetInstall', { label: x.label, exe: x.exe }))
                )
                  install({ ...config, label: '' })
              }),
            ),
          input4(
            adding && build
              ? 'Source folder'
              : col
                ? 'Colibrì engine · folder or executable'
                : folders
                  ? 'Folder or executable'
                  : 'Executable CLI',
            config.exe,
            (v) => install({ ...config, exe: v }),
            'Auto · absolute path',
          ),
          el(
            'row',
            folders &&
              btn(adding && build ? 'Choose sources' : 'Choose engine folder', pick('exe', 'folder')),
            !(adding && build) && btn('Choose executable', pick('exe', 'file')),
            col && btn('Choose Python', pick('python', 'file')),
          ),
          col &&
            h(
              'details',
              null,
              h('summary', null, 'Build Metal by Colibrì'),
              el(
                'stack',
                !adding && hint('In use · ' + (c.metalResolved || 'Automatic')),
                input4(
                  'Metal variant folder',
                  config.metalDir || '',
                  (v) => install({ ...config, metalDir: v }),
                  'Automatic · Builds/Metal',
                ),
                el(
                  'row',
                  btn('Choose Metal folder', pick('metalDir', 'folder')),
                  btn('Automatic', () => install({ ...config, metalDir: '' })),
                ),
                hint('Use a dedicated folder for each version. Change path does not move files.'),
              ),
            ),
          col && input4('Python', config.python, (v) => install({ ...config, python: v }), 'Auto'),
          k === 'unsloth' &&
            el(
              'stack',
              strong('Studio Library'),
              hint('Use the Hugging Face local cache or select a folder with complete models.'),
              input4(
                'Model folder',
                config.root,
                (v) => install({ ...config, root: v }),
                'Automatic · cache Hugging Face',
              ),
              el(
                'row',
                btn('Choose models folder', pick('root', 'folder')),
                btn('Use native library', () => install({ ...config, root: '' })),
              ),
            ),
          k==='strata'&&note('Use the CLI inside Strata.app → Contents/Resources/control/bin/strata. No shell configuration is required. Allow Harness to access the folder containing your weights.'),
          !folders && k !== 'unsloth' && hint('Catalog managed by ' + r.name + '.'),
          k === 'ollama' &&
            c.root &&
            el(
              'stack',
              hint('Custom archive · ' + (config.root || 'Automatic')),
              btn('Use native archive', () => install({ ...config, root: '' })),
            ),
          folders &&
            input4(
              'Model folder',
              config.root,
              (v) => install({ ...config, root: v }),
              'Absolute path',
            ),
          folders &&
            el(
              'row',
              btn('Choose models folder', pick('root', 'folder')),
              btn(
                d.paths?'Use shared library':'Use LLMs',
                async () => {
                  const payload = { op: 'lim', action: 'modelsFolder', key: k, exe: config.exe }
                  try {
                    let result = await request(payload)
                    if (
                      result.missing &&
                      window.confirm(
                        'Create the empty folder ' + result.missing + '? No model will be moved.',
                      )
                    )
                      result = await request({ ...payload, create: result.missing })
                    if (result.path) install({ ...config, root: result.path })
                  } catch (e) {
                    fail(e.message)
                  }
                },
                adding && !config.exe,
              ),
            ),
          folders &&
            hint(
              d.paths?'Choose a custom folder for this version or return to the shared library.':'Use LLMs selects the project subfolder.',
            ),
          col &&
            hint(
              'Select the folder that contains the model subfolders. The files remain in place.',
            ),
          !col &&
            input4('Server port', config.port, (v) => install({ ...config, port: Number(v) }), '', {
              type: 'number',
              min: 1024,
              max: 65535,
            }),
          folders &&
            !adding &&
            input4(
              'Also save as an installation',
              config.label,
              (v) => install({ ...config, label: v }),
              'Optional name',
              { maxLength: 45 },
            ),
          r.live && hint('Turn off the engine before changing the paths.'),
          adding &&
            build &&
            btn(
              'Prepare from sources',
              async () => {
                if (
                  !window.confirm(
                    'Run the local sources of ' +
                      r.name +
                      ' from ' +
                      config.exe +
                      '? Preparation may download dependencies. Proceed only if you know the origin of the code.',
                  )
                )
                  return
                if (await call('buildVersion', { config, privateRust:k==='exo', basic: basicBuild, ...(col?{selective:selectiveBuild}:{}), confirm: true })) {
                  install({ ...c, label: activePath?.label || '' })
                  addVersion(false)
                }
              },
              r.live || r.external || !config.exe || !config.root || !config.label.trim(),
              'primary',
            ),
          adding &&
            !build &&
            btn(
              'Check and save',
              async () => {
                if (await call('saveVersion', { config })) {
                  install({ ...c, label: activePath?.label || '' })
                  addVersion(false)
                }
              },
              !config.exe || !config.root || !config.label.trim(),
              'primary',
            ),
          !adding &&
            el(
              'row',
              btn('Restores automatic paths', () =>
                install({ ...config, exe: '', python: '', metalDir: '', label: '' }),
              ),
              btn(
                'Save and verify',
                async () => {
                  const previous = r.installs.find((x) => x.label === config.label.trim())
                  if (
                    folders &&
                    previous &&
                    (previous.exe !== config.exe ||
                      (col
                        ? previous.python !== config.python ||
                          (previous.metalDir || '') !== (config.metalDir || '') ||
                          (previous.root && previous.root !== config.root)
                        : previous.root !== config.root || previous.port !== config.port)) &&
                    !window.confirm(
                      'Update the link "' +
                        previous.label +
                        '"? To keep both versions, enter another name.',
                    )
                  )
                    return
                  const v = await call('install', { config })
                  if (v && col) {
                    const row = v.rows.find((x) => x.key === k)
                    if (row && !row.issue) install({ ...row.config, label: config.label.trim() })
                  }
                  if (v && !folders && !v.rows.find((x) => x.key === k)?.issue) await call('scan')
                },
                r.live,
                'primary',
              ),
            ),
          col ? hint('Catalog · ' + r.models.length + ' models') : docs(''))),
        )
      if(tab==='Cluster'&&k==='llamacpp')return h(RpcPanel,{r,call,busy,go})
      if(tab==='Service'&&k==='llamacpp'&&r.rpc?.settings.enabled&&r.rpc.settings.role==='worker')return h(RpcPanel,{r,call,busy,go})
      if(tab==='Service'&&k==='exo')return el('stack',
        note(r.issue||r.notice,true),r.external&&note(r.session?.reason,true),
        h(Cluster,{r,call,busy,go}),r.role!=='worker'&&access)
      if (tab === 'Service')
        return el(
          'stack',
          r.external && h(ExternalSession, { r, call, busy }),
          note(r.issue || r.notice, true),
          k==='llamacpp'&&el('split',strong(rpcLabel(r)),btn('Cluster',()=>go('Cluster'))),
          k==='llamacpp'&&worker492(r.rpc?.traffic),
          r.key==='lmstudio'&&!r.live&&btn('Headless setup',()=>go('Installation')),
          k==='splash'&&!r.issue&&h(SplashDrafts,{r,hub}),
          k==='strata'&&el('stack limcard44',
            el('split',strong('Strata Desktop'),badge451(r.exe?'CLI detected':'CLI missing',r.exe?'#0caa80':'#d7982f')),
            hint('Prepare models in Desktop, then quit it with ⌘Q and update the catalog. LIM uses a private copy of each Metal profile.'),
            ...(r.strataIssues||[]).map(issue=>note(issue,true)),
            r.strataStatus&&el('limgrid limmetrics',
              stat4('API key',r.authenticated?'Temporary · verified':'Unverified'),
              stat4('Compute',r.strataStatus.metal?'Metal confirmed':'Metal requested'),
              stat4('MTP',r.strataStatus.mtp==='Off'?'Off requested':r.strataStatus.mtp))),
          k === 'unsloth' && h(StudioAuth, { row: r, hub }),
          el(
            'limgrid limmetrics',
            stat4('Starting', k === 'lmstudio' ? (r.live ? (r.gui ? 'Desktop' : 'llmster') : 'Automatic') : 'Background'),
            stat4('Local port', String(r.port)),
            stat4('Models', r.models.length || (r.known ? 'No chat models' : '—')),
          ),
          col &&
            el(
              'split',
              el('', strong('Model folder'), hint(c.root || 'To choose')),
              btn('Change folder', () => go('Installation')),
            ),
          hint(
            'At the next start · ' +
              (d.deferred ? 'Loading at first request' : 'Immediate loading') +
              ' · Change in the overview.',
          ),
          !col && r.live && hint(r.id || 'No chat model loaded'),
          !col&&folders&&!r.models.length&&c.root&&hint('Model folder · '+c.root),
          el(
            'row',
            r.live
              ? btn('Stop', () => call('stop'), r.processing, 'limoff')
              : !r.external && (r.issue||r.setup?.state==='build'
                ?btn('Open Installation',()=>go('Installation'))
                :!(r.needsModel&&!r.models.length)&&!(k==='splash'&&!serviceTarget(r))&&
                  btn(
                    'Start',
                    () => call('start', { id: serviceTarget(r) }),
                    false,
                    'limon',
                  )),
            r.live && btn('Restart', () => call('restart', { id: r.id })),
            btn(
              'Update catalog',
              () => call('scan'),
              !!r.issue || (!col && !r.live && ['lmstudio', 'ollama'].includes(k)),
            ),
            btn('Model profiles', () => go('Models')),
          ),
          !r.models.length &&
            hint(
              k === 'ollama'
                ? r.live
                  ? 'Download a local model with ollama pull and update.'
                  : 'Start the service to read the catalog.'
                : k === 'lmstudio'
                  ? r.live
                    ? 'Download a model in LM Studio and update.'
                    : 'Start the service to read the catalog.'
                  : k==='strata'?'Download a model in Strata Desktop. Wait for preparation to finish, quit Desktop, then select Update catalog.'
                  : k === 'unsloth'
                    ? 'Complete the download in Studio and update the catalog. You can choose a folder in Installation.'
                    : 'Check the folder and update the catalog.',
            ),
          col ? groupSettings('Harness connection', access) : access,
        )
      if (tab === 'Assistant')
        return el(
          'stack',
          el(
            'split',
            strong('Tools · ' + r.name),
            hint('Saved · ' + profiles4[profileName(c.tools)][0]),
          ),
          el(
            'limchoices',
            ...Object.entries(profiles4).map(([v, [label, group]]) =>
              h(
                'button',
                {
                  key: v,
                  type: 'button',
                  'aria-pressed': (toolDraft?.custom ? 'custom' : profileName(tools)) === v,
                  disabled: busy,
                  onClick: () => {
                    if (!group)
                      draftTools({ value: tools, custom: true, expected: toolDraft?.expected || c.tools })
                    else
                      allow(Object.fromEntries(Object.keys(quickLabels).map((x) => [x, group.includes(x)])))
                  },
                },
                label,
              ),
            ),
          ),
          hint(
            'Quick chat excludes all tools. Development includes file, search and terminal. You can adjust each item.',
          ),
          el(
            'limgrid',
            ...Object.entries(quickLabels).map(([v, label]) =>
              flag(label, tools[v], (x) => allow({ ...tools, [v]: x }), busy),
            ),
          ),
          note(
            'Active groups · ' +
              Object.values(tools).filter(Boolean).length +
              ' of 8. ' +
              (Object.values(tools).some(Boolean)
                ? 'Tool schemas use context tokens.'
                : 'No tool definitions sent.'),
          ),
          hint('Applies to models that inherit the engine settings. Harness permissions still apply.'),
          el(
            'row',
            btn('Cancel changes', () => draftTools(null), !toolDraft),
            btn(
              'Save tools',
              async () => {
                if (await call('tools', { tools, expected: toolDraft?.expected })) draftTools(null)
              },
              !toolDraft,
              'primary',
            ),
          ),
        )
      if (tab === 'Performance') {
        const l = r.last,
          t = d.active === k ? d.resources : null
        return el(
          'stack',
          l
            ? el(
                'stack',
                strong('Last request · ' + l.id),
                efficiency46(l,k),
                usageGrid(l.usage.prompt_tokens, l.usage.completion_tokens, l.cached, l.first, l.sent),

                l.samples>=3&&hint('Adaptive budget · '+l.samples+' comparable requests.'),
                phaseTimes(l),
                tokenParts(l),
                hint(
                  'Duration ' +
                    fmt(l.ms / 1000, 2) +
                    ' s · ' +
                    (l.rate == null ? 'N/A' : fmt(l.rate, 1) + ' tok/s') +
                    ' · N/A means the engine did not report this metric.',
                ),
                hint(
                  'Thinking setting · ' +
                    ([false, 'none', 'off'].includes(l.thinkingRequest)
                      ? 'Off requested'
                      : l.thinkingRequest === true
                        ? 'On requested'
                        : l.thinkingRequest === 'default'
                          ? 'Engine default'
                          : l.thinkingRequest),
                ),
                thinkingResult(l),
                l.unexpectedThinking &&
                  note(
                    'The model returned reasoning even though thinking was set to off. Check the profile and the output limit.',
                    true,
                  ),

                hint(
                  'Tools · ' +
                    l.received +
                    ' received · ' +
                    (l.received - l.sent) +
                    ' filtered · ' +
                    l.sent +
                    ' sent',
                ),
                l.savedChars > 0 &&
                  hint('Tool descriptions · ' + fmt(l.savedChars) + ' Saved characters'),
                l.prefixNote && hint(l.prefixNote),
                l.resumeStatus && hint('Automatic continuation stopped to avoid repeating text or joining unrelated responses.'),
                hint('Requests · ' + l.calls + ' · End · ' + l.reason),
              )
            : hint('Waiting for the first turn in chat.'),
          t &&
            el(
              'limgrid',
              stat4('CPU · %', fmt(t.cpu)),
              stat4('Footprint', gib4(t.footprint)),
              stat4('Resident · RSS', gib4(t.rss)),
              stat4('Readings · MB/s', fmt(t.readRate, 1)),
              stat4('Memory pressure', { 1: 'Normal', 2: 'High', 4: 'Critical' }[t.pressure] || '—'),
              stat4('Mac swap · GiB', fmt(t.swap, 2)),
            ),
          m && chooseModel(),
          k==='llamacpp'&&expertPanel(r,m,profile,edit,null,call,btn,true,d.expertTrial),
          k==='splash'&&el('stack limcard44',strong('Metal · DFlash2'),
            hint(m?.splash?.ready?'Draft paired · '+m.splash.family:'Prepare the draft in Service.'),
            hint('Auto adjusts verification to accepted tokens and decode cost. All checks every eligible row. Leave expert memory blank to let Splash adapt to pressure. A fixed store applies only to MoE models.'),
            hint('Automatic sets the SSD prefix quota at startup. Choose Off in Models to disable new writes without deleting saved data.')),
          k==='strata'&&el('stack limcard44',
            el('split',strong('Metal & memory'),pill('MTP · '+(r.id!==m?.id?'Not loaded':r.strataStatus?.mtp==='Off'?'Off requested':r.strataStatus?.mtp||'Offline'))),
            r.id===m?.id&&strataFacts(r.strataStatus),
            r.id===m?.id&&r.strataStatus?.kernels&&hint('Metal prompt kernels ready.'),
            hint('CPU and disk reads refer to the engine process. Memory pressure and swap cover the entire Mac.'),
            m?.strata?.mtp&&btn('Compare MTP · Off / On',()=>{
              if(window.confirm('Test the loaded profile twice with MTP off and on? This reloads the model, replaces its active cache and restores the saved settings afterwards.'))call('compareMtpStrata',{id})
            },!m||r.id!==id||r.dirty||!!edit||r.processing||r.lazy),
            m?.strata?.mtp&&hint('Load the saved profile first. Each pass uses a warm-up and three short and code samples.')),
          btn(
            'Complete test',
            () => call('compare', { picks: [{ key: k, id }], full: true }),
            !m || r.external || !!r.issue,
          ),
          ...(r.results || []).map((x) =>
            el(
              'limnote',
              strong(x.name + ' · ' + fmt(x.first) + ' ms · ' + fmt(x.rate, 1) + ' tok/s'),
              perf4(x),
            ),
          ),
          hint(
            '— indicates a size not available. The test replaces the chat cache. The speed includes the time to the first token.',
          ),
        )
      }
      if (!m)
        return el(
          'stack',
          hint(r.known ? 'No chat models' : 'Start the service or check the folder.'),
          btn('Service', () => go('Service')),
        )
      const prefixMode=profile.prefixMode??(profile.diskGiB==null?'auto':profile.diskGiB?'custom':'off')
      const change = (x, v) => {
        select(id)
        if(x==='prefixMode')return set({...profile,prefixMode:v,diskGiB:v==='custom'?(profile.diskGiB||1):undefined})
        set({ ...profile, [x]: v })
      }
      const basic = ['ctx', 'max', 'thinking', 'continuation', 'mtp']
      const visible = Object.entries(r.fields).filter(([key])=>k!=='llamacpp'||!key.startsWith('moe')).filter(
        ([x]) =>
          !(
            (k==='splash'&&((x==='diskGiB'&&prefixMode!=='custom')||(x==='expertGiB'&&!m.splash?.experts&&!profile[x])||(x==='thinking'&&m.splash?.thinking===false))) ||
            (k==='strata'&&x==='expertSlots'&&(m.strata?.resources?.slots==null||r.id===id&&r.strataStatus?.unusedSlots)&&profile[x]==null) ||
            (k==='strata'&&x==='prefillChunk'&&!m.strata?.resources?.prefill&&!profile[x]) ||
            (k==='strata'&&x==='mtp'&&!m.strata?.mtp&&!profile.mtp) ||
            (k==='llamacpp'&&['expiry','diskLimit','diskMin'].includes(x)&&profile.storage!=='persist') ||
            (k==='omlx'&&((['expiry','writeThrough'].includes(x)&&profile.storage!=='persist')||(x==='writeThrough'&&!(profile.hot>0))||(['ssd','hot'].includes(x)&&profile.storage==='off'))) ||
            (['ollama', 'unsloth'].includes(k) &&
              x === 'thinking' &&
              r.thinkingControl?.id === m.id &&
              ['absent', 'fixed', 'unknown'].includes(r.thinkingControl.kind)) ||
            (k === 'lmstudio' &&
              ((m.format?.toLowerCase() !== 'gguf' && ['flash', 'kvGPU', 'batch'].includes(x)) ||
                (x === 'thinking' && !m.canDisableThinking)))
          ),
      )

      const manual = visible.filter(
        ([x]) => !basic.includes(x) && profile[x] != null && profile[x] !== '',
      ).length
      const grid = (advanced) =>
        el(
          'limgrid',
          ...visible
            .filter(([x]) => basic.includes(x) !== advanced)
            .map(([x, [label, min, max, step]]) =>
              ['ollama', 'lmstudio','llamacpp'].includes(k) && ['flash', 'kvGPU'].includes(x)
                ? field4(
                    label,
                    dropdown(
                      profile[x] == null ? '' : String(profile[x]),
                      [
                        ['', 'Auto'],
                        ['true', 'Active'],
                        ['false', 'Inactive'],
                      ],
                      (v) => change(x, v === '' ? undefined : v === 'true'),
                    ),
                  )
                : min === 'toggle'
                  ? flag(
                      x === 'thinking' && k === 'lmstudio'
                        ? m.thinkingOptions?.includes('medium')
                          ? 'Thinking · medium if active'
                          : 'Allow thinking · default of the model'
                        : label,
                      profile[x],
                      (v) => change(x, v),
                      busy,
                    )
                  : Array.isArray(min)
                    ? field4(
                        label,
                        dropdown(x==='prefixMode'?prefixMode:profile[x]??({kv:'f16',storage:'temp',compression:'native'}[x]||''), x==='prefixMode'?[['auto','Automatic'],['off','Off'],['custom','Custom']]:x==='kvFormat'?[['',m.splash?.native?'Native · '+m.splash.native.toUpperCase():'Native'],...min.filter(v=>m.splash?.kv?.includes(v)).map(v=>[v,v])]:x==='verifyRows'?[[profile[x]==='auto'?'auto':'','Auto · adaptive'],['all','All']]:x==='storage'?[['temp','Temporary'],['persist','Persistent on SSD'],...(k==='omlx'?[['off','Disabled']]:[])]:x==='compression'?[['native','Native'],['affine8','Affine · 8 bit'],['affine4','Affine · 4 bit']]:x==='kv'?min.map(a=>[a,({f16:'F16 · high precision',q8_0:'Q8 · about half of memory',q4_0:'Q4 · maximum compression'})[a]||a]):[['', 'Auto'], ...min.map((a) => [a, a])], (v) => change(x, v)),
                      )
                    : input4(label, profile[x], (v) => change(x, v === '' ? undefined : Number(v)), x==='expertGiB'||x==='metalGiB'?'Adaptive':'Auto', {
                        type: 'number',
                        min:x==='diskGiB'&&k==='splash'?1:min,
                        max:x==='expertSlots'?m.strata?.resources?.slots??max:max,
                        step: step || 1,
                      }),
            ),
        )

      const fits = m.bytes ? m.bytes / 2 ** 30 : null
      const draftGiB=(m.splash?.draftBytes||0)/2**30
      const footprint=(fits||0)+draftGiB
      const smaller=r.models.filter(v=>v.bytes>0&&v.bytes+(v.splash?.draftBytes||0)<footprint*2**30&&(!v.splash||v.splash.ready)).sort((a,b)=>a.bytes-b.bytes)[0]
      return el(
        'stack',
        chooseModel(),
        k === 'lmstudio' &&
          h(CardCheck, { key: id, r, id, call, busy, go }),
        hint(
          [m.format, fits && fmt(fits, 1) + ' GiB', m.cap && 'Maximum context ' + fmt(m.cap)]
            .filter(Boolean)
            .join(' · '),
        ),
        k==='splash'&&hint(draftGiB?'DFlash2 · '+fmt(draftGiB,2)+' GiB · Combined weights '+fmt(footprint,2)+' GiB. Resident memory varies.':'DFlash2 size unavailable. Allow extra memory for the draft.'),
        ['splash','llamacpp','omlx'].includes(k)&&footprint>d.ram*.72&&note('Large weights for this Mac. Swap may slow generation.'+(smaller?' Smaller option · '+smaller.label:' Reduce context or choose a smaller model.'),true),
        note(
          'Suggested starting context · ' +
            fmt(Math.min(m.cap || 32768, k!=='splash'&&fits && fits > d.ram * 0.7 ? 4096 : d.ram >= 24 ? 8192 : 4096)) +
            ' tokens' + (profile.ctx ? ' · Profile · '+fmt(profile.ctx)+' tokens' : '') + '. Check memory pressure during loading.',
        ),
        el(
          'split',
          strong('Conversation'),
          hint(
            edit
              ? 'Changes to save'
              : r.dirty && r.id === id
                ? 'Saved · waiting to load'
                : r.id === id
                  ? 'In use'
                  : c.profiles?.[id]
                    ? 'Saved profile'
                    : 'Initial values',
          ),
        ),
        grid(false),
        k==='llamacpp'&&expertPanel(r,m,profile,edit,v=>{select(id);set(v)},call,btn,false,d.expertTrial),
        k==='splash'&&el('stack limcard44',
          el('split',strong('DFlash2 · '+(m.splash?.family||'Check catalog')),hint(m.splash?.ready?'Paired':'Prepare in Service')),
          hint('Auto adapts verification to cost and acceptance. All checks every eligible row. Leave the Metal and expert budgets blank for adaptive allocation.'),
          el('split',strong('Prefix cache · SSD'),pill(prefixMode==='auto'?'Automatic':prefixMode==='off'?'Off':'Custom')),
          hint('Automatic leaves a 10 GiB free-space margin at startup and allows up to '+(d.ram>=64?4:d.ram>=32?2:1)+' GiB per model on this Mac. Cached conversation data can be sensitive. Off keeps existing files.'),
          r.id===id&&r.prefixLimit!=null&&hint('Running quota · '+(r.prefixLimit?r.prefixLimit+' GiB':'Off')),
          r.cacheInfo?.id===id&&hint('All saved variants · '+fmt(r.cacheInfo.bytes/2**20,1)+' MiB total · Next start quota · '+(r.cacheInfo.limit?r.cacheInfo.limit+' GiB':'Off')+'. Stored size does not measure reuse.'),
          el('row',btn('Check cache size',()=>call('prefixInfo',{id}),r.processing),
            btn('Clear cache',()=>{if(window.confirm('Delete only the saved Splash conversation cache for '+m.label+'? Model and draft files stay in place.'))call('prefixClear',{id,confirm:true})},r.live||r.external)),
          r.id===id&&r.splashStats&&el('stack',
            hint('Updated '+new Date(r.splashStats.at).toLocaleTimeString()),
            r.last?.id===id&&r.last.fromDisk>0&&hint('Last request · '+fmt(r.last.fromDisk)+' prefix tokens restored from SSD'),
            el('limgrid limmetrics',
              stat4('Acceptance',r.splashStats.drafted>0&&r.splashStats.accepted!=null?fmt(100*r.splashStats.accepted/r.splashStats.drafted,1)+'%':'—'),
              stat4('Accepted / drafted',fmt(r.splashStats.accepted)+' / '+fmt(r.splashStats.drafted)),
              stat4('Peak GiB',fmt(r.splashStats.peak/2**30,2)),
              stat4('Resident / slots',fmt(r.splashStats.resident)+' / '+fmt(r.splashStats.slots)),
              stat4('Prefill reads · MiB',fmt(r.splashStats.prefill/2**20,1)),
              stat4('Decode reads · MiB',fmt(r.splashStats.read/2**20,1))),
            el('row',btn('Refresh readings',()=>call('splashMetrics'),r.processing),hint('Cumulative engine counters. Expert reads may be served from memory. Missing values show a dash.')))),
        k==='strata'&&el('stack limcard44',strong('Metal profile'),
          m.strata?.resources?.slots!=null&&hint('Desktop · '+m.strata.resources.slots+' shared expert slots. Metal can manage its own window and ignore this setting. Leave Auto unless confirmed.'),
          hint('Single-chat cache in Advanced requests one prompt checkpoint and disables parking inactive chats. Switching chats can require more work. Default: Desktop.'),
          r.id===id&&strataFacts(r.strataStatus),
          m.strata?.resources?.prefill&&hint('Desktop prefill · '+m.strata.resources.prefill+'. The engine may choose a different Metal block size. Keep Auto unless you have tested an override.'),
          hint(m.strata?.mtp?'MTP defaults to off. Extra draft weights may slow generation on memory-constrained Macs. Compare both modes in Performance.':'This profile does not declare a supported MTP draft layer.'),
          hint(m.strata?.nativeContext?'Context is applied at startup within the prepared profile limit.':'The gateway caps input and output. Native allocation follows Desktop.')),
        hint(thinkingInfo(k, r, m)),
        h(
          'details',
          { className: 'limadvanced', key: id },
          h('summary', null, 'Advanced settings · ' + (manual ? manual + ' manual' : 'Auto')),
          el(
            'stack',
            hint('Auto leaves the choice to the engine. Changes apply to this model.'),
            strong('Inference optimization'),
            grid(true),
            ['llamacpp','ollama'].includes(k)&&hint('F16 retains the standard precision. Q8 and Q4 compress the conversation cache, with possible variations in quality and speed. The weights remain unchanged.'),
            k==='llamacpp'&&hint('Checkpoints help hybrid models resume partial prefixes. More checkpoints can take up more RAM. Leave Auto if you don\'t measure benefits.'),
            !visible.some(([x])=>x==='flash')&&hint('Flash Attention managed by the engine.'),
            d.resources?.pressure>=2&&['ollama','llamacpp'].includes(k)&&(!profile.kv||profile.kv==='f16')&&note('High memory pressure. Consider Q8 or a shorter context. The profile remains unchanged.',true),
            k === 'ollama' &&
              hint(
                'For a quantized KV cache leave Flash Attention on Auto or Active. Release after 5 minutes in Auto, 0 keeps the model in memory.',
              ),
            k === 'lmstudio' &&
              m.format?.toLowerCase() === 'mlx' &&
              hint('The MLX runtime autonomously manages the acceleration.'),
            k === 'unsloth' &&
              hint(
                'Auto uses the capabilities detected by Studio. MTP and auxiliary models require compatible weights.',
              ),
            ['omlx','llamacpp'].includes(k) &&
              el('stack',
                k==='llamacpp'?hint(profile.storage==='persist'?'Experimental · can store chat data. Auto uses 4,096 MiB per profile, 128 token threshold and 512 MiB of prompt cache in RAM. Expiration is checked at startup. Auto never expires.':'Temporary · when restarting the engine recalculates the context. The caches already saved remain on SSD.'):
                hint(profile.storage==='persist'?'Blocks may contain chat data. Limit per cache profile, 8 GB in Auto. Expiration verified at the restart of the model, none in Auto.':'The temporary cache is removed on shutdown. Disabled excludes the paged cache, without deleting the already saved data.'),
                k==='llamacpp'&&r.diskSupport===false&&note('This build does not support SSD cache with limits. Update llama.cpp or use Temporary.',true),
                k==='omlx'&&hint('Native keeps the engine’s default precision. Affine reduces memory, with possible variations in quality and speed.'),
                hint('Measurement and cleaning concern only '+r.name+' And this model, in all its profiles.'),
                el('row',btn('Check cache size',()=>call('cacheUsage',{id})),btn('Clear cache',()=>{if(window.confirm('Remove all persistent caches from '+id+' In this library? The weights will be kept.'))call('cachePurge',{id,confirm:true})},r.live||r.external)) ),
            btn(
              'Restore advanced parameters',
              () => {
                select(id)
                set(Object.fromEntries(Object.entries(profile).filter(([x]) => basic.includes(x))))
              },
              !manual,
            ),
          ),
        ),
        el(
          'row',
          btn('Reset', () => {
            select(id)
            set({ ctx: defaultCtx, continuation: true, thinking: false })
          }),
          btn('Save', save),
          btn(
            'Save and load',
            async () => {
              if (await call('profile', { id, profile })) {
                set(null)
                await call('start', { id })
              }
            },
            !!r.external || !!r.issue,
            'primary',
          ),
        ),
        r.external && hint('To load a model, first manage the external session in Service.'),
        docs(id),
      )
    }

    function Panel({ tab, go, guard, hubBusy }) {
      const [data, set] = useState(null),
        [draft, edit] = useState(null)
      const [profilePath, focus] = useState(''),
        [search, find] = useState(''),
        [minutes, setMinutes] = useState('10')
      const [sending, send] = useState(false),
        [error, fail] = useState(''),
        [notice, notify] = useState('')
      const [level, setLevel] = useState('quick')
      const fileInput = useRef(null)
      useEffect(() => {
        guard.current.draft = !!draft
        guard.current.pending = sending
        return () => {
          guard.current.draft = false
          guard.current.pending = false
        }
      }, [draft, sending, guard])
      const pollingAction = useRef(false)
      const seq = useRef(0),
        alive = useRef(true)
      useEffect(() => {
        alive.current = true
        let timer,
          disposed = false
        async function poll() {
          if (disposed) return
          if (pollingAction.current || (typeof document !== 'undefined' && document.hidden)) {
            if (!disposed && alive.current) timer = setTimeout(poll, 2600)
            return
          }
          const n = ++seq.current
          let delay = tab === 'Performance' ? 2600 : 5000
          try {
            const next = await request(undefined, tab === 'Performance')
            if (!disposed && alive.current && n === seq.current) {
              set(next)
              if (next.busy || next.pendingRequests || next.metrics?.active) delay = 900
            }
          } catch (e) {
            if (!disposed && alive.current && n === seq.current) fail(e.message)
          }
          if (!disposed && alive.current && n === seq.current) timer = setTimeout(poll, delay)
        }
        function refresh() {
          clearTimeout(timer)
          void poll()
        }
        window.addEventListener('lim-refresh', refresh)
        poll()
        return () => {
          window.removeEventListener('lim-refresh', refresh)
          alive.current = false
          disposed = true
          clearTimeout(timer)
        }
      }, [tab])
      if (!data) return el('cm', error || 'Connection to Colibrì...')
      const { cfg, models, owned, external, state, hardware, bench, plan, advice, idleMs, mode, registered } =
        data
      const m = data.metrics || {}
      const resources = data.resources || {}
      const pressure = { 1: 'Normal', 2: 'Warning', 4: 'Critical' }[resources.pressure]
      const tierTotal = m.tierRam + m.tierDisk
      const diskShare = Number.isFinite(tierTotal) && tierTotal > 0 ? (100 * m.tierDisk) / tierTotal : null
      const d = draft || cfg
      const current = models.find((x) => x.path === data.activePath)
      const model = models.find((x) => x.path === profilePath)
      const values = d.values || cfg.profiles[profilePath] || {}
      const effort = d.effort ?? cfg.efforts?.[profilePath] ?? ''
      const valid = models.filter((x) => !x.error)
      const busy = !!(sending || data.busy || hubBusy)
      const active = !!(data.pendingRequests || m.active || m.queued)
      const locked = busy || active
      const inHarness = (x) => registered?.find((r) => r.id === x.id)
      const missing = valid.filter(
        (x) => !inHarness(x) && (cfg.multi || x.path === (data.activePath || cfg.selected)),
      )
      const change = (patch) => {
        edit({ ...d, ...patch })
        notify('')
        fail('')
      }
      function navigate(next, path = '') {
        if ((draft || guard.current.paths) && !window.confirm('Discard unsaved changes?')) return
        edit(null)
        focus(path)
        go(next)
        notify('')
        fail('')
      }
      async function act(op, extra = {}) {
        if (op === 'force' && !window.confirm('Also stop the requests in progress?')) return
        if (
          op === 'sync' &&
          !window.confirm(
            'Add the missing models to the colibri-local provider? Existing models remain unchanged.',
          )
        )
          return
        pollingAction.current = true
        send(true)
        notify('')
        fail('')
        seq.current++
        try {
          let next = await request(
            op === 'alignContext'
              ? { op, ...extra }
              : op === 'timeout'
                ? { op, minutes: Number(minutes), expected: idleMs }
                : { op, ...d, profilePath, values, effort, ...extra },
          )
          while (next.busy && alive.current) {
            set(next)
            await new Promise((done) =>
              setTimeout(
                done,
                typeof document !== 'undefined' && document.hidden
                  ? 4000
                  : next.mtpReport?.active
                    ? 1200
                    : 750,
              ),
            )
            next = await request()
          }
          if (!alive.current) return
          seq.current++
          set(next)
          if (!next.error) {
            if (['save', 'apply', 'rollback'].includes(op)) edit(null)
            notify(
              {
                buildMetal: 'Copy ready. Choose Metal GPU in the model profile and save.',
                removeMetal: 'Copy removed. The Metal profiles are back to the original engine.',
                importGGUF: next.syncResult,
                save: 'Saved changes.',
                apply: 'Profile applied.',
                refresh: 'Updated catalog.',
                timeout: 'Timeout updated.',
                alignContext: 'Context updated in Models. The threshold will be recalculated on the next turn.',
                rollback: 'Restored the verified profile. Launch the model in Service to use it.',
                load: 'Template ready for chat.',
                sync: next.syncResult,
                checkContext:
                  'Limits verified. Local Inference Manager recalculates the threshold for the next turn.',
              }[op] || '',
            )
          }
        } catch (e) {
          fail(e.message)
        } finally {
          pollingAction.current = false
          send(false)
          if (alive.current) window.dispatchEvent?.(new Event('lim-refresh'))
        }
      }
      function btn(text, handler, disabled = false, cls = '') {
        return h(
          'button',
          {
            type: 'button',
            className: cls,
            disabled: !!disabled,
            onClick: () => (typeof handler === 'function' ? handler() : act(handler)),
          },
          text,
        )
      }
      const cancel = () => request({ op: 'cancel' }).catch((e) => fail(e.message))
      function toggle(label, desc, key, tools = false) {
        return h(
          'label',
          { className: 'switch', key },
          el('', strong(label), desc && hint(desc)),
          h('input', {
            type: 'checkbox',
            role: 'switch',
            checked: !!(tools ? d.tools[key] : d[key]),
            disabled: busy,
            onChange: (e) =>
              change(
                tools ? { tools: { ...d.tools, [key]: e.target.checked } } : { [key]: e.target.checked },
              ),
          }),
        )
      }
      const field = (label, control, help) =>
        h('label', { className: 'field' }, label, control, help && hint(help))
      const select = (value, options, onChange) =>
        h(
          'select',
          { value, disabled: busy, onChange: (e) => onChange(e.target.value) },
          ...options.map(([key, label]) => h('option', { key, value: key }, label)),
        )
      function number(key, label, help, min = 1, max = 2147483647, step = 1) {
        return field(
          label,
          h('input', {
            type: 'number',
            min,
            max,
            step,
            placeholder: 'Auto',
            disabled: busy,
            value: values[key] ?? '',
            onChange: (e) => change({ values: { ...values, [key]: e.target.value } }),
          }),
          help,
        )
      }

      const intro = el(
        'stack limintro',
        tab === 'Service' &&
          el(
            'stack',
            el(
              'split',
              strong(current?.label || data.id || 'No model loaded'),
              hint(state, ' · ', data.backend || hardware.chip),
            ),
            el(
              'limgrid limmetrics limfour',
              stat4('Context', fmt(m.context)),
              stat4(
                resources.footprint != null ? 'Footprint · GiB' : 'Resident · GiB',
                fmt(resources.footprint ?? m.ram, 2),
              ),
              stat4('Token/s', fmt(m.rate, 1)),
              stat4('In line', fmt((m.queued || 0) + Math.max(0, data.pendingRequests - 1))),
            ),
            data.routing &&
              el(
                'row',
                owned
                  ? btn('Unload model', 'stop', locked)
                  : btn('Load default model', 'start', external || locked || draft || !cfg.selected),
                owned && btn('Reload model', 'restart', locked || draft),
                hint('Unload model frees RAM. Stop also shuts down the service.'),
              ),
          ),
        external &&
          el(
            'warn',
            'Port 8000 is occupied. Stop the external service, then press Update. The plugin doesn\'t interrupt it.',
          ),
        data.held && data.routing && el('note', 'Load a model before writing in the chat.'),
        active &&
          el(
            'note',
            data.activeResume && strong('Automatic continuation ' + data.activeResume + ' of 2'),
            state +
              ' · ' +
              fmt(data.elapsed) +
              ' s · ' +
              (m.prompt ? fmt(m.prompt) + ' Incoming token' : 'Request in progress'),
            data.silentSeconds != null &&
              m.phase === 'writing' &&
              hint(
                'Generated ' +
                  fmt(m.generated) +
                  ' Token · Reading ' +
                  fmt(m.readSeconds, 1) +
                  ' s · ' +
                  fmt(m.rate, 1) +
                  ' token/s',
              ),
            data.silentSeconds != null &&
              m.phase === 'reading' &&
              hint('Context processing · ' + fmt(m.readSeconds, 1) + ' S before the answer'),
            data.silentSeconds != null &&
              m.phase === 'writing' &&
              Number.isFinite(m.generated) &&
              data.silentSeconds > Math.max(45, (idleMs || 300000) * 0.00075) &&
              hint(
                'No progress detected by ' +
                  fmt(data.silentSeconds, 0) +
                  ' S. Check the engine and timeout.',
              ),
          ),
        error || data.error
          ? h('div', { role: 'alert', className: 'warn' }, error || data.error)
          : notice && h('div', { role: 'status', className: 'status' }, notice),
        data.memoryWarning && el('warn', strong('Mac memory'), hint(data.memoryWarning.message)),
        data.tuning?.active &&
          el(
            'note',
            el(
              'split',
              strong('General test · ' + data.tuning.step),
              btn('Interrupt test', cancel, data.tuning.step === 'Restoring'),
            ),
            hint(data.tuning.phase || 'Please wait before using the local chat.'),
          ),
        data.mtpReport?.active &&
          el(
            'note',
            el(
              'split',
              strong('MTP comparison · ' + data.mtpReport.step),
              btn('Interrupt comparison', cancel, data.mtpReport.step === 'Profile restoration'),
            ),
            data.mtpReport.progress &&
              hint(
                Math.max(0, Math.floor((Date.now() - data.mtpReport.progress.started) / 1000)) +
                  ' s · ' +
                  (data.mtpReport.progress.characters
                    ? fmt(data.mtpReport.progress.characters) + ' characters received'
                    : 'I\'m waiting for the first text'),
              ),
          ),
        data.expertReport?.active &&
          el(
            'note',
            el(
              'split',
              h(
                'div',
                { role: 'status' },
                strong('Metal Comparison · ' + data.expertReport.step),
                hint('Wait for the restore before sending new local messages.'),
              ),
              btn('Interrupt comparison', cancel, data.expertReport.step === 'Profile restoration'),
            ),
          ),
        data.metalAction &&
          h(
            'div',
            { role: 'status', className: 'note' },
            {
              buildMetal: 'Preparation of the Metal engine...',
              removeMetal: 'Removal of the private copy...',
              checkMetal: 'Verification of the GGUF format...',
            }[data.metalAction],
          ),
        data.pending && el('note', 'Active profile modified. Restart to apply the new parameters.'),
      )
      function contextInfo(x) {
        const item = data.limits?.find((row) => row.id === x.id)
        if (!item) return null
        const { declared, capacity, source, explicit, reserve } = item
        const measured = mode?.context?.id === x.id ? mode.context : null
        const sample = mode?.recent?.find(
          (r) =>
            r.model === x.id &&
            ['Completed', 'Response limit'].includes(r.status) &&
            Number.isFinite(r.input) &&
            Number.isFinite(r.output),
        )
        const last =
          sample && (!measured || measured.time < sample.time)
            ? { time: sample.time, used: sample.input + sample.output, estimate: true }
            : measured
        const reserved = last?.reserved ?? reserve
        const boundary = Math.max(0, Math.min(Math.floor(capacity * 0.875), capacity - Math.max(reserved, Math.ceil(Math.min(1024, Math.max(1, Math.floor(capacity/5))) * 4/3))))
        const mismatched =
          !explicit ||
          declared !== capacity ||
          (x.path === data.activePath && m.context && m.context !== declared)
        const pct = last ? Math.round((last.used * 100) / capacity) : null
        return el(
          'stack',
          el('split', strong('Context for compaction · ' + fmt(capacity) + ' token'), pill(source)),
          mismatched &&
            hint(
              'Models · ' +
                (explicit ? fmt(declared) : 'automatic') +
                '   /   ' +
                (x.path === data.activePath && m.context
                  ? 'Engine · ' + fmt(m.context)
                  : 'Available capacity · ' + fmt(capacity)),
            ),
          x.path === data.activePath &&
            owned &&
            source === 'engine' &&
            m.context > 0 &&
            mismatched &&
            el(
              'row',
              btn(
                'Align Models to ' + fmt(m.context),
                () => {
                  const previous = inHarness(x)?.contextWindow ?? null
                  if (
                    window.confirm(
                      'Update only ' +
                        x.id +
                        ' In Models?\n\nCurrent context · ' +
                        (previous == null ? 'automatic' : fmt(previous)) +
                        '\nNew context · ' +
                        fmt(m.context) +
                        ' Token\n\nThe change applies to this model in all chats. The engine profile remains unchanged.',
                    )
                  )
                    act('alignContext', {
                      modelId: x.id,
                      context: m.context,
                      previous,
                      revision: data.modelRevision,
                      confirm: true,
                    })
                },
                locked ||
                  !!draft ||
                  external ||
                  !Number.isInteger(data.modelRevision) ||
                  reserve >= m.context,
                'primary',
              ),
              hint('Edit only the declared window for this model.'),
            ),
          x.path === data.activePath &&
            (mode?.adaptive === false
              ? el('warn', 'Compaction service not available. Check the value in Models.')
              : mode?.adaptiveModel === x.id && mode?.adaptiveCapacity === capacity && mode?.adaptive
                ? el(
                    'row',
                    pill('Active adaptive threshold', true),
                    pill(
                      cfg.strategy === 'native'
                        ? 'Native summary'
                        : mode.checkpoint
                          ? cfg.strategy === 'auto'
                            ? 'Automatic summary ready'
                            : 'Local summary ready'
                          : 'Summary to be verified',
                      !!mode.checkpoint,
                    ),
                  )
                : hint('Adaptation to be verified at the next turn of Local Inference Manager.')),
          reserved >= capacity
            ? el('warn', 'The response limit occupies the entire context. Reduce maxTokens.')
            : el(
                '',
                hint(
                  'Compaction threshold ' +
                    fmt(boundary) +
                    ' · Margin ' +
                    fmt(capacity - boundary) +
                    ' token',
                ),
                last &&
                  el(
                    'stack',
                    el(
                      'meter',
                      h('div', {
                        style: {
                          width: Math.min(100, pct) + '%',
                          background: last.used >= boundary ? '#d18a24' : undefined,
                        },
                      }),
                    ),
                    hint(
                      (last.estimate ? 'Estimate from input and output · ' : 'Harness estimate · ') +
                        new Date(last.time).toLocaleTimeString('en-US') +
                        ' · ' +
                        fmt(last.used) +
                        ' Used tokens (' +
                        pct +
                        '%) · ' +
                        fmt(Math.max(0, boundary - last.used)) +
                        ' Before the threshold',
                    ),
                  ),
              ),
        )
      }
      function library() {
        const filtered = models.filter((x) =>
          [x.label, x.id, x.path, x.ggufFile, x.weight]
            .join(' ')
            .toLowerCase()
            .includes(search.trim().toLowerCase()),
        )
        return el(
          'stack',
          el(
            'split',
            el(
              '',
              title('Local models · ' + valid.length),
              hint(
                cfg.multi
                  ? 'Choose the model in the chat. The first message is loaded into memory.'
                  : 'Load the model here before selecting it in the chat.',
              ),
            ),
            el(
              'row',
              btn('↻  Refresh', 'refresh', locked),
              btn('Context check', 'checkContext', locked || external),
              btn(
                registered && !missing.length
                  ? 'Synced'
                  : 'Sync' + (registered ? ' · ' + missing.length : ''),
                'sync',
                locked || external || !registered || !valid.length || (!!registered && !missing.length),
                'primary',
              ),
            ),
          ),
          (!registered || missing.length > 0) &&
            el(
              'note',
              registered
                ? missing.length + ' Models to be added to the Harness selector.'
                : 'To add models use Fetch available models on the colibri-local provider.',
              hint(
                'Colibrì requires Local Inference Manager. In a new chat the selection tries to activate it. If the mode is locked use New task → Local Inference Manager.',
              ),
            ),
          hint(
            'The margin adapts to the model at each Local Inference Manager turn. The usage estimate appears after a measurable turn.',
          ),
          models.some((x) => x.ggufFile) &&
            !cfg.multi &&
            hint('In manual mode, load the model after importing and press Sync.'),
          data.syncResult && notice !== data.syncResult && hint(data.syncResult),
          models.length > 4 &&
            h('input', {
              type: 'search',
              placeholder: 'Search model or ID',
              value: search,
              onChange: (e) => find(e.target.value),
            }),
          !filtered.length &&
            el(
              'note',
              models.length
                ? 'No results.'
                : 'No chat model found. Check the folder in Installation.',
            ),
          ...filtered.map((x) =>
            h(
              'div',
              { key: x.path, className: 'model' + (x.path === data.activePath ? ' current' : '') },
              el(
                'split',
                strong(x.label || x.path.split('/').pop()),
                el(
                  'row',
                  x.ggufFile
                    ? pill('New GGUF')
                    : x.error
                      ? pill('Not available')
                      : x.path === data.activePath
                        ? pill('Loaded', true)
                        : pill('On disk'),
                  !x.error && x.dense && pill('Dense'),
                  x.mtp && x.mtp.kind !== 'none' && pill(headName(x), hasHead(x)),
                  !x.error && x.path === cfg.selected && pill('Default'),
                ),
              ),
              memoryRisk(x) &&
                hint('Great dense model for this Mac. Check the memory before loading.'),
              x.ggufFile
                ? el(
                    'stack',
                    hint(x.ggufFile),
                    hint(
                      'Use one folder per model. Keep MTP or visual files in the same folder as the GGUF. Metadata is created here.',
                    ),
                    btn(
                      'Import and sync',
                      () => act('importGGUF', { ggufFile: x.ggufFile, folder: x.path }),
                      locked || !!draft,
                      'primary',
                    ),
                  )
                : x.error
                  ? el('warn', x.error)
                  : el('mono', x.id),
              !x.error &&
                el(
                  'split',
                  hint(
                    fmt(x.bytes / 1e9, 1) +
                      ' GB · ' +
                      (x.family || x.arch || 'Local') +
                      ' · ' +
                      (registered ? (inHarness(x) ? 'In Harness' : 'Only local') : 'API ID'),
                  ),
                  el(
                    'row',
                    x.path !== data.activePath &&
                      btn('Load', () => act('load', { selected: x.path }), external || locked),
                    btn('Profile →', () => navigate('Models', x.path), busy),
                  ),
                ),
              !x.error && contextInfo(x),
            ),
          ),
          fold(
            'How does the model change work',
            hint(
              'The router remains on 127.0.0.1:8000/v1. The previous model remains available until the response ends. When you change your ID, the RAM is released, then the new profile is loaded. If the load fails, a restore attempt is made.',
            ),
            hint(
              'Update reads the disc. Sync adds missing IDs to the provider. In Service you can automate synchronization or switch to manual management.',
            ),
          ),
        )
      }

      function heading(icon, label, sub) {
        const paths = {
          chip: 'M6 5h12v14H6z M9 9h6v6H9z M9 2v3m6-3v3M9 19v3m6-3v3M3 9h3m-3 6h3m12-6h3m-3 6h3',
          memory: 'M4 5h16v11H9l-5 4z M8 9h8m-8 3h5',
          pulse: 'M2 12h5l3-8 4 16 3-8h5',
          settings: 'M3 6h5m4 0h9M3 12h10m4 0h4M3 18h5m4 0h9M8 4h4v4H8zM13 10h4v4h-4zM8 16h4v4H8z',
        }
        return el(
          'row',
          el(
            'emblem',
            h(
              'svg',
              {
                viewBox: '0 0 24 24',
                width: 23,
                height: 23,
                fill: 'none',
                stroke: 'currentColor',
                strokeWidth: 1.65,
                strokeLinecap: 'round',
                strokeLinejoin: 'round',
                'aria-hidden': true,
              },
              h('path', { d: paths[icon] }),
            ),
          ),
          el('', title(label), hint(sub)),
        )
      }
      function choices(label, key, options) {
        return h(
          'div',
          { className: 'choices', role: 'group', 'aria-label': label },
          ...options.map(([name, help, blocked], i) =>
            h(
              'button',
              {
                key: name,
                type: 'button',
                'aria-pressed': Number(values[key] || 0) === i,
                disabled: busy || !!blocked,
                onClick: () => {
                  const next = { ...values, [key]: i }
                  if (key === 'compute' && i === 2) {
                    delete next.mtpDepth
                    if (next.mtpMode === 1 && model.mtp?.kind !== 'container') next.mtpMode = 2
                  }
                  change({ values: next })
                },
              },
              strong(name),
              hint(help),
            ),
          ),
        )
      }

      const cacheName = (n) =>
        n === 0 ? 'Native' : n % 1024 === 0 ? fmt(n / 1024) + ' GiB' : fmt(n) + ' MiB'
      function expertSettings() {
        if (model.dense || !model.canSelectMetal || model.arch !== 'qwen36' || Number(values.compute) !== 2)
          return null
        const cpuOnly =
          data.forceCpu || (data.metalCheck?.path === model.path && data.metalCheck.result === 'cpu')
        const picked = Number(values.metalCache || 0),
          limit = data.expertMax || 4096
        const custom = Number(values.metalMiB)
        const recent = data.expertReport
        const reference =
          recent?.id === model.id &&
          recent?.restored &&
          !recent.interrupted &&
          !data.expertOverride &&
          recent.rows.find((r) => r.mib === (picked === 1 ? custom : picked * 1024))
        const choose = (n) => {
          const next = { ...values, metalCache: n }
          if (n === 1 && !next.metalMiB) next.metalMiB = Math.min(limit, Math.max(512, Math.round(hardware.memory * 64)))
          if (n !== 1) delete next.metalMiB
          change({ values: next })
        }
        return el(
          'surface',
          el(
            'split',
            heading(
              'chip',
              'Metal expert cache',
              'Budget GPU for experts, distinct from model RAM. Both use unified memory on your Mac.',
            ),
            pill('By model'),
          ),
          cpuOnly && hint('With the CPU the Metal cache remains inactive. The saved value is preserved.'),
          h(
            'div',
            { className: 'budgets', role: 'group', 'aria-label': 'Metal expert cache size' },
            ...[0, 2, 3, 4, 1]
              .filter((n) => n < 2 || n * 1024 <= limit)
              .map((n) =>
                h(
                  'button',
                  {
                    key: n,
                    type: 'button',
                    'aria-pressed': picked === n,
                    disabled: busy || data.expertOverride,
                    onClick: () => choose(n),
                  },
                  n === 1 ? 'Custom' : cacheName(n * 1024),
                ),
              ),
          ),
          data.expertOverride
            ? el(
                'warn',
                'QWEN_EXPERT_CACHE_BYTES is set in the system. The external value has precedence.',
              )
            : picked === 1
              ? el(
                  'stack',
                  number(
                    'metalMiB',
                    'GPU Budget · MiB',
                    'From 512 to ' + fmt(limit) + ' MiB. 1 GiB is equivalent to 1,024 MiB.',
                    512,
                    limit,
                  ),
                  (!Number.isInteger(custom) || custom < 512 || custom > limit) &&
                    el('warn', 'Enter an integer within the limits before saving.'),
                )
              : picked === 0
                ? hint(
                    'Colibrì chooses the size. On the current qwen36 engine the estimate for this Mac is ' +
                      fmt(hardware.memory / 16, 2) +
                      ' GiB.',
                  )
                : hint(
                    'Budget required · ' +
                      fmt(picked * 1024) +
                      ' MiB. The engine rounds it to whole slots.',
                  ),
          hint(
            'A larger cache takes up more RAM and can slow down the first text. Compare times in Performance after loading.',
          ),
          reference &&
            el(
              'note',
              strong('Last test with this size'),
              hint(
                'Analysis · ' +
                  fmt(reference.short.ms / 1000, 2) +
                  ' S for 64 tokens · Code · ' +
                  fmt(reference.long.ms / 1000, 2) +
                  ' S for ' +
                  (recent.tokens || 192) +
                  ' Token. The timing also depends on the context.',
              ),
            ),
          model.path === data.activePath &&
            data.expertAllocation &&
            el(
              'split',
              strong('In use now'),
              pill(
                fmt(data.expertAllocation.bytes / 2 ** 20, 1) +
                  ' MiB · ' +
                  fmt(data.expertAllocation.slots) +
                  ' slot',
                true,
              ),
            ),
        )
      }
      function headName(x) {
        return (
          {
            embedded: 'Built-in MTP',
            external: 'Connected external MTP',
            container: 'MTP in the container',
            candidate: 'External MTP compatible',
            invalid: 'Invalid MTP head',
            unlinked: 'MTP found, to connect',
            none: 'Missing MTP head',
            unknown: 'MTP not verifiable',
          }[x?.mtp?.kind] || 'MTP not verifiable'
        )
      }
      function hasHead(m) {
        return ['embedded', 'external', 'container'].includes(m?.mtp?.kind)
      }
      function memoryRisk(x) {
        return x?.dense && x.arch === 'qwen36' && x.bytes >= hardware.memory * 2 ** 30 * 0.62
      }
      function mtpSettings() {
        if (model.arch !== 'qwen36') return null
        const has = hasHead(model),
          mode = Number(values.mtpMode || 0),
          gpu = Number(values.compute) === 2
        const blocked =
          Number(values['kv-slots'] || 1) !== 1 || (gpu && model.mtp?.kind !== 'container') || !has
        const setMode = (n) => {
          const next = { ...values, mtpMode: n }
          if (n !== 1) delete next.mtpDepth
          change({ values: next })
        }
        return el(
          'surface',
          el(
            'split',
            heading(
              'pulse',
              'Multiple prediction · MTP',
              'The model proposes more tokens and checks which ones to keep.',
            ),
            pill(headName(model), has),
          ),
          model.mtp?.file && el('mono', model.mtp.file),
          model.mtp?.extra &&
            hint('The GGUF contains the head. Any separate MTP files remain unused.'),
          model.mtp?.kind === 'unlinked' &&
            el(
              'warn',
              'The external file is compatible, but existing metadata does not connect it. Prepare the two files together in a new folder before importing them.',
            ),
          !has &&
            hint(
              'Ordinary generation available. An MTP head requires compatible weights for this model.',
            ),
          data.mtpOverride
            ? el('warn', 'The process has an external configuration. The plugin does not overwrite it.')
            : (has || mode !== 0) &&
                el(
                  'stack',
                  el(
                    'choices',
                    ...['Automatic', 'Activate', 'Disabled'].map((name, i) =>
                      h(
                        'button',
                        {
                          key: name,
                          type: 'button',
                          'aria-pressed': mode === i,
                          disabled: busy || (i === 1 && blocked),
                          onClick: () => setMode(i),
                        },
                        strong(name),
                        hint(['Use the Colibrì default', 'Request MTP', 'No MTP proposal'][i]),
                      ),
                    ),
                  ),
                  blocked &&
                    has &&
                    el(
                      'warn',
                      'To request MTP use only one KV slot and a compatible backend. With GGUF select the CPU.',
                    ),
                  mode === 0 &&
                    hint(
                      'Native setting. The presence of the weights alone does not confirm that the engine is offering tokens.',
                    ),
                  mode === 1 &&
                    !gpu &&
                    el(
                      'stack',
                      strong('Maximum depth'),
                      el(
                        'budgets',
                        ...['Adaptive', '1', '2', '3', '4', '5', '6', '7'].map((name, i) =>
                          h(
                            'button',
                            {
                              type: 'button',
                              key: name,
                              disabled: busy,
                              'aria-pressed': Number(values.mtpDepth ?? (model.dense ? 3 : 1)) === i,
                              onClick: () => change({ values: { ...values, mtpDepth: i } }),
                            },
                            name,
                          ),
                        ),
                      ),
                      hint(
                        'Adaptive let the engine choose. More proposals can increase the verification work.',
                      ),
                    ),
                  mode === 1 &&
                    gpu &&
                    hint('The Metal graph manages one proposal at a time with a compatible native head.'),
                  hint('Save and reload. In Performance you can check the accepted proposals.'),
                ),
          memoryRisk(model) &&
            el(
              'warn',
              strong('Memory to be verified'),
              hint(
                'Weights · ' +
                  fmt(model.bytes / 2 ** 30, 1) +
                  ' GiB on ' +
                  hardware.memory +
                  ' GiB. The CPU loads dense matrices even with a lower RAM budget. If your Mac slows down, stop the model and choose a smaller version.',
              ),
            ),
        )
      }
      function mtpPerformance() {
        const r = data.mtpReport,
          s = data.mtp,
          x = s?.last
        const active = r?.active,
          display = !!r && (active || r.paused || r.restoreFailed || r.id === data.id)
        if (!display && (!owned || current?.arch !== 'qwen36' || (!hasHead(current) && !s?.loaded)))
          return null
        const can =
          owned &&
          hasHead(current) &&
          current.arch === 'qwen36' &&
          !data.mtpOverride &&
          !data.pending &&
          Number(cfg.profiles[current.path]?.['kv-slots'] || 1) === 1 &&
          (data.activeCompute !== 2 || current.mtp.kind === 'container')
        const ratio = (a) =>
          a?.drafts
            ? fmt((100 * a.accepted) / a.drafts, 1) + '% · ' + a.accepted + ' / ' + a.drafts
            : 'Not measured'
        return el(
          'surface',
          el(
            'split',
            heading('pulse', 'Multiple prediction', headName(current)),
            pill(
              x
                ? 'Confirmed proposals'
                : s?.unavailable
                  ? 'Not available'
                  : s?.loaded
                    ? 'Head loaded'
                    : s?.mode === 2 && !data.mtpOverride
                      ? 'Disabled'
                      : 'To be confirmed',
              !!x,
            ),
          ),
          hint('Acceptance · last engine report · ' + ratio(x)),
          !active &&
            can &&
            el(
              'split',
              hint(
                'Same request with and without MTP. The short test is indicative. Restarts empty the chat cache.',
              ),
              el(
                'row',
                ...[24, 96].map((n) =>
                  btn(
                    n === 24 ? 'Quick · 24 tokens' : 'Compare MTP',
                    () => {
                      if (
                        window.confirm(
                          'Compare MTP disabled and active with ' +
                            n +
                            ' Token for test? The model will be reloaded multiple times. In case of memory pressure, the service can remain paused.',
                        )
                      )
                        return act('compareMtp', { modelId: data.id, confirm: true, tokens: n })
                    },
                    locked || draft,
                    n === 96 ? 'primary' : '',
                  ),
                ),
              ),
            ),
          !active &&
            !can &&
            hint(
              'For comparison you need a loaded model, a compatible head, a single KV slot and the applied profile.',
            ),
          display &&
            el(
              'stack',
              strong('Comparison · ' + r.id + ' · ' + (r.tokens || 96) + ' Token for the test'),
              ...r.rows.map((a) =>
                el(
                  'note',
                  strong((a.enabled ? 'With MTP' : 'Without MTP') + ' · ' + fmt(a.ms / 1000, 2) + ' s'),
                  hint(
                    'First text ' +
                      fmt(a.first / 1000, 2) +
                      ' s · ' +
                      fmt(a.rate, 1) +
                      ' token/s · CPU ' +
                      fmt(a.cpu) +
                      '% · Footprint ' +
                      fmt(a.footprint, 2) +
                      ' GiB',
                  ),
                  a.enabled && hint('Acceptance · ' + ratio(a)),
                ),
              ),
              r.uncertain &&
                el(
                  'warn',
                  'Different answers or conditions, or unconfirmed proposals. No advantage attributed to MTP.',
                ),
              Number.isFinite(r.saving) &&
                hint(
                  'Time with MTP · ' +
                    fmt(Math.abs(r.saving), 1) +
                    '% ' +
                    (r.saving >= 0 ? 'Less' : 'In addition') +
                    ' On this test. Repeat for confirmation.',
                ),
              r.interrupted && hint('Test interrupted.'),
              r.restored && hint('Initial profile restored.'),
              (r.paused || r.restoreFailed) &&
                el('warn', 'The model is still. Check the memory before pressing Start.'),
            ),
        )
      }

      function effectiveCompute() {
        return data.backend?.includes('active graph')
          ? 'Metal GPU'
          : data.backend === 'CPU · selected'
            ? 'CPU set'
            : data.backend?.startsWith('CPU')
              ? 'CPU'
              : data.backend === 'Metal initialized'
                ? 'GPU detected'
                : 'To be confirmed'
      }
      const computeName = (n) => ['Original', 'CPU only', 'Metal GPU'][Number(n || 0)] || 'Unverified'
      function profileStatus() {
        const saved = cfg.profiles[model.path] || {}
        const loaded = owned && data.activePath === model.path
        const hasChoice =
          model.canSelectMetal || (model.arch === 'qwen36' && model.dense && !data.computeOverride)
        const showCache = !model.dense && model.canSelectMetal && Number(saved.compute) === 2
        const cache = Number(saved.metalCache || 0)
        return el(
          'stack',
          el(
            'split',
            el('', title(model.label), el('mono', model.id), hint(model.weight || model.path)),
            pill(loaded ? 'Loaded' : 'On disk', loaded),
          ),
          el(
            'limgrid limmetrics',
            stat4('Saved profile', hasChoice || saved.compute ? computeName(saved.compute) : 'Automatic'),
            stat4('Model RAM', saved.ram ? fmt(saved.ram) + ' GB' : 'Auto'),
            showCache
              ? stat4(
                  'Metal expert cache',
                  cache === 1 ? cacheName(saved.metalMiB) : cacheName(cache * 1024),
                )
              : stat4('Context', saved.ctx ? fmt(saved.ctx) : 'Auto'),
          ),
          loaded &&
            el(
              'split',
              strong('Active backend'),
              pill(effectiveCompute(), data.backend === 'Metal · active graph'),
            ),
          loaded &&
            Number(saved.compute || 0) !== Number(data.activeCompute || 0) &&
            hint(
              'In memory · ' +
                computeName(data.activeCompute) +
                '. Reload the model to apply the saved profile.',
            ),
          loaded &&
            data.backend === 'Metal initialized' &&
            hint('Initialized GPU. The Metal calculation is not yet confirmed.'),
          loaded &&
            data.activeCompute === 2 &&
            data.backend?.startsWith('CPU') &&
            el('warn', 'Metal required, CPU in use. Check the model format and KV slots.'),
          draft &&
            hint('The changes below are previewed. Saved values only change after saving.'),
        )
      }
      function computeSettings() {
        if (data.computeOverride && model.arch === 'qwen36')
          return el(
            'surface',
            heading(
              'chip',
              'Processing',
              'COLI_ENGINE sets an external engine. The CPU and Metal choice is managed by the external engine.',
            ),
          )
        if (model.dense && model.arch === 'qwen36')
          return el(
            'surface',
            heading(
              'chip',
              'Processing · dense model',
              'This version of Colibrì uses the CPU. The Metal graph requires routed experts.',
            ),
            el(
              'budgets',
              ...['Original', 'CPU only'].map((name, i) =>
                h(
                  'button',
                  {
                    key: name,
                    type: 'button',
                    disabled: busy,
                    'aria-pressed': Number(values.compute || 0) === i,
                    onClick: () => change({ values: { ...values, compute: i } }),
                  },
                  name,
                ),
              ),
            ),
            Number(values.compute) === 2 &&
              hint('The previous profile required Metal. Select Original or CPU Only.'),
          )
        if (!model.canSelectMetal)
          return el(
            'surface',
            heading(
              'chip',
              'Processing',
              model.arch === 'qwen36'
                ? 'Metal selection not available. Verify the version of Colibrì on macOS Apple Silicon in Installation.'
                : 'This model family handles the calculation directly. It does not expose the CPU and Metal choice.',
            ),
          )
        const ready = data.metalReady || model.metalBuild
        const result = data.metalCheck?.path === model.path ? data.metalCheck.result : null
        const multiple = Number(values['kv-slots']) > 1
        const message = {
          compatible:
            'GGUF compatible with Metal. Check the actual usage in Performance after loading.',
          cpu: 'This GGUF requires the CPU with the current engine.',
          device: 'GPU not detected during verification. Try again on your Mac.',
          unknown: 'The engine did not confirm compatibility. Check Performance after loading.',
        }[result]
        return el(
          'surface',
          heading('chip', 'Processing', 'The choice is only valid for this model.'),
          choices('Processing', 'compute', [
            [
              'Original',
              model.metalBuild === false
                ? 'The installed engine uses the CPU.'
                : 'Use the engine installed with its settings.',
            ],
            ['CPU only', 'Excludes GPU for this model.'],
            [
              'Metal GPU',
              data.forceCpu
                ? 'COLI_METAL=0 forces CPU mode.'
                : ready
                  ? 'Use the GPU if supported. Otherwise switch to the CPU.'
                  : 'First build Metal support in Installation.',
              !ready || data.forceCpu,
            ],
          ]),
          !ready &&
            el(
              'split',
              hint('The Metal copy is prepared once for all compatible profiles.'),
              btn('Go to Installation', () => navigate('Installation'), busy),
            ),
          ready &&
            (model.ggufSource
              ? el(
                  'split',
                  hint('Check the file format without generating a response.'),
                  btn('Metal compatibility check', 'checkMetal', locked),
                )
              : hint('For this format, check the actual calculation in Performance after startup.')),
          message &&
            h('div', { role: 'status', className: result === 'compatible' ? 'note' : 'warn' }, message),
          multiple &&
            Number(values.compute) === 2 &&
            el(
              'warn',
              'Metal requires only one KV slot. Set 1 in Engine Limits to avoid switching to the CPU.',
            ),
        )
      }
      function cacheSettings() {
        const arch = model.arch
        if (!['deepseek_v4', 'qwen36'].includes(arch))
          return hint('This engine directly manages the memory of the conversation.')
        const pick = (k, v) => change({ values: { ...values, [k]: v } })
        const mode = Number(values.kvMode || 0)
        return el(
          'surface',
          heading(
            'memory',
            'Conversation memory · KV',
            'The KV cache can reuse the start of the chat to speed up the next turns.',
          ),
          choices('Reuse of context', 'kvMode', [
            ['Native', 'Let Colibrì decide. Reuse may already be active.'],
            [
              'Optimized',
              arch === 'qwen36'
                ? 'Requires the reuse of the chat and keeps the compatible initial parts in RAM.'
                : 'It preserves up to four states starting from 128 tokens, even on disk.',
            ],
            [
              'Custom',
              arch === 'qwen36'
                ? 'Choose how much RAM to dedicate to the CPU archive.'
                : 'Adjusts threshold, memory status and disk saving.',
            ],
          ]),
          arch === 'qwen36' &&
            !model.dense &&
            model.canSelectMetal &&
            Number(values.compute) === 2 &&
            hint(
              'Metal manages the GPU memory separately. Increasing the CPU archive does not expand the GPU memory.',
            ),
          mode === 2 &&
            (arch === 'qwen36'
              ? number(
                  'kvStore',
                  'Prefix archive · MiB',
                  '64–4096. Auto lets Colibrì decide based on the available RAM.',
                  64,
                  4096,
                )
              : el(
                  'grid',
                  number('kvMin', 'Threshold · token', 'Auto 512', 64, 1048576),
                  number('kvCount', 'States in RAM', 'Auto 4', 1, 4),
                  field(
                    'SSD persistence',
                    select(
                      String(values.kvDisk ?? ''),
                      [
                        ['', 'Auto'],
                        ['0', 'Disabled'],
                        ['1', 'Prefixes'],
                        ['2', 'Also end prompt'],
                      ],
                      (v) => pick('kvDisk', v),
                    ),
                    'Even the end of the prompt increases the writings.',
                  ),
                )),
          fold(
            'Advanced diagnostics',
            h(
              'label',
              { className: 'switch' },
              el(
                '',
                strong('Engine KV diagnostics'),
                hint(
                  'The engine can output fragments of the chat. The plugin filters the PREFIX lines from the registry.',
                ),
              ),
              h('input', {
                type: 'checkbox',
                disabled: busy,
                checked: Number(values.kvTrace) === 1,
                onChange: (e) => pick('kvTrace', e.target.checked ? 1 : 0),
              }),
            ),
            hint(
              'Leave it off for the chat. If the KV reuse is not measured, activate it, save and restart the model. Run the KV test in Performance, then turn it off, save, and restart. The cache also works with diagnostics turned off.',
            ),
          ),
        )
      }
      function settingsFile(kind) {
        const isModel = kind === 'model',
          label = isModel ? 'model' : 'engine'
        const target = isModel ? model.label || model.id : 'Engine and Local Inference Manager'
        const packet = { op: 'settingsFile', kind, ...(isModel ? { path: model.path } : {}) }
        async function transfer(file) {
          if (locked || draft) return
          pollingAction.current = true
          send(true)
          notify('')
          fail('')
          seq.current++
          try {
            if (!file) {
              const { file: saved } = await request({ ...packet, action: 'export' })
              notify('Configuration saved in ' + saved)
              return
            }
            if (file.size > 65536) throw Error('Choose a JSON file with up to 64 KiB.')
            let doc
            try {
              doc = JSON.parse(await file.text())
            } catch {
              throw Error('Unreadable JSON file.')
            }
            const preview = await request({ ...packet, action: 'preview', doc })
            if (!preview.changes.length) {
              notify('Already identical configuration.')
              return
            }
            if (
              !window.confirm(
                'Import changes for ' +
                  target +
                  '?\n\n' +
                  preview.changes.join('\n') +
                  '\n\nThe engine will not be restarted.',
              )
            )
              return
            if (
              preview.trace &&
              !window.confirm(
                'This file enables advanced diagnostics. The engine could record fragments of the chat. Enable it and import it?',
              )
            )
              return
            await request({
              ...packet,
              action: 'import',
              doc,
              revision: preview.revision,
              confirm: true,
              trace: preview.trace,
            })
            const updated = await request()
            seq.current++
            set(updated)
            notify(
              'Imported configuration for ' +
                target +
                '. The startup parameters are valid for the next load.',
            )
          } catch (e) {
            fail(e.message)
          } finally {
            pollingAction.current = false
            send(false)
            if (alive.current) window.dispatchEvent?.(new Event('lim-refresh'))
          }
        }
        return el(
          'surface',
          el(
            'split',
            el(
              'stack',
              strong('Configuration ' + label),
              hint(
                isModel
                  ? 'Personal file of ' + target + '. Includes resources, cache, and generation.'
                  : 'Startup preferences, catalog, assistant and tools. The profiles remain separate.',
              ),
            ),
            pill('JSON · local', true),
          ),
          el(
            'row',
            btn('Export ' + label, () => transfer(), locked || draft),
            btn('Import ' + label, () => fileInput.current.click(), locked || draft),
            h('input', {
              type: 'file',
              ref: fileInput,
              hidden: true,
              style: { display: 'none' },
              accept: '.json,application/json',
              onChange: (e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) return transfer(f)
              },
            }),
          ),
          hint(
            draft
              ? 'Save or undo changes before proceeding.'
              : 'Export the saved values in Download. Before importing you will see the differences to be confirmed.',
          ),
        )
      }
      function editor() {
        if (!model || model.error)
          return el(
            'warn',
            'Model not available.',
            btn('Back to the catalog', () => navigate('Models')),
          )
        return el(
          'stack',
          el(
            'row',
            btn('← Catalog', () => navigate('Models'), busy),
          ),
          h('section', null, profileStatus()),
          computeSettings(),
          expertSettings(),
          mtpSettings(),
          cacheSettings(),
          h(
            'section',
            null,
            heading(
              'settings',
              'Model resources',
              'Leave blank to use the automatic values of Colibrì.',
            ),
            el(
              model.dense ? 'duo' : 'grid',
              number(
                'ram',
                'Model RAM · GB',
                model.dense ? 'The budget does not limit the memory of dense weights' : 'Budget for experts',
                1,
                65536,
              ),
              number(
                'ctx',
                'Context · token',
                model.maxCtx ? 'Up to ' + fmt(model.maxCtx) : 'Model window',
                1,
                model.maxCtx || 2147483647,
              ),
              !model.dense &&
                number(
                  'cap',
                  'CPU expert cache',
                  'slots per layer on the CPU. Leave blank for automatic calculation.',
                  0,
                ),
            ),
            model.dense && hint('Dense model. Expert cache does not apply.'),
            el(
              'row',
              (model.arch === 'qwen36' || !model.dense) &&
                btn(model.dense ? 'Estimated memory' : 'CPU cache estimate', 'plan', locked),
              btn('Restore entire profile', () => change({ values: {}, effort: '' }), busy),
            ),
            plan?.path === profilePath &&
              Number(plan.ram || 0) === Number(values.ram || 0) &&
              Number(plan.ctx || 0) === Number(values.ctx || 0) &&
              el(
                'note',
                'Floor · ' +
                  fmt(plan.context) +
                  ' token · ' +
                  fmt(plan.budget, 1) +
                  ' GB' +
                  (model.dense ? '' : ' · ' + fmt(plan.slots) + ' slots per layer'),
                plan.fits === false &&
                  el('warn', 'The estimated budget does not cover weights and execution memory. Swap risk.'),
                model.dense
                  ? hint('Theoretical estimate. The RAM indicated does not limit the loading of dense weights.')
                  : hint(
                      'Estimated cache ' +
                        fmt(plan.cache, 1) +
                        ' GB. The available memory changes if a model is already loaded.',
                    ),
              ),
            !model.efforts?.length &&
              hint(
                'Reasoning · ' +
                  (model.thinkingSupport === false
                    ? 'Not provided for by the template'
                    : model.thinkingSupport === true
                      ? 'Automatic, managed by the engine'
                      : 'Capacity not detected'),
              ),
            model.efforts?.length > 0 &&
              d.noThinking &&
              el(
                'note',
                model.efforts.includes('none')
                  ? 'Assistant settings request thinking off. Your saved model profile is unchanged.'
                  : 'Thinking cannot be turned off. The engine uses its default setting.',
              ),
            model.efforts?.length > 0 &&
              field(
                'Reasoning in the chat',
                select(
                  effort,
                  [
                    ['', 'Auto · model'],
                    ...model.efforts.map((k) => [
                      k,
                      {
                        none: 'Disabled',
                        minimal: 'Minimum',
                        low: 'Low',
                        medium: 'Medium',
                        high: 'High',
                        xhigh: 'Very high',
                      }[k],
                    ]),
                  ],
                  (v) => change({ effort: v }),
                ),
                'Only Local Inference Manager. The explicit choice in the request has priority.',
              ),
            fold(
              'Generation and sampling',
              el(
                'duo',
                number('ngen', 'Maximum output', 'Token for answer'),
                number('temp', 'Temperature', 'Lower = more predictable', 0, 10, 'any'),
                number(
                  'tokenTopP',
                  'Top P · token',
                  'Only Local Inference Manager · Auto if empty',
                  0.000001,
                  1,
                  'any',
                ),
                number('topk', 'Top K · experts', 'Fixed selection of experts'),
                number('topp', 'Top P · experts', 'Adaptive selection of experts', 0, 1, 'any'),
              ),
            ),
            fold(
              'Engine limits',
              el(
                'grid',
                number('kv-slots', 'KV slot', 'They cost memory', 1, model.maxSlots || 128),
                number('max-queue', 'Engine queue', 'Internal requests', 0, 10000),
                number('queue-timeout', 'Queue timeout · s', 'Internal waiting', 1, 86400),
              ),
              hint('The router needs one request at a time. These limits concern the Colibrì process.'),
            ),
            btn(
              d.selected === profilePath ? 'Default model' : 'Use as default',
              () => change({ selected: profilePath }),
              busy || d.selected === profilePath,
            ),
          ),
          settingsFile('model'),
        )
      }
      function observed(value) {
        return value === true ? 'detected' : value === false ? 'Not detected' : 'No data'
      }
      function diagnostics(r) {
        const measured = Number.isSafeInteger(r.cached) && r.cached >= 0 && r.cached <= r.input
        const seconds = (ms) => (Number.isFinite(ms) ? fmt(ms / 1000, 2) + ' s' : '—')
        const fraction = measured && r.input > 0 ? fmt((100 * r.cached) / r.input, 1) + '%' : null
        return el(
          'note',
          el(
            'split',
            strong('Context cache'),
            pill(
              measured ? (r.cached ? 'Reuse confirmed' : 'No reuse') : 'Not measured',
              measured && r.cached > 0,
            ),
          ),
          r.prefixNote && hint(r.prefixNote),
          r.stabilized && hint('Tool order preserved from the previous turn.'),
          hint(
            (r.slot != null ? 'Slot ' + (r.slot + 1) + ' di ' + r.slots + ' · ' : '') +
              (measured
                ? fmt(r.cached) +
                  ' reused tokens out of ' +
                  fmt(r.input) +
                  (fraction ? ' · ' + fraction : '') +
                  ' · ' +
                  fmt(r.input - r.cached) +
                  ' To be processed · ' +
                  (r.cacheSource || 'API')
                : 'The engine does not declare how many tokens it has reused. The waiting time is not enough to calculate them.'),
          ),
          el(
            'grid',
            stat('Engine reading', Number.isFinite(r.readSeconds) ? fmt(r.readSeconds, 2) + ' s' : '—'),
            stat('Before the text', seconds(r.beforeText)),
            stat('Generation',r.generation===0?'N/A':seconds(r.generation)),
          ),
          hint(
            'Waiting for the first text includes reading and starts from sending to the engine. Generation from the first to the last fragment of text. The dash indicates a missing measure.',
          ),
          r.frameSaved > 0 && hint('Essential summary · ' + fmt(r.frameSaved) + ' Saved characters'),
          r.retry &&
            hint(
              (r.retryCause === 'fence' ? 'Isolated delimiter' : 'No text') +
                (r.retrySampling === 'adaptive'
                  ? ' · second request with temperature 1 and Top P 1'
                  : ' · unchanged sampling'),
            ),
          r.retry &&
            hint(
              r.retry === 'exhausted'
                ? 'The model did not produce content even on the second attempt. No other automatic sending.'
                : r.retry === 'sent'
                  ? 'Second attempt after ' +
                    seconds(r.retryMs) +
                    '. Measures of the second attempt, total including both.'
                  : 'Second unsuccessful attempt. Original answer preserved.',
            ),
        )
      }
      function lastInput() {
        const r = data.lastChat
        if (!r)
          return hint(
            'Send a message in Local Inference Manager to inspect the tools sent and the reasoning returned.',
          )
        const off = ['none', 'off'].includes(r.thinking)
        return el(
          'stack',
          el(
            'note',
            el(
              'split',
              strong('Last turn · ' + r.id),
              pill(r.cancelled ? 'Interrupted' : r.failed ? 'Error' : 'Local Inference Manager'),
            ),
            el(
              'grid',
              stat('Harness tools', fmt(r.originalCount)),
              stat('Excluded from the filter', fmt(r.originalCount - r.tools)),
              stat('Sent to the engine', fmt(r.tools)),
              stat('Incoming token', fmt(r.input)),
            ),
            hint(
              'Reasoning required · ' +
                ({
                  none: 'disabled',
                  off: 'disabled',
                  auto: 'automatic',
                  on: 'active',
                  unsupported: 'Not provided for by the template',
                  unknown: 'Not detected',
                }[r.thinking] || r.thinking),
            ),
            r.initialOutput != null &&
              hint(
                'Response limit · Harness ' +
                  fmt(r.initialOutput) +
                  ' → Colibrì ' +
                  fmt(r.sentOutput) +
                  ' token',
              ),
            r.context > 0 &&
              hint(
                'Engine window ' +
                  fmt(r.context) +
                  ' · Generation roof ' +
                  fmt(r.ceiling) +
                  ' token',
              ),
            r.context > 0 &&
              r.input != null &&
              r.sentOutput != null &&
              hint(
                'Estimated space at the beginning of the response · ' +
                  fmt(
                    Math.max(
                      0,
                      Math.min(r.context - (r.initialInput ?? r.input), r.ceiling || Infinity, r.sentOutput),
                    ),
                  ) +
                  ' tokens available after the prompt',
              ),
            r.resumeStatus &&
              el(
                'note',
                strong(
                  'Continuation · ' +
                    (r.resumed || 0) +
                    ' successful out of ' +
                    (r.resumeAttempts || 0) +
                    ' attempts',
                ),
                hint(
                  {
                    done: 'Answer completed.',
                    space: 'Not enough context for another continuation.',
                    usage: 'Token count not available or inconsistent.',
                    size: 'The response is empty or too long to continue safely.',
                    limit: 'Both automatic continuations have been used.',
                    repeat: 'Continuation stopped because the response was empty or repeated previous text.',
                    error: 'Continuation interrupted. The text received so far remains visible.',
                  }[r.resumeStatus],
                ),
                r.resumed > 0 &&
                  hint(
                    'Continuation token · ' +
                      fmt(r.resumeInput) +
                      ' Additional input · ' +
                      fmt(r.resumeOutput) +
                      ' Generated, included in the total output',
                  ),
                r.partialResume && hint('Last partial segment, incomplete count.'),
              ),
            diagnostics(r),
            r.selectionsRemoved > 0 && hint('Model change notices excluded · ' + fmt(r.selectionsRemoved)),
            r.runtimeSaved > 0 &&
              hint('Work folder · ' + fmt(r.runtimeSaved) + ' Technical characters saved'),
            r.savedChars > 0 &&
              hint('Tool descriptions · ' + fmt(r.savedChars) + ' Saved characters'),
            r.autoCompact &&
              hint(
                r.compacted
                  ? 'Context summarized by server · ' + fmt(r.compacted) + ' messages'
                  : 'Automatic compaction available',
              ),
            r.finish === 'length' &&
              el(
                'warn',
                r.resumeStatus === 'space'
                  ? 'Incomplete answer. The context is almost full. For a long text you can increase the context in the profile if memory allows it.'
                  : 'Incomplete answer. Resume from the last valid line. Check Maximum Output and limits set in Harness.',
              ),
            r.trimmed && hint('Computer Use reminder excluded from sending'),
            r.prefetchMs != null &&
              hint(
                'Change started before sending · ' +
                  fmt(r.prefetchMs / 1000, 2) +
                  ' Early loading s',
              ),
            thinkingResult(r),
            r.tail != null && hint('From the last text to the closing · ' + fmt(r.tail / 1000, 2) + ' s'),
            r.finish &&
              hint(
                'End · ' +
                  ({
                    stop: 'completed',
                    length: 'limite di token raggiunto',
                    tool_calls: 'Tool request',
                    function_call: 'Function request',
                    content_filter: 'Content filter',
                  }[r.finish] || r.finish) +
                  (r.boundary ? ' · stop at the end of the requested message' : ''),
              ),
            hint(
              'First text ' +
                fmt(r.firstText == null ? null : r.firstText / 1000, 2) +
                ' S · Total ' +
                fmt(r.total / 1000, 2) +
                ' s · ' +
                fmt(r.output) +
                ' Outgoing token',
            ),
          ),
          hint(
            'The detection considers the events returned by the server. Output tokens may include undisplayed tokens.',
          ),
          off &&
            r.reasoning &&
            el(
              'warn',
              'The model returned reasoning even if disabled. Some models can do this when tools are present.',
            ),
        )
      }
      const strategies = { local: 'Local', auto: 'Automatic', native: 'Native' }
      function memoryPanel() {
        const rows = mode?.compactions || [],
          last = rows[0]
        const calls = (r) =>
          r.calls == null
            ? 'Undetected calls'
            : r.calls === 1
              ? '1 call to the model'
              : r.calls + ' Calls to the model'
        return h(
          'section',
          null,
          el('split', title('Compaction'), pill(strategies[cfg.strategy] || 'Local')),
          !last
            ? hint('No recorded compaction. Short chats do not require a summary.')
            : el(
                'stack',
                el('split', strong(last.method + ' · ' + last.status), hint(last.model)),
                el(
                  'grid',
                  stat('Before', fmt(last.before)),
                  stat('After · proposal', fmt(last.after)),
                  stat(
                    'Released',
                    last.status === 'Applied' && last.before > 0 && last.after != null
                      ? fmt(Math.max(0, last.before - last.after)) +
                          ' · ' +
                          fmt(Math.max(0, 100 - (100 * last.after) / last.before), 1) +
                          '%'
                      : '—',
                  ),
                ),
                hint(
                  [last.ms + ' ms', calls(last), last.integrity, last.cap && 'Budget ' + last.cap]
                    .filter(Boolean)
                    .join(' · '),
                ),
                last.ptcRemoved > 0 && hint('Computer Use reminder excluded · ' + last.ptcRemoved),
                hint(
                  'Estimated tokens for the history segment selected by Harness. The savings appear only after confirmation.',
                ),
                ...rows
                  .slice(1)
                  .map((r) =>
                    el(
                      'split',
                      strong(r.method + ' · ' + r.status),
                      hint(r.model + ' · ' + r.ms + ' ms · ' + calls(r)),
                    ),
                  ),
              ),
        )
      }
      function assistant() {
        const groups = [
          ['read', 'Read file'],
          ['write', 'Write file'],
          ['edit', 'Edit file'],
          ['search', 'Research in the project'],
          ['terminal', 'Terminal'],
          ['computer', 'Computer Use'],
          ['composio', 'Composio'],
          ['codex', 'Codex'],
        ]
        const preset = (on, fast = false) =>
          change({
            ...(fast
              ? {
                  noThinking: true,
                  compactRuntime: true,
                  cacheAffinity: true,
                  leanTools: true,
                  continuity: true,
                }
              : {}),
            tools: Object.fromEntries(groups.map(([key], i) => [key, on && i < 3])),
          })
        return h(
          'section',
          null,
          el(
            'split',
            title('Local Inference Manager'),
            pill(Object.values(d.tools).filter(Boolean).length + ' Active groups'),
          ),
          hint(
            'Choose which tools to offer the model. Fewer tools reduce the instructions to read. For a poem just just chat and then ↓ Save below the answer.',
          ),
          el(
            'row',
            btn('Quick chat', () => preset(false, true), busy, 'primary'),
            btn('Chat only', () => preset(false), busy),
            btn('Essential files', () => preset(true), busy),
          ),
          hint(
            'Quick Chat disables tools, requires disabled reasoning, and enables light context, continuity, stable slot, and compact descriptions. Only chat and essential files only modify the tools. The history remains intact. To start again with less text open a new chat.',
          ),
          el(
            'stack',
            el(
              'split',
              strong('Compaction of the history'),
              pill('Active · ' + (strategies[cfg.strategy] || 'Local')),
            ),
            el(
              'row',
              ...Object.entries(strategies).map(([key, label]) =>
                btn(
                  label,
                  () => change({ strategy: key }),
                  busy,
                  (d.strategy || 'local') === key ? 'primary' : '',
                ),
              ),
            ),
            hint(
              d.strategy === 'auto'
                ? 'First test locally. If necessary, the model summarizes the prose with an adaptive limit.'
                : d.strategy === 'native'
                  ? 'Harness manages the summary. With Continuity, the server can also compact the chat.'
                  : 'JavaScript reduces the history in the plugin, without additional processes. The model continues to respond to the chat. If the savings are insufficient, keep the history and report the limit.',
            ),
            hint(
              'Only for compaction. Press Save to confirm and verify the results in Performance.',
            ),
          ),
          toggle(
            'Disable reasoning on compatible models',
            'In Local Inference Manager, compatible profiles prevail. Explicit request options have priority. Turn off this switch to return to profiles.',
            'noThinking',
          ),
          toggle(
            'Continuity of the chat',
            'In Local Inference Manager, reserve space for longer replies. Only Native mode allows automatic compaction on compatible servers.',
            'continuity',
          ),
          toggle(
            'Dynamic budget',
            'With Continuity, up to 75% of the context for the first automatic response, within 8192 tokens. Colibrì limits the text to the available space. Deactivate to return to the middle.',
            'dynamicBudget',
          ),
          toggle(
            'Continue automatically',
            'With Continuity, up to two times per text interrupted by the token limit. Use the same model and slot. Requires free space and automatic limits, with no tools or ongoing reasoning.',
            'autoContinue',
          ),
          toggle(
            'Essential summary',
            'It only shorts the verified frame of the new local summaries. Keeps the original content and timeline in Harness.',
            'essential',
          ),
          toggle(
            'Light context',
            'Reduces the Harness reminder to the work path only and puts the question for last. Preserves conversation and project instructions.',
            'compactRuntime',
          ),
          toggle(
            'Hide model change alerts',
            'Excludes verified Harness alerts from the prompt. Questions and answers remain in the chat.',
            'compactSelections',
          ),
          toggle(
            'Recover empty answers',
            'With Active Continuity, it repeats the same request once if the model returns only spaces, no text, or an isolated delimiter. Without active tools.',
            'retryFence',
          ),
          toggle(
            'Adaptive sampling to the second attempt',
            'For a single retry with automatic settings, LIM sets temperature and top P to 1. Your saved profile stays unchanged.',
            'adaptiveRetry',
          ),
          lastInput(),
          title('Cache and speed'),
          toggle(
            'Keep the chat slot',
            'If the engine has multiple KV slots, assign a stable slot for conversation. With a slot the reuse is automatic. It does not increase the reserved RAM.',
            'cacheAffinity',
          ),
          hint(
            'Manual titles. After the first message, double-click "Untitled" in the Harness sidebar to rename the chat.',
          ),
          toggle(
            'Compact tool descriptions',
            'Reduces recognized file descriptions, search, and terminal. Maintains permissions, parameters and safety instructions.',
            'leanTools',
          ),
          el('duo', ...groups.map(([k, label]) => toggle(label, null, k, true))),
          hint(
            'Extensions require installation and can use external services. After saving, open a new conversation for a clean comparison.',
          ),
          (!mode || mode.warning) &&
            el('warn', mode?.warning || 'Filter not available on this version of Harness.'),
          hint(
            'The final filter operates before sending to the engine. With active tools Inkling can still reason to choose which one to use.',
          ),
        )
      }

      function expertComparison() {
        const r =
            data.expertReport?.active || data.expertReport?.restoreFailed || data.expertReport?.id === data.id
              ? data.expertReport
              : null,
          a = data.expertAllocation
        const eligible = owned && current?.canSelectMetal && !current.dense && current.arch === 'qwen36'
        if (!eligible && !r && !a) return null
        const enabled = eligible && a && data.activeCompute === 2 && !data.expertOverride && !data.pending
        const compare = () => {
          if (
            window.confirm(
              'Start the comparison ' +
                { quick: 'quick', complete: 'full', deep: 'in-depth' }[level] +
                ' With local synthetic requests? The model will be reloaded multiple times. The local chat will be busy for a few minutes and the KV cache will be emptied. At the end or after the cancellation, the initial profile will be reloaded.',
            )
          )
            return act('compareExperts', { modelId: data.id, confirm: true, level })
        }
        const rows = r?.rows || []
        const best = (k) => Math.min(...rows.map((row) => row[k].ms))
        const metric = (row, key) =>
          el(
            key,
            fmt(row[key].ms / 1000, 2) + ' s',
            el('meter', h('div', { style: { width: (100 * best(key)) / row[key].ms + '%' } })),
          )
        return el(
          'surface',
          heading(
            'pulse',
            'Metal expert cache',
            'Compare the time for a short answer and a longer one.',
          ),
          a &&
            el(
              'tiles',
              stat(
                'Request',
                r?.active && r.mib != null && r.step !== 'Profile restoration'
                  ? cacheName(r.mib)
                  : data.expertOverride
                    ? 'External'
                    : cacheName(data.expertRequested || 0),
              ),
              stat('Allocated', fmt(a.bytes / 2 ** 20, 1) + ' MiB'),
              stat('Active slots', fmt(a.slots)),
            ),
          enabled &&
            !r?.active &&
            el(
              'stack',
              el(
                'budgets',
                ...Object.entries({ quick: 'Quick', complete: 'Full', deep: 'In-depth' }).map(
                  ([id, name]) =>
                    h(
                      'button',
                      {
                        key: id,
                        type: 'button',
                        'aria-pressed': level === id,
                        disabled: locked,
                        onClick: () => setLevel(id),
                      },
                      name,
                    ),
                ),
              ),
              hint(
                {
                  quick: 'A series · 64 and 192 tokens. First indication.',
                  complete: '3 alternate series · 64 and 512 tokens. Median for daily use.',
                  deep: '5 alternate series · 64 and 1,024 tokens. It can take tens of minutes.',
                }[level],
              ),
            ),
          !r?.active &&
            eligible &&
            (!enabled
              ? hint(
                  data.expertOverride
                    ? 'The system budget prevents comparison.'
                    : data.pending
                      ? 'Restart to apply changes before testing.'
                      : data.activeCompute !== 2
                        ? effectiveCompute()==='Metal GPU'?'Metal is active. The comparison requires the explicit Metal GPU profile to vary the cache. Save it and reload the model.':'To compare the caches choose Metal GPU in the profile and reload.'
                        : 'Comparison available when the engine confirms the Metal graph and the allocated slots.',
                )
              : el(
                  'split',
                  hint(
                    'Native and sizes supported up to 4 GiB, plus the active custom value. Suggestions remain optional.',
                  ),
                  btn('Compare Metal cache', compare, locked || draft, 'primary'),
                )),
          r &&
            el(
              'stack',
              el(
                'split',
                strong(r.label),
                pill(
                  r.active
                    ? fmt(r.done ?? rows.length) + ' / ' + fmt(r.total ?? r.options.length)
                    : r.restoreFailed
                      ? 'Restart required'
                      : r.interrupted
                        ? 'Interrupted'
                        : 'Completed',
                  r.restored,
                ),
              ),
              r.active &&
                el(
                  'meter',
                  h('div', {
                    style: { width: (100 * (r.done ?? rows.length)) / (r.total ?? r.options.length) + '%' },
                  }),
                ),
              rows.length > 0 &&
                el(
                  'expertRows',
                  el(
                    'expertLine',
                    ...['Cache', '64 tokens', fmt(r.tokens || 192) + ' token', 'Slot'].map((label) =>
                      el('', hint(label)),
                    ),
                  ),
                  ...rows.map((row) =>
                    el(
                      'expertLine',
                      el('', strong(cacheName(row.mib))),
                      metric(row, 'short'),
                      metric(row, 'long'),
                      el('', fmt(row.slots)),
                    ),
                  ),
                ),
              rows.length > 0 &&
                hint(
                  (r.rounds > 1 ? 'Medians · ' + r.rounds + ' Expected series. ' : '') +
                    'Total time excluding start-up and warm-up. The longest bar indicates the fastest response in each column.',
                ),
              r.advice &&
                (r.advice.uncertain
                  ? el('note', 'Different answers or conditions. Repeat the test before choosing.')
                  : el(
                      'note',
                      strong('Suggestion for this model'),
                      el(
                        'duo',
                        stat('Short answers', cacheName(r.advice.short)),
                        stat('Long code', cacheName(r.advice.long)),
                      ),
                      hint(
                        r.rounds > 1
                          ? 'Medians on ' +
                              r.rounds +
                              ' Series. In similar times we prefer the smaller cache.'
                          : 'A series. Confirm the result with the full test.',
                      ),
                    )),
              r.strategies
                ? el(
                    'stack',
                    strong('Choose your priority'),
                    el(
                      'tiles',
                      stat('Resource saving', cacheName(r.strategies.eco)),
                      stat('Balanced', cacheName(r.strategies.balanced)),
                      stat('Maximum performance', cacheName(r.strategies.fast)),
                    ),
                    hint(
                      'From the left, less memory and readings, mixed use, speed on the code. No automatic editing.',
                    ),
                  )
                : r.advice &&
                    !r.advice.uncertain &&
                    hint('Measures of incomplete resources. Only the times are available.'),
              rows.length > 0 &&
                fold(
                  'Speed, CPU and disk',
                  ...rows.map((row) =>
                    el(
                      'stack',
                      strong(cacheName(row.mib) + ' · ' + fmt(row.bytes / 2 ** 20, 1) + ' MiB allocated'),
                      ...['short', 'long'].map((k) =>
                        hint(
                          (k === 'short' ? '64' : fmt(r.tokens || 192)) +
                            ' Token · First text ' +
                            fmt(row[k].first / 1000, 2) +
                            ' s · ' +
                            fmt(row[k].rate, 1) +
                            ' token/s · CPU ' +
                            fmt(row[k].cpu) +
                            '% · Readings ' +
                            fmt(row[k].readMB) +
                            ' MB · Mac Devices ' +
                            fmt(row[k].deviceMB) +
                            ' MB',
                        ),
                      ),
                      hint(
                        'Footprint at the end of the request · ' +
                          (r.rounds > 1 ? 'Median of the maximum · ' : 'Maximum · ') +
                          fmt(row.footprint, 2) +
                          ' GiB',
                      ),
                    ),
                  ),
                ),
              r.restored && hint('Initial profile reloaded after the test. No preferences changed.'),
            ),
        )
      }
      function tunePanel() {
        const r = data.tuning
        const show = r && (r.active || r.id === data.id || (!owned && (r.paused || r.restoreFailed)))
        const names = { eco: 'Savings', balanced: 'Balanced', fast: 'Performance' }
        const describe = (x) =>
          [
            x.name,
            x.backend,
            x.allocated ? fmt(x.allocated / 1048576, 0) + ' MiB' : '',
            x.mtp ? 'MTP confirmed' : x.p.mtpMode === 2 ? 'MTP off' : '',
          ]
            .filter(Boolean)
            .join(' · ')
        async function saveChoice(strategy) {
          if (locked || draft) return
          send(true)
          fail('')
          notify('')
          try {
            const { file } = await request({ op: 'settingsFile', action: 'suggestion', strategy })
            notify('Profile exported to ' + file)
          } catch (err) {
            fail(err.message)
          } finally {
            send(false)
          }
        }
        return el(
          'surface',
          el(
            'split',
            heading(
              'pulse',
              'General test',
              'Local Inference Manager ' + (current?.label || 'Load a model'),
            ),
            btn(
              'Start general test',
              () => {
                if (
                  window.confirm(
                    'Compare compatible configurations? The local test can take several minutes. It performs synthetic requests without tools and can reload the model multiple times. The chat cache is replaced. The saved profile remains unchanged. If the memory is under pressure, the engine can remain stationary.',
                  )
                )
                  return act('tune', { confirm: true, modelId: data.id })
              },
              locked || !!draft || !owned || !!data.pending,
              'primary',
            ),
          ),
          hint(
            'Context, KV memory, short response and code. CPU, Metal, expert cache and MTP only where supported. An indicative series. No automatic application.',
          ),
          show &&
            el(
              'stack',
              el(
                'grid',
                stat('Context · token', fmt(r.context)),
                stat('Response limit', fmt(r.limit)),
                stat('Tests', r.rows.length + ' / ' + r.total),
              ),
              r.kv &&
                fold(
                  'Conversation memory',
                  ...r.kv.map((k) =>
                    hint(
                      k.name +
                        ' · ' +
                        k.result +
                        ' · first event ' +
                        fmt(k.first, 2) +
                        ' s · KV ' +
                        (Number.isInteger(k.cached) ? fmt(k.cached) + ' / ' + fmt(k.input) : 'Not measured'),
                    ),
                  ),
                ),
              r.kvError && hint('KV test not concluded.'),
              r.tokens &&
                hint(
                  'Short · ' +
                    r.tokens[0] +
                    ' Token. Code · ' +
                    r.tokens[1] +
                    ' Token. Start times excluded.',
                ),
              r.interrupted && hint('Test interrupted.'),
              (r.paused || r.restoreFailed) &&
                el('warn', 'Engine stopped. Check memory before restarting.'),
              r.restored && hint('Starting profile reloaded.'),
              r.noResult && el('warn', 'No comparable measure. Check the details.'),
              r.choices &&
                r.rows.length - (r.excluded || 0) === 1 &&
                hint('Only one valid configuration. No comparative advantage verified.'),
              r.partial && hint('Incomplete telemetry. The available time and memory are used.'),
              r.excluded > 0 && hint('Tests excluded by error or different results · ' + r.excluded),
              !r.active &&
                r.choices &&
                el(
                  'stack',
                  strong('Profiles for this model'),
                  hint(
                    'If the differences are minimal, the profiles may coincide. Import JSON from Templates → Profile.',
                  ),
                  ...Object.entries(names).map(([k, label]) => {
                    const x = r.choices[k]
                    if (!x) return hint(label + ' · unmeasured memory')
                    return el(
                      'note',
                      el(
                        'split',
                        strong(label),
                        btn('Export ' + label, () => saveChoice(k), locked || !!draft),
                      ),
                      hint(describe(x)),
                      hint(
                        'Short ' +
                          fmt(x.short.ms / 1000, 2) +
                          ' S · Code ' +
                          fmt(x.long.rate, 1) +
                          ' token/s · ' +
                          fmt(x.footprint, 2) +
                          ' GiB',
                      ),
                    )
                  }),
                ),
              r.rows.length > 0 &&
                fold(
                  'Details of the tests',
                  ...r.rows.map((x) =>
                    el(
                      'note',
                      strong(describe(x)),
                      x.error
                        ? hint(x.error)
                        : el(
                            'stack',
                            hint(
                              'Short ' +
                                fmt(x.short.ms / 1000, 2) +
                                ' S · Code ' +
                                fmt(x.long.ms / 1000, 2) +
                                ' s · ' +
                                fmt(x.long.rate, 1) +
                                ' token/s',
                            ),
                            hint(
                              'Code · CPU ' +
                                fmt(x.long.cpu) +
                                '% · Process ' +
                                fmt(x.long.readMB) +
                                ' MB · Devices ' +
                                fmt(x.long.deviceMB) +
                                ' MB',
                            ),
                            x.mtp && hint('Last acceptance · ' + x.mtp.accepted + ' / ' + x.mtp.drafts),
                          ),
                    ),
                  ),
                ),
            ),
        )
      }
      function performancePage() {
        const rows = mode?.recent || []
        const chat = data.lastChat
        const peak = Math.max(1, ...rows.map((r) => r.ms || 0))
        const last = !data.kvReset && owned && chat?.id === data.id && data.id ? chat : null
        const ratio =
          last?.input > 0 &&
          Number.isSafeInteger(last.cached) &&
          last.cached >= 0 &&
          last.cached <= last.input
            ? (100 * last.cached) / last.input
            : null
        const effective = effectiveCompute()
        return el(
          'stack',
          h(
            'section',
            null,
            el(
              'split',
              heading(
                'pulse',
                'Model performance',
                current?.label || 'Load a model to see the measurements.',
              ),
              pill(owned ? 'Loaded' : 'Waiting', owned),
            ),
            el(
              'tiles',
              stat('Compute profile', owned ? data.activeCompute?computeName(data.activeCompute):'Original · engine default' : '—'),
              stat('Active backend', owned ? effective : '—'),
              stat(
                'Required KV cache',
                owned ? ['Native', 'Optimized', 'Custom'][data.activeKV || 0] : '—',
              ),
              stat('CPU · %', fmt(resources.cpu ?? m.cpu)),
              stat('Footprint · GiB', fmt(resources.footprint, 2)),
              stat('RSS · GiB', fmt(resources.rss, 2)),
              stat('Mac swap · GiB', fmt(resources.swap, 2)),
              stat('Mac pressure', { 1: 'Normal', 2: 'High', 4: 'Critical' }[resources.pressure] || '—'),
              stat('Disk readings · MB/s', fmt(resources.readRate, 1)),
            ),
            owned &&
              data.activeCompute === 2 &&
              effective === 'CPU' &&
              el(
                'warn',
                'The model is using the CPU. Check the compatibility of the GGUF and the KV slot number in the profile.',
              ),
            owned &&
              effective === 'GPU detected' &&
              hint('Initialized device. The calculation on the GPU is still to be confirmed.'),
            el(
              'split',
              strong('Context reuse · last model turn'),
              pill(
                ratio === null
                  ? 'Not measured'
                  : (ratio === 0 ? 'No reuse · ' : 'Reuse confirmed · ') + fmt(ratio, 1) + '%',
                ratio !== null && ratio > 0,
              ),
            ),
            efficiency46(last,'colibri'),
            last && usageGrid(last.input, last.output, last.cached, last.firstText, last.tools),
            phaseTimes(last),
            tokenParts(last),
            last?.prefixNote && hint(last.prefixNote),
            ratio !== null
              ? el(
                  '',
                  el('meter', h('div', { style: { width: ratio + '%' } })),
                  hint(fmt(last.cached) + ' reused tokens out of ' + fmt(last.input) + ' input tokens'),
                )
              : hint(
                  data.kvReset ||
                    (!last
                      ? 'Waiting for a turn in Local Inference Manager.'
                      : 'The engine did not declare the recovered tokens. The cache can work even with diagnostics turned off.'),
                ),
            hint(
              '100% of CPU is equivalent to one core. RAM indicates the footprint of the processes. The engine communicates if it uses Metal, without indicating the GPU percentage.',
            ),
          ),
          tunePanel(),
          mtpPerformance(),
          expertComparison(),
          memoryPanel(),
          h(
            'section',
            null,
            el('split', title(hardware.chip), pill(hardware.memory + ' GiB')),
            !current?.dense &&
              el(
                'grid',
                stat('Total experts', fmt(tierTotal)),
                stat('Experts in RAM', fmt(m.tierRam)),
                stat('On disk', fmt(m.tierDisk)),
              ),
            !current?.dense &&
              diskShare !== null &&
              el(
                'stack',
                el('meter', h('div', { style: { width: 100 - diskShare + '%', background: 'var(--mint)' } })),
                hint(
                  'In RAM ' +
                    fmt(100 - diskShare, 1) +
                    '% · On disk ' +
                    fmt(diskShare, 1) +
                    '% of CPU and disk experts. The bar indicates the share in RAM.',
                ),
              ),
            owned &&
              el(
                'stack',
                el(
                  'split',
                  strong('Engine memory'),
                  pill('Pressure Mac · ' + (pressure || '—'), resources.pressure === 1),
                ),
                el(
                  'grid',
                  stat('Footprint · GiB', fmt(resources.footprint, 2)),
                  stat('Resident · GiB', fmt(resources.rss ?? m.ram, 2)),
                  stat('Compressed · GiB', fmt(resources.compressed, 2)),
                ),
                hint(
                  'Resident footprint and memory of the process group. Compressed memory of the main process, updated every 20 s. The values overlap.',
                ),
                resources.pressure >= 2 &&
                  el(
                    'warn',
                    resources.pressure === 4
                      ? 'Critical pressure. Reduce your RAM budget or close heavy apps.'
                      : 'High pressure. Avoid increasing the RAM budget.',
                  ),
                strong('SSD reads / disk'),
                el(
                  'grid',
                  stat('Mac swap · GiB', fmt(resources.swap, 2)),
                  stat('Variation · MiB', fmt(resources.swapDelta, 1)),
                  stat('Interval · s', fmt(resources.interval, 1)),
                ),
                el(
                  'grid',
                  stat('Processes · MB', fmt(resources.readMB, 1)),
                  stat('Devices · MB', fmt(resources.deviceMB, 1)),
                  stat('macOS file cache', 'Not measurable'),
                ),
                hint(
                  'Last valid interval. The swap is all about the Mac. Process readings can include other files. Do not add the two counters.',
                ),
                hint(
                  'Mac devices includes all apps and drives seen by drivers. The share served by the macOS cache is not measurable by difference.',
                ),
                el(
                  'grid',
                  stat('Engine · MB/s', fmt(resources.readRate, 1)),
                  stat('Mac Devices · MB/s', fmt(resources.deviceRate, 1)),
                  stat('Observed peak · MB/s', fmt(resources.peak, 1)),
                  stat('Readings · GB', fmt(resources.reads, 2)),
                ),
                hint(
                  'Readings attributed by macOS to engine processes, including files other than weights. Total active processes. Average speed between two samples, peak observed with the panel open.',
                ),
                hint(
                  resources.time
                    ? 'Last sample · ' +
                        new Date(resources.time).toLocaleTimeString('en-US') +
                        ' · A dash indicates an unavailable data.'
                    : 'Waiting for macOS counters. The speed requires two samples.',
                ),
              ),

            hint(
              'Completed requests ' +
                fmt(m.completed) +
                ' · Cancelled ' +
                fmt(m.cancelled) +
                ' · Errors ' +
                fmt(m.failed) +
                ' · Start ' +
                fmt(data.duration / 1000, 2) +
                ' s',
            ),
            chat &&
              hint(
                'Last sent Local Inference Manager · ' +
                  chat.id +
                  ' · ' +
                  fmt(chat.ms / 1000, 2) +
                  ' S in addition to loading' +
                  (chat.cancelled ? ' · interrupted' : ''),
              ),
            chat && diagnostics(chat),
            chat &&
              hint(
                'Preparing ' +
                  fmt(chat.prepare, 2) +
                  ' ms · Queue ' +
                  fmt(chat.wait, 1) +
                  ' Ms · Change and verification ' +
                  fmt(chat.load, 1) +
                  ' Ms · Headers from the engine ' +
                  fmt(chat.headers, 1) +
                  ' ms',
              ),
          ),
          h(
            'section',
            null,
            el(
              'split',
              title('Local benchmark'),
              btn('Optimize for this Mac', 'optimize', locked || !owned || data.pending, 'primary'),
            ),
            hint(
              'Three tests on the model in memory. We measure response, reading and call to a simulated tool. Please wait before using the chat. The results are only indicative and do not change the settings.',
            ),
            el('row', btn('KV cache test', 'kvTest', locked || !owned || data.pending)),
            hint(
              'Four synthetic requests to the active model, without tools. The test simulates a local summary and can replace the chat cache. No changes to the history.',
            ),
            !data.tuning?.active &&
              bench?.step &&
              el('row', strong(bench.step + '…'), btn('Interrupt test', cancel)),
            ...(bench?.rows || []).map((r) =>
              el(
                'note',
                el('split', strong(r.name), r.result),
                bench.kv &&
                  hint(
                    Number.isInteger(r.cached)
                      ? 'KV · ' +
                          fmt(r.cached) +
                          ' / ' +
                          fmt(r.input) +
                          ' Reused tokens · ' +
                          r.cacheSource
                      : 'Unmeasured KV reuse',
                  ),
                hint(
                  'First event ' +
                    fmt(r.first, 2) +
                    ' S · Total ' +
                    fmt(r.total, 2) +
                    ' s · ' +
                    fmt(r.input) +
                    ' in / ' +
                    fmt(r.output) +
                    ' out · ' +
                    fmt(r.rate, 1) +
                    ' Average token/s, reading included',
                ),
              ),
            ),
            advice &&
              el(
                'stack',
                el('split', strong('Profile comparison'), pill('Reading only')),
                hint(current?.label || bench?.id),
                el(
                  'duo',
                  el(
                    'note',
                    strong('In use'),
                    stat('Context', fmt(advice.active) + ' token'),
                    stat('RAM', advice.profile.ram ? fmt(advice.profile.ram) + ' GB' : 'Auto'),
                    !current?.dense &&
                      stat(
                        'CPU expert cache',
                        advice.profile.cap == null ? 'Auto' : fmt(advice.profile.cap) + ' slots per layer',
                      ),
                  ),
                  el(
                    'note',
                    strong('Tip'),
                    stat('Context', fmt(advice.context) + ' token'),
                    stat(
                      'RAM',
                      advice.plan?.fits
                        ? advice.profile.ram
                          ? 'Keep ' + fmt(advice.profile.ram) + ' GB'
                          : 'Auto · ≈ ' + fmt(advice.plan.budget, 1) + ' GB'
                        : 'Estimate not available',
                    ),
                    !current?.dense &&
                      stat(
                        'CPU expert cache',
                        advice.plan?.fits && advice.plan.slots > 0
                          ? 'Auto · ' + fmt(advice.plan.slots) + ' slots per layer'
                          : 'Estimate not available',
                      ),
                  ),
                ),
                advice.speed > 0 &&
                  hint(
                    'Estimated reading · ' +
                      fmt(advice.speed, 1) +
                      ' Token/s. The suggested context does not exceed the tested window.',
                  ),
                !current?.dense &&
                  advice.plan?.fits &&
                  advice.plan.slots > 0 &&
                  hint(
                    'Estimated cache for the indicated budget · ' +
                      fmt(advice.plan.cache, 1) +
                      ' GB. The available memory is affected by the loaded models.',
                  ),
                advice.plan?.fits === false &&
                  hint(
                    'The estimated budget does not cover the model and execution memory. Recalculate with less busy system.',
                  ),
                hint(
                  'The test measures the active profile. The suggestions do not change the fields or the engine. To apply them, enter the values by hand in Models → Profile.',
                ),
              ),
          ),
          h(
            'section',
            null,
            el('split', title('Latest requests'), hint('colibri-local · up to 8 steps')),
            !rows.length && hint('The measurements will appear after a response from Harness.'),
            ...rows.map((r) =>
              el(
                'stack',
                el(
                  '',
                  el(
                    'split',
                    strong(r.model),
                    hint(
                      new Date(r.time).toLocaleTimeString('en-US') +
                        ' · ' +
                        r.status +
                        ' · ' +
                        fmt(r.ms / 1000, 2) +
                        ' s',
                    ),
                  ),
                  el('meter', h('div', { style: { width: ((r.ms || 0) / peak) * 100 + '%' } })),
                  hint(
                    fmt(r.input) +
                      ' input · ' +
                      fmt(r.output) +
                      ' output · ' +
                      (Number.isInteger(r.received)
                        ? 'Tools · ' +
                          fmt(r.received) +
                          ' received · ' +
                          fmt(r.filtered) +
                          ' filtered · ' +
                          fmt(r.sent) +
                          ' sent'
                        : 'Reported by Harness · ' + fmt(r.count) + ' · Sent count unavailable') +
                      ' · First event ' +
                      fmt(r.first == null ? null : r.first / 1000, 2) +
                      ' s · Tools ' +
                      fmt(r.toolMs) +
                      ' ms',
                  ),
                  hint(
                    'First text ' +
                      fmt(r.firstText == null ? null : r.firstText / 1000, 2) +
                      ' S · Reasoning ' +
                      observed(r.reasoning),
                  ),
                  (r.cacheRead != null || r.cacheWrite != null) &&
                    hint('Cache reading ' + fmt(r.cacheRead) + ' · writing ' + fmt(r.cacheWrite)),
                ),
              ),
            ),
          ),
        )
      }

      function acceleration() {
        const engines = valid.filter((m) => m.canSelectMetal)
        const installed = data.metalReady
        const hasCopies = data.metal?.copies > 0
        const native = engines.some((m) => m.metalBuild)
        const canBuild = engines.some((m) => !m.metalBuild)
        const profiles = Object.values(cfg.profiles).filter((p) => p.compute === 2).length
        if (!engines.length && !hasCopies) return null
        function confirmBuild() {
          if (
            window.confirm(
              'Prepare a private copy of the qwen36 engine with make? Proceed only if the local sources of Colibrì are reliable. The original engine and profiles remain unchanged.',
            )
          )
            return act('buildMetal', { confirm: true })
        }
        function confirmRemove() {
          if (
            window.confirm(
              'Remove the Metal copies of the plugin and return the Metal GPU profiles to the original engine? The models, the original engine and the other parameters remain intact.',
            )
          )
            return act('removeMetal', { confirm: true })
        }
        return h(
          'section',
          null,
          el(
            'split',
            heading(
              'chip',
              'Apple Metal GPU Acceleration',
              'Only one preparation for models that use the qwen36 engine.',
            ),
            pill(
              native
                ? 'Integrated into the engine'
                : installed
                  ? 'Ready copy'
                  : hasCopies
                    ? 'To be updated'
                    : 'To be prepared',
              native || installed,
            ),
          ),
          el(
            'tiles',
            stat(
              'Original engine',
              native ? 'Built-in Metal' : engines.length ? 'Unchanged' : 'Not detected',
            ),
            stat('Disk space', hasCopies ? fmt(data.metal.bytes / 1048576, 1) + ' MiB' : 'None'),
            stat('Profiles with GPU choice', fmt(profiles)),
          ),
          canBuild &&
            (!installed
              ? el(
                  'split',
                  hint(
                    'The plugin compiles a separate copy on the Mac. Requires local sources, Xcode and libomp tools.',
                  ),
                  btn(
                    hasCopies ? 'Update Metal' : 'Prepare Metal',
                    confirmBuild,
                    locked || draft,
                    'primary',
                  ),
                )
              : hint(
                  'The copy is shared. Recompile only after changes to the sources or to repair the copy.',
                )),
          (installed || native) &&
            el(
              'split',
              hint(
                'To activate the GPU open a profile, choose Metal GPU and save. To go back choose Original.',
              ),
              btn('Go to the models', () => navigate('Models'), busy),
            ),
          hasCopies &&
            fold(
              'Metal Maintenance',
              hint(
                'Remove the copy brings all Metal GPU profiles back to Original. Weights and other settings remain unchanged.',
              ),
              owned && el('note', 'Unload the model in Service before removing this build.'),
              el(
                'row',
                installed && canBuild && btn('Recompile Metal', confirmBuild, locked || draft),
                btn('Remove Metal copy', confirmRemove, locked || draft || owned, 'danger'),
              ),
            ),
        )
      }
      function service() {
        return el(
          'stack',
          groupSettings(
            'Connection and synchronization',
            el(
              'split',
              title('Local router'),
              pill(data.routing ? 'Online router' : 'Router stopped', data.routing),
            ),
            el('mono', 'http://127.0.0.1:8000/v1'),
            toggle(
              'Enable multi-model selection',
              'Turn off to expose only the loaded or default model.',
              'multi',
            ),
            hint('Configure automatic synchronization in Service → Harness Link.'),
          ),
          groupSettings(
            'Startup and memory',
            field(
              'Default model',
              select(
                d.selected,
                [['', 'Choose from the chat'], ...valid.map((x) => [x.path, x.label + ' · ' + x.id])],
                (v) => change({ selected: v }),
              ),
            ),
            field(
              'Free the RAM later',
              select(
                d.idle,
                [0, 5, 15, 30, 60].map((n) => [n, n ? n + ' minutes' : 'Never']),
                (v) => change({ idle: Number(v) }),
              ),
              'During pause the catalog remains visible. The next message wakes up the engine.',
            ),
            toggle('Automatic recovery', 'Try again if the process ends unexpectedly.', 'recovery'),
          ),
          groupSettings(
            'Streaming timeout',
            idleMs != null
              ? el(
                  'row',
                  hint('Current ' + fmt(idleMs / 60000, 1) + ' min'),
                  h('input', {
                    type: 'number',
                    style: { width: 90 },
                    'aria-label': 'Minutes',
                    min: 0,
                    max: 120,
                    value: minutes,
                    onChange: (e) => setMinutes(e.target.value),
                  }),
                  btn(
                    'Apply minutes',
                    'timeout',
                    locked ||
                      !!draft ||
                      minutes === '' ||
                      !Number.isInteger(+minutes) ||
                      +minutes < 0 ||
                      +minutes > 120,
                  ),
                )
              : hint('Cannot access provider settings. Check colibri-local.'),
            hint(
              '1–120 minutes. 0 restores the inherited value. A higher timeout allows time, without accelerating the model.',
            ),
          ),
          groupSettings('Engine configuration · Import and export', settingsFile('engine')),
        )
      }
      function installation() {
        return el(
          'stack',
          acceleration(),
          groupSettings(
            'Diagnostics and recovery',
            hint('Colibrì · ' + data.c),
            hint('Python · ' + data.python),
            hint('Preferences · ' + data.file),
            h('pre', null, data.logs.join('\n') || 'No event'),
            el(
              'row',
              btn('Restore last profile', 'rollback', locked || draft || !data.good),
              owned && btn('Force stop', 'force', busy || !!data.pendingRequests),
            ),
          ),
        )
      }
      return el(
        'stack',
        intro,
        tab === 'Models'
          ? profilePath
            ? editor()
            : library()
          : tab === 'Assistant'
            ? assistant()
            : tab === 'Performance'
              ? performancePage()
              : tab === 'Installation'
                ? installation()
                : service(),
        draft &&
          el(
            'split footer',
            strong('Changes to save'),
            el(
              'row',
              btn('Cancel', () => edit(null), busy),
              btn('Save', 'save', locked, 'primary'),
              profilePath &&
                btn(
                  current?.path === profilePath ? 'Save and restart' : 'Save and load',
                  'apply',
                  external || locked,
                ),
            ),
          ),
      )
    }
    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('conversation.chat.assistant-actions', () =>
          ctx.slots.register(
            {
              name: 'conversation.chat.assistant-actions',
              id: 'colibri-save-reply',
              order: 34,
              inject: (sourceId) => ({ sourceId }),
            },
            SaveReply,
          ),
        )
        let directories
        ctx.inject?.(['modelDirectories'], (scope) => {
          directories = scope.modelDirectories
          scope.effect?.(() => () => {
            if (directories === scope.modelDirectories) directories = null
          })
        })
        const getDirectory = (sid) => {
          if (ctx.get?.('sessions')?.subagentAddress?.(sid) != null) return
          return (directories || ctx.get?.('modelDirectories'))?.directoryFor(sid)
        }
        const slot = 'conversation.input.right'
        ctx.slots.inject(slot, () =>
          ctx.slots.register(
            {
              name: slot,
              id: 'lim-engines',
              order: 4,
              inject: () => ({ getDirectory }),
            },
            Chip,
          ),
        )
        ctx.slots.inject('settings.section', () =>
          ctx.slots.register(
            {
              name: 'settings.section',
              id: 'colibri-engine-manager',
              order: 51,
              label: 'Local Inference Manager',
            },
            Dashboard,
          ),
        )
      },
    }
  },
})
