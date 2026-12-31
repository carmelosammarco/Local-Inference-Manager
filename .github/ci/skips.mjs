import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

// A new skip must never silently replace a test in the macOS job.
const tap=readFileSync(process.argv[2],'utf8')
const expected=[
  'LIM rejects unavailable Metal before stopping the previous service',
  '411 CPU round trip retains Metal cache and independent model settings',
  '4.4.2 · fresh compilation produces one version without reading models',
  '4.4.2 · selective does not silently compile the generic target',
  '4.4.2 · a stale binary cannot hide an incomplete build'
]
assert.match(tap,/^# skipped 5$/m)
const actual=Array.from(tap.matchAll(/^ok \d+ - (.+?) # SKIP.*$/gm),m=>m[1])
assert.deepEqual(actual.sort(),expected.sort(),'Review Apple-only coverage in worker.yml')
