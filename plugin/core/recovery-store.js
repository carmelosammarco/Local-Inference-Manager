// Only archives owned by this updater are eligible. Unknown folders are left alone.
import { readFileSync, readdirSync, lstatSync, realpathSync, unlinkSync, rmdirSync } from 'node:fs'
import { join, basename } from 'node:path'
import { hash, profileInfo, json, versionPattern } from '../update-install.mjs'

export function pruneHistory(dir,root,version,id) {
  let removed=0
  try {
    const profile=profileInfo(root,version)
    const refs=['package.json','pnpm-lock.yaml','pnpm-workspace.yaml','cordis.patch.yml']
      .map(f=>readFileSync(join(profile,f),'utf8')).join('\n')
    if(realpathSync(dir)!==dir || !refs.includes('local-inference-manager')) return 0
    const list=readdirSync(dir,{withFileTypes:true})
    if(list.some(x=>x.name==='pending.json'))return 0
    const rows=[]
    for(const entry of list){
      if(!entry.isDirectory()||!/^release-[a-zA-Z0-9]{6}$/.test(entry.name))continue
      const folder=join(dir,entry.name)
      try{
        const marker=join(folder,'lim-installed.json')
        const record=json(marker)
        if(!record.id||!Number.isSafeInteger(record.time)||record.profile!==profile||!Array.isArray(record.files)||record.files.length!==2)continue
        rows.push({folder,marker,record})
      }catch{}
    }
    const current=rows.find(x=>x.record.id===id)
    if(!current||rows.filter(x=>x.record.id===id).length!==1)return 0
    for(const {folder,marker,record} of rows){
      if(record.id===id||record.time>=current.record.time||refs.includes(basename(folder)))continue
      const files=record.files
      if(readdirSync(folder).length!==3||new Set(files.map(x=>x.version)).size!==2)continue
      if(!files.every(x=>typeof x.version==='string'&&versionPattern.test(x.version)&&x.version!==version))continue
      const paths=files.map(x=>join(folder,'local-inference-manager-'+x.version+'.tgz'))
      if(!paths.every((p,i)=>{const s=lstatSync(p);return s.isFile()&&s.size<32*1024*1024&&hash(readFileSync(p))===files[i].digest}))continue
      for(const path of [...paths,marker])unlinkSync(path)
      rmdirSync(folder)
      removed++
    }
  }catch{} // Missing or changed evidence never prevents plugin startup.
  return removed
}
