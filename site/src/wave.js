// Draw two families of curves on a shared axis. Limit redraws to the visible hero.
const canvas = document.querySelector('canvas'),
  ctx = canvas.getContext('2d')
const pause = document.querySelector('#motion'),
  reduce = matchMedia('(prefers-reduced-motion:reduce)')
let w,
  h,
  last = 0,
  frame,
  visible = true,
  paused = false,
  t = 0
function resize() {
  const scale = Math.min(1.65, devicePixelRatio)
  w = canvas.clientWidth
  h = canvas.clientHeight
  canvas.width = w * scale
  canvas.height = h * scale
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  draw()
}
function draw() {
  const light = document.documentElement.dataset.theme === 'light'
  const compact = w < 810
  ctx.clearRect(0, 0, w, h)
  const y0 = h - 180 - (compact ? 20 : 52)
  const amp = compact ? 62 : Math.min(225, w * 0.15)
  const grad = ctx.createLinearGradient(0, 0, w, 0)
  for (const [x, c] of [
    [0, '#00d8ae'],
    [0.18, '#27ffe0'],
    [0.43, '#12beda'],
    [0.68, '#4185ff'],
    [0.84, '#699aff'],
    [1, '#755bff'],
  ])
    grad.addColorStop(x, c)
  ctx.globalCompositeOperation = light ? 'source-over' : 'lighter'
  ctx.strokeStyle = grad
  ctx.fillStyle = grad
  const lines = compact ? 35 : 62,
    steps = Math.min(300, Math.ceil(w / 5))
  for (let a = 0; a < 2; a++) {
    for (let j = 0; j <= lines; j++) {
      const u = j / lines
      ctx.beginPath()
      for (let n = 0; n <= steps; n++) {
        const x = n / steps
        const edge = Math.pow(Math.abs(x - 0.5) * 2, 1.9)
        const phase = x * 11 + u * 2.7 + 0.45 * Math.sin(t * 0.68 + x * 10) + a * 2.72
        const y =
          y0 +
          amp *
            (0.32 * Math.sin(phase) +
              0.3 * u +
              0.15 * a -
              (compact ? 0.56 : 1.04) * edge +
              0.48 * Math.sin(phase * 1.27 + u * 1.8 + t * 0.34) * edge +
              0.18 * Math.cos(21 * x + t * 0.5 + a + u * 3))
        ctx.lineTo(x * w, y)
      }
      ctx.globalAlpha =
        (0.06 + 0.28 * Math.pow(Math.sin(u * 3.14), 4) + 0.26 * Math.pow(u, 8)) *
        (a ? 0.47 : 1) *
        (light ? 0.67 : 1)
      ctx.lineWidth = j % 9 === 0 ? 1.15 : 0.72
      ctx.stroke()
    }
  }
  let seed = 23
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < w * 0.52; i++) {
    const x = rand(),
      distance = Math.abs(2 * x - 1)
    const y = y0 + 80 - rand() ** 1.8 * (200 + distance * amp * 1.9) + 6 * Math.cos(t * 0.8 + i)
    if (distance < 0.58 && y < y0 - 50) continue
    ctx.globalAlpha = rand() * 0.65
    const r = 0.3 + rand() ** 5 * 1.3
    ctx.beginPath()
    ctx.arc(w * x, y, r, 0, 2 * Math.PI)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}
function tick(now) {
  if (now - last > 49) {
    t += Math.min(0.1, (now - last) / 1000)
    last = now
    draw()
  }
  frame = requestAnimationFrame(tick)
}
function update() {
  cancelAnimationFrame(frame)
  if (!paused && visible && !reduce.matches && !document.hidden) frame = requestAnimationFrame(tick)
}
pause.onclick = () => {
  paused = !paused
  pause.classList.toggle('off', paused)
  document.body.classList.toggle('paused', paused)
  pause.title = paused ? 'Resume animation' : 'Pause animation'
  pause.setAttribute('aria-label', pause.title)
  update()
}
new IntersectionObserver((entries) => {
  visible = entries[0].isIntersecting
  update()
}).observe(canvas)
new ResizeObserver(resize).observe(canvas)
document.addEventListener('visibilitychange', update)
reduce.onchange = update
addEventListener('lim-theme', draw)
