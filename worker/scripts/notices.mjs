import {execFileSync} from 'node:child_process'
import {readFileSync, readdirSync, writeFileSync,statSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {createHash} from 'node:crypto'
const data=JSON.parse(execFileSync('cargo',['metadata','--locked','--format-version','1'],{maxBuffer:64*1024*1024}))
const entries=data.packages.filter(p=>p.source).sort((a,b)=>a.id.localeCompare(b.id))
const lines=[],texts=[]
const approved=JSON.parse(readFileSync('licenses.json'))
if(entries.length!==Object.keys(approved).length)throw Error('Refresh the dependency review before packaging')
for(const p of entries){
 const dir=dirname(p.manifest_path),name=p.name+'-'+p.version
 const files=readdirSync(dir).filter(x=>/^(licen[cs]e|copying|notice|copyright)([._-]|$)/i.test(x)&&statSync(join(dir,x)).isFile())
 const review=approved[name]
 if(!review||review.declared!==p.license||!review.coverage)throw Error('Review '+name)
 if(p.license==='MPL-2.0'){
  const bytes=execFileSync('tar',['-xOf','runtime/MPL-SOURCES.tar.gz','mpl/'+name+'.crate'])
  if(createHash('sha256').update(bytes).digest('hex')!==review.checksum)throw Error('Missing matching MPL source for '+name)
 }
 if(!files.length&&review.coverage==='Registry text')throw Error('Missing text for '+name)
 lines.push([name,p.license,review.coverage,p.repository||'',files.join(', ')].join('\t'))
 for(const file of files)texts.push('--- '+name+' / '+file+' ---\n'+readFileSync(join(dir,file),'utf8'))
}
console.log(entries.length,'locked third-party packages reviewed')
writeFileSync('runtime/RUST-NOTICES.txt',['Inventory for the current lockfile including optional and build dependencies.','Additional texts are in Additional-notices.txt, APACHE-LICENSE and MPL-2.0.txt.','Package\tLicense declared\tCoverage\tUpstream\tText files',...lines,'',...texts].join('\n'))
