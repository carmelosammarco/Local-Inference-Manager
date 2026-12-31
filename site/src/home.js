import { base } from '../map.mjs'
const $ = (q) => document.querySelector(q),
  all = (q) => [...document.querySelectorAll(q)]
const root = document.documentElement
const nav = $('#navlinks'),
  menu = $('#menu')
function toggle(open) {
  menu.setAttribute('aria-expanded', String(open))
  nav.classList.toggle('open', open)
}
menu.onclick = () => toggle(!nav.classList.contains('open'))
nav.onclick = () => toggle(false)
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && nav.classList.contains('open')) {
    toggle(false)
    menu.focus()
  }
})
const theme = matchMedia('(prefers-color-scheme:light)')
function setTheme(value) {
  root.dataset.theme = value
  window.dispatchEvent(new Event('lim-theme'))
}
theme.onchange = () => {
  try {
    if (localStorage.getItem('starlight-theme') === '') setTheme(theme.matches ? 'light' : 'dark')
  } catch {}
}
$('#theme').onclick = () => {
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark'
  setTheme(next)
  try {
    localStorage.setItem('starlight-theme', next)
  } catch {}
}
const links = all('#navlinks a[href^="#"]')
function highlight() {
  const active = links.filter((a) => $(a.hash).getBoundingClientRect().top <= 150).at(-1)
  links.forEach((a) => a.classList.toggle('selected', a === active))
}
addEventListener('scroll', highlight, { passive: true })
highlight()
const dialog = $('dialog')
$('[data-zoom]').onclick = (e) => {
  e.preventDefault()
  $('dialog img').src = e.currentTarget.href
  dialog.showModal()
}
$('dialog button').onclick = () => dialog.close()
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close()
}
const group = (q, fn) => {
  const buttons = all(q + ' button')
  function select(i) {
    buttons.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)))
    fn(i, buttons)
  }
  buttons.forEach((b, i) => (b.onclick = () => select(i)))
  return select
}
const cards = all('.cards button')
cards.forEach(
  (button, index) =>
    (button.onclick = () => {
      const start = button.getAttribute('aria-pressed') === 'false'
      cards.forEach((b, i) => {
        const active = start && i === index
        b.setAttribute('aria-pressed', String(active))
        b.querySelector('small span').textContent = active ? 'Running' : 'Available'
        b.querySelector('.power').textContent = active ? 'Stop' : 'Start'
      })
      const name = button.dataset.engine
      $('.demoStatus').textContent = start
        ? 'Demo · ' +
          name +
          ' is running. Your chat stays open. The new engine processes its own context.'
        : 'Demo · All engines stopped. Choose Start on any engine to continue.'
    }),
)
const checks = all('.tools input')
const examples = [
  'Explain the function I pasted in this chat.',
  'Update the usage example in README.md.',
  'Find the parser, fix the error and run its tests.',
  'Choose the tools to include in a request.',
]
let custom = [true, false, false, true, false]
const profile = group('.profiles', (i) => {
  $('.example').textContent = examples[i]
  checks.forEach((c, j) => (c.checked = i === 3 ? custom[j] : i === 2 || (i === 1 && j < 3)))
  const tools = checks.filter((c) => c.checked).map((c) => c.parentNode.textContent)
  $('.payload').textContent =
    'Sent to the engine · Instructions, relevant history and your message. ' +
    (tools.length
      ? 'Tool descriptions included for ' + tools.join(', ') + '.'
      : 'No tool descriptions are included.')
})
checks.forEach(
  (c) =>
    (c.onchange = () => {
      custom = checks.map((c) => c.checked)
      profile(3)
    }),
)
profile(0)
group('.expert-picks', (i) => {
  $('#expert-description').textContent = [
    'LIM checks the model size, context and build. Large models use a bounded cache when supported. Automatic trials respect the memory budget.',
    'Leave placement to llama.cpp. Try this as a baseline when the weights fit comfortably in memory.',
    'Choose cache size, host layers and direct SSD reads. Optimize for this Mac explains exclusions and keeps partial results. You decide what to save.'
  ][i]
})
const choose = group('.list', (i) => all('.details article').forEach((a, j) => (a.hidden = i !== j)))
group('.filters', (i, filters) => {
  const list = all('.list button')
  list.forEach(
    (b) =>
      (b.hidden =
        i === 6 ? b.dataset.experts !== 'yes'
          : i === 5 ? b.dataset.disk !== 'yes'
          : i === 4
          ? b.dataset.remote !== 'yes'
          : i !== 0 && !b.dataset.format.includes(filters[i].textContent)),
  )
  all('tbody tr').forEach((row, j) => (row.hidden = list[j].hidden))
  choose(list.findIndex((b) => !b.hidden))
})
const cluster = group('.network', (i) => {
  $('.nodes').replaceChildren(
    ...(i ? ['Mac', 'Linux', 'Windows'] : ['Mac node', 'Mac node', 'Mac node']).map((n) => {
      const el = document.createElement('span')
      el.textContent = n
      return el
    }),
  )
  const a = document.createElement('a')
  a.href = base + 'docs/' + (i ? 'worker' : 'engines/exo') + '/'
  a.textContent = i ? 'Pair a Worker' : 'Set up EXO'
  $('.cluster').replaceChildren(
    i
      ? 'The Mac opens the GGUF and assigns layers to selected devices. Donors run LIM Worker or the built-in Worker role. '
      : 'EXO discovers nodes in the same cluster and decides where model parts run. Inspect placement in the EXO dashboard. ',
    a,
  )
})
cluster(0)

// Demonstration only. The site never attempts to access a local installation.
const updateDescriptions = [
  'LIM checks GitHub once a day when idle. You can also check manually.',
  'Read the release notes, ask for a reminder tomorrow or skip this version.',
  'After you confirm, LIM checks the package identity and SHA-256 and prepares a recovery copy.',
  'Save your work and choose Update and restart. Cancelling quit cancels the update.',
]
const updateSteps = all('[data-update-step]')
updateSteps.forEach((button, index) => {
  button.onclick = () => {
    updateSteps.forEach((item) => item.setAttribute('aria-pressed', String(item === button)))
    $('.demo-meter').style.setProperty('--stage', (index + 1) * 25 + '%')
    $('#update-caption').textContent = updateDescriptions[index]
  }
})
