import { createHmac, randomUUID } from 'node:crypto'

// The conversation key is local to this process. No session ids, messages or KV tensors
// are written to disk. The engine is the only authority on token-level matches.
export function sessionKey(secret, id) {
  return createHmac('sha256', secret).update(String(id)).digest('hex').slice(0, 32)
}

export function assignSlot(e, job) {
  const b = job.body
  if (
    !job.marked ||
    job.title ||
    job.path !== '/v1/chat/completions' ||
    !job.sessionKey ||
    !e.cfg.cacheAffinity ||
    !Array.isArray(b.messages) ||
    !b.messages.length ||
    'cache_slot' in b ||
    !e.metrics
  )
    return
  const count = e.metrics.slots
  if (!Number.isSafeInteger(count) || count < 1 || count > 128) return
  if (e.slotCapacity !== count) {
    e.chatSlots?.clear()
    e.slotCapacity = count
  }
  const slots = (e.chatSlots ??= new Map())
  const key = job.sessionKey
  let slot = slots.get(key)
  if (slot == null || slot >= count) {
    const used = new Set(slots.values())
    slot = 0
    while (slot < count && used.has(slot)) slot++
    if (slot === count) {
      const oldest = slots.keys().next().value
      slot = slots.get(oldest)
      slots.delete(oldest)
    }
  }
  slots.delete(key)
  slots.set(key, slot)
  if (count > 1) {
    b.cache_slot = slot
    job.raw = null
  }
  job.slot = slot
  job.slots = count
}

// The router authenticates the service purpose. Never inspect the prompt for a title.
export const untitled = 'Untitled'
export function localTitle(body, res) {
  const now = new Date()
  const label = untitled
  const base = { id: 'chatcmpl-' + randomUUID(), created: Math.floor(+now / 1000), model: body.model }
  const message = { role: 'assistant', content: label }
  const usage = { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }
  res.writeHead(200, {
    'content-type': body.stream ? 'text/event-stream' : 'application/json',
    'cache-control': 'no-store',
  })
  if (body.stream) {
    for (const [delta, finish_reason] of [
      [message, null],
      [{}, 'stop'],
    ])
      res.write(
        'data: ' +
          JSON.stringify({
            ...base,
            object: 'chat.completion.chunk',
            choices: [{ index: 0, delta, finish_reason }],
            ...(finish_reason ? { usage } : {}),
          }) +
          '\n\n',
      )
    res.end('data: [DONE]\n\n')
  } else
    res.end(
      JSON.stringify({
        ...base,
        object: 'chat.completion',
        choices: [{ index: 0, message, finish_reason: 'stop' }],
        usage,
      }),
    )
  return true
}

const short = new Map([
  [
    'Path to edit, resolved by the filesystem backend. Provide `file_path` before `old_string` and `new_string` in the arguments.',
    'File path first, before old_string and new_string.',
  ],
  [
    'Path to write, resolved by the filesystem backend. Provide `file_path` before `content` in the arguments.',
    'File path first, before content.',
  ],
  ['Path to read, resolved by the filesystem backend.', 'File path.'],
  ['1-based first line to return. Defaults to 1.', 'First line, default 1 (1-based).'],
  ['Maximum number of lines to return. Defaults to 2000.', 'Max lines, default 2000.'],
  [
    'Literal replacement text. Use an empty string to delete the match.',
    'Literal replacement. Empty deletes.',
  ],
  [
    'Replace all matches. Defaults to false; when false, old_string must appear exactly once.',
    'Default false requires one match. True replaces all.',
  ],
  ['Full UTF-8 text content to write.', 'Full UTF-8 text.'],
])
// Match only reviewed Harness descriptions. Preserve all policy text, argument
// contracts, custom extensions and unknown variants verbatim.
const compactText = new Map([
  [
    'Glob pattern to match file paths against (e.g. "**/*.ts", "src/**/*.test.js"). A pattern with no "/" matches the basename at any depth, so "*" and "*.ts" both search the whole tree; include a separator to anchor the depth.',
    'Glob. Without / matches basenames at any depth. Use / to anchor depth.',
  ],
  [
    'Directory to search in. Defaults to the session workspace; a relative path resolves against it.',
    'Directory, default/base: workspace.',
  ],
  [
    'File or directory to search. Defaults to the session workspace; a relative path resolves against it.',
    'File or directory, default/base: workspace.',
  ],
  ['Regular expression to search for (ripgrep syntax).', 'Ripgrep regex.'],
  [
    'One glob filter for which files to search (e.g. "*.ts", "*.{js,jsx}"). Not a list; negation is not supported.',
    'One file glob. No list or negation.',
  ],
  [
    'Clear, concise description of what this command does in active voice, 5-10 words (shown in the UI). Examples: "ls" → "List files in current directory"; "git status" → "Show working tree status"; "npm install" → "Install package dependencies".',
    'Describe command in active voice, 5-10 words for UI.',
  ],
  [
    'Working directory for this command. Defaults to the session workspace; a relative path is resolved against it.',
    'Working directory, default/base: workspace.',
  ],
  ['The bash command to execute.', 'Bash command.'],
  [
    'Timeout in milliseconds. The executor applies its configured default and cap; on expiry the command moves to the background as a job instead of being killed.',
    'Milliseconds, configured default/cap. Expiry moves command to background.',
  ],
  [
    'Timeout in milliseconds. The executor applies its configured default and cap, and kills the command on expiry.',
    'Milliseconds, configured default/cap. Expiry kills command.',
  ],
  [
    'Run in the background and return a job id immediately (collect with job_output, stop with job_kill). No timeout applies.',
    'Return job ID immediately. No timeout. Use job_output/job_kill.',
  ],
  [
    'Execute a bash command (`bash -c`) and return its stdout/stderr. Each call runs in a fresh shell; pass `workdir` instead of using `cd`. Managed `$DSH_*` variables expose current harness environment facts. Long output is truncated to its tail; the full output is saved to a file whose path is reported when available. Provide `description` before `command` in the arguments. Before any delete or move, verify that the resolved absolute target path is the intended one; never run it against a computed path you have not checked. An unset variable expands to an empty string, so guard variables in such paths with `${VAR:?}`. Commands may run under a file sandbox; a blocked file operation is reported as `[sandbox: file access denied under <mode> mode]`, a policy denial: do not retry another way.',
    'Fresh bash -c per call. Use workdir, not cd. Managed $DSH_* variables describe Harness. Returns stdout/stderr tail and full log path if available. Put description before command. Before any delete or move, verify that the resolved absolute target path is the intended one; never run it against a computed path you have not checked. An unset variable expands to an empty string, so guard variables in such paths with `${VAR:?}`. Commands may run under a file sandbox; a blocked file operation is reported as `[sandbox: file access denied under <mode> mode]`, a policy denial: do not retry another way.',
  ],
  ['Read a UTF-8 text file and return line-numbered content.', 'Read UTF-8 with line numbers.'],
  [
    'Edit an existing UTF-8 text file by replacing literal text.',
    'Literal replacement in existing UTF-8 file.',
  ],
  ['Create or fully replace a UTF-8 text file.', 'Create/overwrite entire UTF-8 file.'],
])
function brief(text) {
  if (typeof text !== 'string') return
  const exact = short.get(text) || compactText.get(text)
  if (exact) return exact
  const grep =
    /^Search file contents with a ripgrep regular expression\. Returns matching lines with line numbers, grouped by file\. Returns up to (\d+) matches; a larger result reports where the complete match list was saved\.$/.exec(
      text,
    )
  if (grep) return 'Ripgrep by file with line numbers. Up to ' + grep[1] + ' matches, then full list path.'
  const glob =
    /^Find files, not directories, whose paths match a glob pattern, including hidden and ignored files\. Returns up to (\d+) paths in modification-time order; a larger result keeps the first paths and reports where the complete list was saved\.$/.exec(
      text,
    )
  if (glob)
    return (
      'Glob files including hidden/ignored. First ' +
      glob[1] +
      ' by modification time. Overflow returns full list path.'
    )
}
const reviewed = {
  read: ['file_path', 'limit', 'offset'],
  edit: ['file_path', 'new_string', 'replace_all'],
  write: ['file_path', 'content'],
  glob: ['pattern', 'path'],
  grep: ['pattern', 'path', 'include'],
  bash: ['command', 'description', 'workdir', 'timeoutMs', 'run_in_background'],
}
export function leanTools(tools, job) {
  function shrink(obj) {
    const description = brief(obj?.description)
    if (!description || description.length >= obj.description.length) return obj
    job.savedChars = (job.savedChars || 0) + obj.description.length - description.length
    return { ...obj, description }
  }
  return tools.map((t) => {
    const fn = t.function,
      props = fn.parameters?.properties
    if (!Object.hasOwn(reviewed, fn.name) || !props || Array.isArray(props) || typeof props !== 'object')
      return t
    const keys = reviewed[fn.name]
    if (!Object.hasOwn(props, keys[0])) return t
    let properties = props
    for (const key of keys) {
      if (!Object.hasOwn(props, key)) continue
      const next = shrink(props[key])
      if (next !== props[key]) {
        if (properties === props) properties = { ...props }
        properties[key] = next
      }
    }
    const slim = fn.name === 'bash' ? fn : shrink(fn)
    if (properties === props && slim === fn) return t
    return { ...t, function: { ...slim, parameters: { ...fn.parameters, properties } } }
  })
}

// Only compare opaque fingerprints for one current prefix per occupied slot.
// Retain the prior function order only when the set is identical and unambiguous.
export function prefix(engine, job) {
  if (
    !job.marked ||
    job.title ||
    job.checkpoint ||
    !job.sessionKey ||
    job.path !== '/v1/chat/completions' ||
    !Array.isArray(job.body.messages)
  )
    return
  const b = job.body,
    slot = job.slot ?? 0
  const prev = engine.prefixes?.get(slot)
  const same = prev?.key === job.sessionKey
  // Preserve the tool order when alternating chats. Store only names, never schema values or text.
  const orders=engine.toolOrderBySession??=new Map()
  const order=same?prev.names:orders.get(job.sessionKey)
  const names = (b.tools || []).map((t) => t.function.name)
  if (names.length > 128 || new Set(names).size !== names.length) {
    // An ambiguous tool list is never a template for a later request.
    orders.delete(job.sessionKey)
    engine.prefixes?.delete(slot)
    return
  }
  if (
    order &&
    engine.cfg.cacheAffinity &&
    names.length > 1 &&
    new Set(order).size === order.length &&
    order.length === names.length
  ) {
    const byName = new Map(b.tools.map((t) => [t.function.name, t]))
    if (order.every((n) => byName.has(n)) && names.some((n, i) => order[i] !== n)) {
      b.tools = order.map((n) => byName.get(n))
      job.raw = null
      job.stabilized = true
    }
  }
  if(engine.cfg.cacheAffinity&&names.length>1){
    orders.delete(job.sessionKey)
    if(orders.size>=12)orders.delete(orders.keys().next().value)
    orders.set(job.sessionKey,job.stabilized?order:names)
  }
  const digest = (x) => sessionKey(engine.modeKey, JSON.stringify(x))
  const intro=[]
  // Count serialized fields once. Keep only keyed fingerprints in the slot.
  const sizes={instructions:0,history:0,user:0,tools:0,results:0}
  const blocks=[]
  const messages=b.messages
  let firstDiff=-1, bytes=0
  for(let i=0;i<messages.length;i++){
    const m=messages[i], raw=JSON.stringify(m)??'null', n=Buffer.byteLength(raw)
    const group=['system','developer'].includes(m?.role)?'instructions':
      ['tool','function'].includes(m?.role)?'results':i===messages.length-1&&m?.role==='user'?'user':'history'
    if(i===intro.length&&group==='instructions')intro.push(raw)
    sizes[group]+=n
    bytes+=n
    if(i<512&&bytes<=2097152){
      const fingerprint=sessionKey(engine.modeKey,raw)
      blocks.push(fingerprint)
      if(same&&prev.blocks?.[i]&&firstDiff<0&&prev.blocks[i]!==fingerprint)firstDiff=i
    }
  }
  const definitions=JSON.stringify(b.tools??null)
  if(b.tools!=null)sizes.tools=Buffer.byteLength(definitions)
  job.inputSize=bytes+Math.max(0,messages.length-1)+5+Buffer.byteLength(definitions)
  job.composition={sizes,compared:same?Math.min(blocks.length,prev.blocks?.length||0):0,firstDiff}
  const now = {
    blocks,
    key: job.sessionKey,
    names: job.stabilized?order:names,
    tools: sessionKey(engine.modeKey,b.tools?definitions:'[]'),
    intro: sessionKey(engine.modeKey,'['+intro.join(',')+']'),
    messages:b.messages.length,
    thinking: digest([b.enable_thinking, b.reasoning_effort, b.chat_template_kwargs]),
  }
  ;(engine.prefixes ??= new Map()).set(slot, now)
  if(same)job.prefixChanges={shorter:now.messages<prev.messages,intro:prev.intro!==now.intro,tools:prev.tools!==now.tools,thinking:prev.thinking!==now.thinking}
  if (!prev) return 'First request observed in this slot since loading.'
  if (!same) return 'Slot previously used by another conversation.'
  if (prev.tools !== now.tools) return 'The definitions of the tools have changed.'
  if (prev.intro !== now.intro) return 'The initial instructions have changed.'
  if (prev.thinking !== now.thinking) return 'Reasoning settings changed.'
  if (job.frameProof) return 'Compaction summary present.'
  return 'Stable instructions and tools. The engine decides which tokens to reuse.'
}
