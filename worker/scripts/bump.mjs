import {readFileSync as read,writeFileSync as write} from 'node:fs'
const version=process.argv[2], old=JSON.parse(read('package.json')).version
if(!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)||old===version)throw Error('Choose a new x.y.z version')
const files=new Map()
for(const file of ['package.json','package-lock.json','tauri.conf.json']){
 const obj=JSON.parse(read(file))
 if(obj.version!==old)throw Error(file)
 obj.version=version
 if(file==='package-lock.json')obj.packages[''].version=version
 files.set(file,JSON.stringify(obj,null,2)+'\n')
}
for(const [file,pattern] of Object.entries({'Cargo.toml':'version = "'+old+'"','Cargo.lock':'name = "lim-worker"\nversion = "'+old+'"','ui/index.html':'<small>'+old+'</small>','runtime/app.mjs':'Runtime '+old})){
 const s=read(file,'utf8').replaceAll('\r\n','\n')
 if(!s.includes(pattern))throw Error(file)
 files.set(file,s.replace(pattern,pattern.replace(old,version)))
}
for(const [file,s] of files)write(file,s)
console.log('Version',old,'→',version)
