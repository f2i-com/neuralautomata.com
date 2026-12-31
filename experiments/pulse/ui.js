// The packer prepends the same shared.mjs kernel used by the website.
const el = id => document.getElementById(id)
const canvas = el('field')
const context = canvas.getContext('2d')
const frame = context.createImageData(WIDTH, HEIGHT)
const rgb = hex => [parseInt(hex.slice(1,3),16), parseInt(hex.slice(3,5),16), parseInt(hex.slice(5),16)]
const palette = PALETTE.map(rgb)
const stone = rgb(WALL_COLOR)
const amber = rgb(SOURCE_COLOR)
const white = [255,255,255]
const scratch = new Uint8Array(WIDTH*HEIGHT)
let next = new Uint8Array(WIDTH*HEIGHT)
let field, preset, tick
let running = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
let mode = 'pulse'
let paced = true
let gap = 9
let crossed = false
let edited = false
let keyCursor = false
let cx = 64, cy = 40
let drag = null

function pixel(index, color) {
  const i = index * 4
  const data = frame.data
  data[i] = color[0]
  data[i+1] = color[1]
  data[i+2] = color[2]
  data[i+3] = 255
}

function render() {
  const cells = field.cells
  const walls = field.walls
  for (let i = 0; i < cells.length; i++) pixel(i, walls[i] ? stone : palette[cells[i]])
  if (paced) for (const [x,y] of field.sources) {
    if (walls[y*WIDTH+x]) continue
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const n = (y+dy)*WIDTH+x+dx
        if (!walls[n] && Math.abs(dx)+Math.abs(dy) <= 1) pixel(n, amber)
      }
    }
  }
  if (keyCursor) {
    pixel(cy*WIDTH+cx, white)
    for (const offset of [-3,3]) {
      if (cx+offset >= 0 && cx+offset < WIDTH) pixel(cy*WIDTH+cx+offset, white)
      if (cy+offset >= 0 && cy+offset < HEIGHT) pixel((cy+offset)*WIDTH+cx, white)
    }
  }
  context.putImageData(frame, 0, 0)
  el('counter').textContent = 'Step ' + tick
  explain()
}

function advance(draw = true) {
  if (paced) stimulate(field.cells, field.walls, field.sources, tick)
  step(field.cells, field.walls, next, scratch)
  const previous = field.cells
  field.cells = next
  next = previous
  tick++
  if (preset === 'gates' && !crossed) {
    for (let y = 0; y < HEIGHT; y++) {
      const s = field.cells[y*WIDTH+41]
      if (s === 1 || s === 2) {
        el('readout').textContent = 'First signal past wall on step ' + tick
        crossed = true
        break
      }
    }
  }
  if (preset === 'gates' && !crossed && !edited && gap < 2 && tick === 28) {
    el('readout').textContent = 'Blocked at the first wall'
  }
  if (draw) render()
}

function explain() {
  let hint
  if (preset === 'gates') {
    if (edited) hint = 'You changed the field. The counter includes any pulse you draw past the first wall. Reset to try the original wave.'
    else if (crossed) hint = 'The wave made it through. At least two neighbours could light the next square. Try 1 cell to see the wave stop.'
    else if (tick >= 28 && gap === 1) hint = 'The wave stopped in the opening. One lit neighbour is too few to light the next square. Try 2 cells to let the wave through.'
    else if (gap === 0) hint = 'The first wall is closed. Choose an opening to test the smallest gap a wave can cross.'
    else hint = 'Watch the first wall. Changing its opening starts a fresh wave. '+(running?'':'Choose Play to start.')
  } else if (preset === 'blank') {
    hint = 'Tap two spots to start waves. '+(running?'Watch the waves meet.':'Choose Play to see the waves meet.')
  } else {
    hint = 'Tap to make a wave. Choose Wall and drag across a spiral. '+(running?'Use Erase to reopen the path.':'Choose Play to watch it move.')
  }
  if (el('hint').textContent !== hint) el('hint').textContent = hint
}

function select(ids, active) {
  for (const id of ids) el(id).setAttribute('aria-pressed', id === active ? 'true' : 'false')
}

function loadPattern(name) {
  preset = name
  tick = 0
  field = seed(name)
  crossed = false
  edited = false
  el('options').hidden = name === 'blank'
  el('gate-options').hidden = name !== 'gates'
  if (name === 'gates') {
    const top = 40-Math.floor(gap/2)
    for (let y = 0; y < HEIGHT; y++) {
      const closed = y < top || y >= top+gap
      for (let x = 38; x <= 40; x++) field.walls[y*WIDTH+x] = closed ? 1 : 0
    }
    el('readout').textContent = 'No signal past the first wall yet'
  } else {
    el('readout').textContent = paced ? 'Every 34 steps' : 'No repeating pulses'
  }
  select(['spirals', 'gates', 'blank'], name)
  render()
}

function setPlaying(value) {
  running = value
  el('play').textContent = value ? 'Pause' : 'Play'
  explain()
}

for (const name of ['spirals', 'gates', 'blank']) el(name).addEventListener('click', () => loadPattern(name))
for (const tool of ['pulse', 'wall', 'erase']) {
  el(tool).addEventListener('click', () => {
    mode = tool
    select(['pulse', 'wall', 'erase'], mode)
  })
}
el('gap').addEventListener('change', () => {
  gap = Number(el('gap').value)
  loadPattern('gates')
})
function setPacing(value) {
  paced = value
  el('pace').setAttribute('aria-pressed', paced ? 'true' : 'false')
  el('pacing').textContent = paced ? 'Sources on' : 'Sources off'
  if (preset === 'spirals') el('readout').textContent = paced ? 'Every 34 steps' : 'No repeating pulses'
}
el('pace').addEventListener('click', () => {
  setPacing(!paced)
  render()
})
function tryOpening(n) {
  setPlaying(false)
  setPacing(false)
  gap = n
  el('gap').value = String(n)
  loadPattern('gates')
  for (let t = 0; t < 36; t++) advance(false)
  render()
}
el('one').addEventListener('click', () => tryOpening(1))
el('two').addEventListener('click', () => tryOpening(2))
el('reset').addEventListener('click', () => loadPattern(preset))
el('play').addEventListener('click', () => setPlaying(!running))
el('step').addEventListener('click', () => { setPlaying(false); advance() })

function stamp(x, y) {
  if (!edited && preset === 'gates' && !crossed) el('readout').textContent = 'No signal past the first wall yet'
  edited = true
  paint(field.cells, field.walls, x, y, mode, mode === 'wall' ? 1 : 2)
}

function stroke(event) {
  const rect = canvas.getBoundingClientRect()
  const x = Math.max(0, Math.min(WIDTH-1, Math.floor((event.clientX-rect.left)*WIDTH/rect.width)))
  const y = Math.max(0, Math.min(HEIGHT-1, Math.floor((event.clientY-rect.top)*HEIGHT/rect.height)))
  if (!drag) stamp(x,y)
  else {
    const dx = x-drag.x, dy = y-drag.y
    const length = Math.max(Math.abs(dx), Math.abs(dy))
    for (let i = 1; i <= length; i++) stamp(Math.round(drag.x+dx*i/length), Math.round(drag.y+dy*i/length))
  }
  drag = {x,y}
  render()
}
canvas.addEventListener('pointerdown', event => {
  keyCursor = false
  if (canvas.setPointerCapture) canvas.setPointerCapture(event.pointerId)
  drag = null
  stroke(event)
})
canvas.addEventListener('pointermove', event => { if (drag) stroke(event) })
for (const type of ['pointerup','pointercancel','lostpointercapture','pointerleave']) {
  canvas.addEventListener(type, () => { drag = null })
}
canvas.addEventListener('keydown', event => {
  const key = event.key.toLowerCase()
  if (key === 'w' || key === 'arrowup') cy = Math.max(0, cy-1)
  else if (key === 's' || key === 'arrowdown') cy = Math.min(HEIGHT-1, cy+1)
  else if (key === 'a' || key === 'arrowleft') cx = Math.max(0, cx-1)
  else if (key === 'd' || key === 'arrowright') cx = Math.min(WIDTH-1, cx+1)
  else if (key === 'enter') stamp(cx,cy)
  else return
  event.preventDefault()
  keyCursor = true
  render()
})
canvas.addEventListener('blur', () => { keyCursor = false; render() })
loadPattern('spirals')
setPlaying(running)
setInterval(() => { if (running) advance() }, 85)
