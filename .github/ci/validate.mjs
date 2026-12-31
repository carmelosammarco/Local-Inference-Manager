import {mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {join,basename} from 'node:path'
import {execFileSync} from 'node:child_process'
import {names,sha} from './assets.mjs'

export function validate(root,out,plugin,worker){
  const pending=new Set(names(plugin,worker).slice(0,6))
  const lines=[]
  mkdirSync(out)
  for(const path of readdirSync(root,{recursive:true}).sort()){
    const name=basename(path)
    if(!/\.(tgz|dmg|deb|AppImage|exe|zip)$/i.test(name))continue
    if(!pending.delete(name))throw Error('Duplicate or unexpected '+name)
    const input=join(root,path)
    const bytes=readFileSync(input)
    if(!bytes.length)throw Error('Empty '+name)
    if(name.endsWith('.tgz')){
      const manifest=JSON.parse(execFileSync('tar',['-xOf',input,'package/package.json']))
      if(manifest.version!==plugin||manifest.name!=='@local/local-inference-manager')throw Error('Incorrect plugin manifest')
    }
    writeFileSync(join(out,name),bytes,{flag:'wx'})
    lines.push(sha(bytes)+'  ./'+name)
  }
  if(pending.size)throw Error('Missing '+[...pending].join(', '))
  writeFileSync(join(out,'SHA256SUMS'),lines.sort().join('\n')+'\n')
  console.log('Verified all six files for LIM '+plugin+' and Worker '+worker)
}
if(import.meta.main)validate('artifacts','dist',...['plugin','worker'].map(dir=>JSON.parse(readFileSync(dir+'/package.json')).version))
