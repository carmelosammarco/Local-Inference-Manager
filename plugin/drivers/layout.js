import { existsSync } from 'node:fs'
import { join, sep } from 'node:path'
import { homedir } from 'node:os'
export function layout(home = homedir()) {
  const old = join(home, 'colibri-models'),
    modern = join(home, 'Local-Inference')
  const moved = !existsSync(old) && existsSync(modern)
  const base = modern
  function remap(p) {
    if (!moved || typeof p !== 'string' || (p !== old && !p.startsWith(old + sep))) return p
    const suffix = p.slice(old.length)
    const nested = join(modern, 'colibri', 'LLMs')
    if (existsSync(nested) && (!suffix || (!existsSync(modern + suffix) && existsSync(nested + suffix))))
      return nested + suffix
    return modern + suffix
  }
  return { base, old, modern, moved, remap }
}
export function engineLayout(e, paths = layout()) {
  if (!paths.moved) return
  const { remap } = paths
  for (const item of [e.cfg, e.good].filter(Boolean)) {
    item.root = remap(item.root)
    item.selected = remap(item.selected)
  }
  for (const field of ['profiles', 'efforts']) {
    const map = e.cfg[field]
    if (!map) continue
    for (const p of Object.keys(map)) {
      const target = remap(p)
      if (target !== p && !Object.hasOwn(map, target)) {
        map[target] = map[p]
        delete map[p]
      }
    }
  }
}
export function managerLayout(cfg, paths = layout()) {
  if (!paths.moved) return
  for (const k of ['colibri', 'llamacpp', 'omlx']) {
    for (const item of [cfg[k], ...(cfg.installs[k] || [])].filter(Boolean)) {
      for (const field of ['exe', 'source', 'root', 'python'])
        if (item[field]) item[field] = paths.remap(item[field])
    }
  }
}

// An older desktop session may flush pre-migration paths on exit. Only repair
// missing paths in an explicitly migrated workspace. Never move files at startup.
export function recoverShared(value,base){
  if(!base||!existsSync(join(base,'Engines','.lim-shared-v6'))||!existsSync(join(base,'LLMs')))return value
  const remap=s=>{
    if(typeof s!=='string'||!s.startsWith(base+sep))return s
    const [engine,first,...tail]=s.slice(base.length+1).split(sep)
    if(!['colibri','llama.cpp','omlx','exo'].includes(engine)||existsSync(join(base,engine)))return s
    const path=first==='LLMs'?join(base,'LLMs',...tail):join(base,'Engines',engine,first||'',...tail)
    return existsSync(path)?path:s
  }
  const walk=x=>Array.isArray(x)?x.map(walk):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).map(([k,v])=>[remap(k),walk(v)])):remap(x)
  const out=walk(value)
  if(out.installs&&!out.sharedLayout&&out.library===base)out.sharedLayout=true
  return out
}
