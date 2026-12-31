// Pulse Garden • synchronous excitable cellular automaton. No browser dependencies.
export const WIDTH = 128
export const HEIGHT = 80
export const PERIOD = 34
export const PALETTE = [
  '#08132c', '#94ffe0', '#21efcb', '#07c8d7', '#03a4e9', '#137ffb',
  '#2457ff', '#433ef5', '#6435e2', '#7732c8', '#6f2fa9', '#5e2a93',
  '#492577', '#382063', '#2a1c51', '#1d1842', '#111538'
]
export const WALL_COLOR = '#e7eafa'
export const SOURCE_COLOR = '#ffbe58'

export function paint(cells, walls, x, y, mode = 'pulse', radius = 2) {
  for (let j = Math.max(0, y-radius); j <= Math.min(HEIGHT-1, y+radius); j++) {
    for (let i = Math.max(0, x-radius); i <= Math.min(WIDTH-1, x+radius); i++) {
      if ((i-x)*(i-x)+(j-y)*(j-y) > radius*radius) continue
      const k = j*WIDTH+i
      if (mode === 'pulse') {
        if (!walls[k]) cells[k] = 1
      } else {
        walls[k] = mode === 'wall' ? 1 : 0
        cells[k] = 0
      }
    }
  }
}

export function seed(preset = 'spirals') {
  const cells = new Uint8Array(WIDTH*HEIGHT)
  const walls = new Uint8Array(WIDTH*HEIGHT)
  const sources = []
  if (preset === 'spirals') {
    // Counter-rotating tips form where a broken wave meets recovering tissue.
    for (const [x, y, length, sign] of [[18,22,32,1], [76,26,27,-1], [46,57,43,1]]) {
      for (let i = x; i < x+length; i++) {
        cells[y*WIDTH+i] = 1
        for (let j = 1; j < 11; j++) cells[(y+sign*j)*WIDTH+i] = j+2
      }
    }
    sources.push([8,58], [119,43])
    const next = new Uint8Array(cells.length)
    const counts = new Uint8Array(cells.length)
    for (let i = 0; i < 24; i++) {
      step(cells, walls, next, counts)
      step(next, walls, cells, counts)
    }
  } else if (preset === 'gates') {
    for (let y = 0; y < HEIGHT; y++) {
      for (let x = 38; x <= 40; x++) {
        if (Math.abs(y-40)>4) walls[y*WIDTH+x] = 1
        if (Math.abs(y-18)>4 && Math.abs(y-62)>4) walls[y*WIDTH+x+42] = 1
      }
    }
    sources.push([12,40])
    paint(cells, walls, 12, 40, 'pulse', 2)
  }
  return {cells, walls, sources}
}

// Inject external pulses before updating the grid. Walls suppress a covered source.
export function stimulate(cells, walls, sources, tick) {
  if (tick % PERIOD !== 0) return
  for (const [x, y] of sources) {
    if (!walls[y*WIDTH+x]) paint(cells, walls, x, y, 'pulse', 1)
  }
}

// Supply a reusable output and optional scratch buffer. Inputs are read-only.
export function step(cells, walls, out, counts = new Uint8Array(cells.length)) {
  counts.fill(0)
  const n = cells.length
  const w = WIDTH
  for (let i = 0; i < n; i++) {
    if (cells[i] !== 1 && cells[i] !== 2) continue
    const x = i % w
    if (x > 0) counts[i-1]++
    if (x < w-1) counts[i+1]++
    if (i >= w) {
      counts[i-w]++
      if (x > 0) counts[i-w-1]++
      if (x < w-1) counts[i-w+1]++
    }
    if (i < n-w) {
      counts[i+w]++
      if (x > 0) counts[i+w-1]++
      if (x < w-1) counts[i+w+1]++
    }
  }
  for (let i = 0; i < n; i++) {
    const s = cells[i]
    out[i] = walls[i] || s === 16 ? 0 : s ? s+1 : counts[i] >= 2 ? 1 : 0
  }
  return out
}
