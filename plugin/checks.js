// Fixed local benchmark contracts. Never evaluate output or retain the generated source.
export function checkAnswer(name, text, reason) {
  const value = text.trim()
  const stopped = reason === 'stop'
  if (name === 'Reading' || name === 'Rereading')
    return { check: 'Value 104', passed: stopped && value === '104' }
  if (name === 'Long response') {
    const ids = Array.from(value.matchAll(/^\s*(\d{1,2})[.)]\s+\S/gm), (m) => Number(m[1]))
    return {
      check: '10 items and an end marker',
      passed:
        stopped &&
        ids.length === 10 &&
        ids.every((n, i) => n === i + 1) &&
        /^END409$/m.test(value.split(/\r?\n/).at(-1)),
    }
  }
  if (name !== 'HTML structure') return {}
  const block = /^```html[ \t]*\r?\n([\s\S]*?)\r?\n```$/i.exec(value)
  const markup = block?.[1]?.trim() || ''
  const body = /^<html>\s*<body>([\s\S]*)<\/body>\s*<\/html>$/i.exec(markup)?.[1] || ''
  const pattern = /<button\s+id=(["'])(b[1-4])\1\s*>[^<>]+<\/button>/g
  const buttons = Array.from(body.matchAll(pattern))
  const ok =
    buttons.length === 4 && new Set(buttons.map((b) => b[2])).size === 4 && !body.replace(pattern, '').trim()
  return { check: 'HTML · 4 IDs and a closed block', passed: stopped && ok }
}
