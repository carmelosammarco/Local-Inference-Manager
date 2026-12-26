import test from 'node:test'
import assert from 'node:assert/strict'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,writeFileSync,mkdirSync,rmSync,readFileSync,readdirSync,existsSync} from 'node:fs'
import {buildPlan,buildSource} from '../drivers/source.js'

test('4.4.2 · unique targets, separate artifact names, reject ambiguous or unsafe registry entries',()=>{
  assert.deepEqual(buildPlan([['deepseek-v4','deepseek_v4'],['deepseek-v4','deepseek_v4']]),[{target:'deepseek-v4',artifact:'deepseek_v4'}])
  for(const rows of [[],[['-f','bin']],[['a','../bad']],[['a','coli']],[['a','x'],['b','x']]])
    assert.throws(()=>buildPlan(rows))
})
const mac=process.platform==='darwin'&&process.arch==='arm64'
function fixture(t){
 const exe=mkdtempSync(join(tmpdir(),'lim442-'))
 t.after(()=>rmSync(exe,{recursive:true,force:true}))
 const root=join(exe,'LLMs'), c=join(exe,'c')
 mkdirSync(root);mkdirSync(c)
 writeFileSync(join(c,'coli'),'#!/bin/sh\nexit 0\n',{mode:0o700})
 writeFileSync(join(c,'family_registry.py'),`from types import SimpleNamespace as N
def all_families():
 return [N(build_target='first',engine_artifact='first'),N(build_target='other-family',engine_artifact='other')]
def resolve_model(path):return N(descriptor=all_families()[1])
`)
 writeFileSync(join(c,'Makefile'),"first:\n\tcp coli first\nother-family:\n\tcp coli other\n")
 return {exe,root,c,compile:opts=>buildSource('colibri',{exe,root,...opts},'',()=>{},new AbortController().signal)}
}
test('4.4.2 · fresh compilation produces one version without reading models',{skip:!mac},async t=>{
 const {exe,compile}=fixture(t)
 const v=await compile({})
 assert.deepEqual(v.families.executables,['first','other'])
 assert.equal(v.families.scope,'complete')
 assert.equal(readdirSync(join(exe,'Builds')).length,1)
 const manifest=JSON.parse(readFileSync(join(dirname(v.exe),'../../lim-build.json')))
 assert.deepEqual(v.families,manifest.families)
})
test('4.4.2 · selective does not silently compile the generic target',{skip:!mac},async t=>{
 const {root,compile}=fixture(t)
 await assert.rejects(compile({selective:true}),/No family/)
 for(const n of ['one','two']){
   mkdirSync(join(root,n))
   writeFileSync(join(root,n,'config.json'),'{}')
 }
 const v=await compile({selective:true})
 assert.deepEqual(v.families.executables,['other'])
 assert.equal(v.families.scope,'selective')
 assert.ok(!existsSync(join(dirname(v.exe),'first')))
})
test('4.4.2 · a stale binary cannot hide an incomplete build',{skip:!mac},async t=>{
 const {exe,c,compile}=fixture(t)
 writeFileSync(join(c,'Makefile'),"first:\n\tcp coli first\nother-family:\n\t@true\n")
 writeFileSync(join(c,'other'),'old',{mode:0o700})
 await assert.rejects(compile({}),/Missing other/)
 assert.equal(readFileSync(join(c,'other'),'utf8'),'old')
 assert.deepEqual(readdirSync(join(exe,'Builds')),[])
})
