import {readFileSync as read} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const rows=JSON.parse(read('licenses.json'))
const digest=path=>createHash('sha256').update(read(path)).digest('hex')
const lock=read('Cargo.lock','utf8').replaceAll('\r','').split('[[package]]').slice(1)
for(const pkg of lock){
 const field=key=>pkg.match(new RegExp('^'+key+' = "([^"]+)"','m'))?.[1]
 if(field('name')==='lim-worker')continue
 const key=field('name')+'-'+field('version')
 assert.ok(rows[key]?.coverage,key)
 assert.ok(field('checksum') && field('checksum')===rows[key].checksum,key)
}
assert.equal(lock.length-1,Object.keys(rows).length)
assert.equal(digest('runtime/rpc-deps.js'),digest('../plugin/drivers/rpc-deps.js'))
assert.equal(digest('runtime/NOTICE.txt'),digest('../plugin/drivers/RPC-NOTICES.txt'))
for(const line of read('notice-hashes.txt','utf8').trim().split(/\r?\n/)){
 const [hash,path]=line.split('  ')
 assert.equal(digest(path),hash,path)
}
console.log('Lockfile, notices and shared RPC dependency bundle verified')
