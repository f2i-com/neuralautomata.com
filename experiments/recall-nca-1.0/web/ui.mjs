import {loadLab} from './inference.mjs'
import measurements from './measurements.mjs'

// The packager sets this constant only for the offline SoftN guest.
const portable = typeof NCA_PORTABLE !== 'undefined' && NCA_PORTABLE
const byId = id => document.getElementById(id)
const on = (id, fn) => byId(id).addEventListener('click', fn)
const set = (id, text) => { byId(id).textContent = text }
const show = (id, visible) => { byId(id).hidden = !visible }
const pressed = (id, value) => byId(id).setAttribute('aria-pressed', String(value))
const names = ['will','bill','maya','tess','luca','noor']
const colours = ['red','blue','green','gold']
const examples = {
  will: 'Will likes red. Bill likes gold. Will likes',
  bill: 'Will likes red. Bill likes gold. Bill likes',
  swap: 'Will likes gold. Bill likes red. Will likes',
  correct: 'Will likes red. Bill likes gold. Will likes blue. Will likes',
  delay: 'Will likes red. Bill likes gold. How are you? I am fine. Will likes',
  triple: 'Will likes red. Bill likes gold. Noor likes green. Will likes',
  passive: 'Red is liked by Will. Gold is liked by Bill. Will likes',
  unknown: 'Ada likes red. Omar likes gold. Ada likes'
}
const ruleColours = ['#174ef6','#009b88','#d86521']
const palettes = {
  fast: [[236,243,255],[142,172,255],[0,41,188]],
  slow: [[230,248,245],[107,213,197],[0,104,94]]
}
const title = word => word.slice(0, 1).toUpperCase() + word.slice(1)
const percent = v => (100*v).toFixed(1) + '%'
const confidence = v => v > .999 && v < 1 ? '>99.9%' : v < .001 && v > 0 ? '<0.1%' : percent(v)
const format = v => v == null ? '—' : String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
const node = (parent, tag, text = '', cls = '') => {
  const element = document.createElement(tag)
  element.textContent = text
  if (cls) element.className = cls
  parent.appendChild(element)
  return element
}

function benchmark(results) {
  for (const r of results) {
    const row = node(byId('rows'), 'tr')
    const pct = n => n == null ? '—' : percent(n)
    for (const item of [r.label, pct(r.accuracy), pct(r.paired), format(r.params),
                        format(r.seeds), format(r.trainTPS), format(r.inferTPS)]) {
      node(row, 'td', item)
    }
  }
  set('method', 'Each neural model trained for 1,200 updates with batches of 64 on an RTX 5090. We show mean accuracy and median speed across three training seeds. The interactive grids use seed 1.')
  const m = measurements.interrupted
  const damagedGain = (m.repair-m.damage)*100
  const intactGain = (m.sleep-m.retained)*100
  const studies = {
    retention: {
      note: 'We cleared the processing grid before the question and measured accuracy with only the memory grid carrying context. Erasures here use a seeded random mask. The interactive test uses a fixed pattern.',
      rows: {retained:'Memory intact', sleep:'Intact + one sleep', damage:'25% erased', repair:'25% erased + one sleep', sleep4:'25% erased + four sleeps', erased:'100% erased + one sleep'},
      result: 'For the interrupted model, one sleep cycle added '+damagedGain.toFixed(2)+' percentage points after partial erasure and '+intactGain.toFixed(2)+' with memory intact. The difference was only '+(damagedGain-intactGain).toFixed(2)+' points. Training with interruptions but skipping sleep altogether scored highest after partial erasure ('+percent(measurements.unrested.damage)+').'
    },
    novel: {
      note: 'Both grids stay intact. Each test changes the standard two-fact sequence in one way. Every row averages 240 questions per seed.',
      rows: {triple:'Third person', correction:'Correction', delay:'6 distracting words', long:'24 distracting words', syntax:'New phrasing', fresh:'Unfamiliar names'},
      result: 'All three models struggle when the sequence changes. With unfamiliar names, both names map to the same unknown token. Always choosing the last colour already gets 60% on that test.'
    },
    training: {
      note: 'Cross-entropy loss on the sampled training minibatch at each update, averaged over three seeds. Smaller values mean higher probability for the correct colour.',
      rows: {1:'Update 1', 100:'Update 100', 300:'Update 300', 600:'Update 600', 900:'Update 900', 1200:'Update 1,200'},
      result: 'Both interrupted models had to answer after the fast grid was cleared and memory was partially erased in half the examples. Only the first interrupted model also ran one sleep cycle before answering.'
    }
  }
  function compare(id) {
    const study = studies[id]
    for (const tab of Object.keys(studies)) pressed(tab, tab === id)
    set('studyNote', study.note)
    set('studyResult', study.result)
    set('chart', '')
    const scale = id === 'training' ? Math.max(1.5, ...Object.values(measurements).flatMap(Object.values)) : 1
    for (const [metric, label] of Object.entries(study.rows)) {
      const row = node(byId('chart'), 'div', '', 'observation')
      node(row, 'span', label)
      const bars = node(row, 'div')
      for (const [key, cls, name] of [['matched','blueKey','Standard'],['interrupted','tealKey','Interrupted'],['unrested','rule3','Interrupted without sleep']]) {
        const value = measurements[key][metric]
        const text = id === 'training' ? value.toFixed(3) : percent(value)
        const block = node(bars, 'div')
        block.setAttribute('aria-label', name+' '+text)
        const bar = node(node(block, 'span', '', 'track'), 'b', '', cls)
        bar.style.width = (100*value/scale)+'%'
        node(block, 'span', text, 'num')
      }
    }
  }
  for (const tab of Object.keys(studies)) on(tab, () => compare(tab))
  compare('retention')
}

function activationColour(kind, value) {
  const palette = palettes[kind]
  const end = palette[value < 0 ? 0 : 2]
  const blend = Math.sqrt(Math.min(1, Math.abs(value)))
  const rgb = palette[1].map((zero, i) => Math.round(zero + (end[i]-zero)*blend))
  return 'rgb(' + rgb.join(',') + ')'
}

// One outer square per cell. Every inner rectangle shows a real channel.
// All canvases use a fixed colour scale, including after damage and reset.
function draw(kind, cells, showRules, selected) {
  const canvas = byId(kind)
  const c = canvas.getContext('2d')
  const side = Math.sqrt(cells.length)
  const unit = canvas.width/side
  const box = unit-10
  const rect = (x, y, w, h, colour) => {
    c.fillStyle = colour
    c.fillRect(Math.round(x), Math.round(y), Math.round(x+w)-Math.round(x), Math.round(y+h)-Math.round(y))
  }
  rect(0, 0, canvas.width, canvas.height, '#ffffff')
  cells.forEach((cell, i) => {
    const x = (i%side)*unit+5
    const y = Math.floor(i/side)*unit+5
    if (selected && selected.kind === kind && selected.index === i) {
      rect(x-5, y-5, unit, unit, '#101116')
      rect(x-2, y-2, unit-6, unit-6, '#fff')
    }
    if (cell.damaged) {
      rect(x, y, box, box, '#d6dae2')
      for (let j=12; j<box-12; j+=4) {
        rect(x+j, y+j, 5, 5, '#667187')
        rect(x+box-j-5, y+j, 5, 5, '#667187')
      }
    } else if (showRules) {
      if (!cell.gates.length) {
        rect(x, y, box, box, '#edf1f7')
        return
      }
      const dominant = cell.gates.indexOf(Math.max(...cell.gates))
      rect(x, y, box, box, ruleColours[dominant])
      const width = box - 24
      rect(x+9, y+box-32, width+6, 18, '#fff')
      let start = x+12
      cell.gates.forEach((p, j) => {
        rect(start, y+box-29, p*width, 12, ruleColours[j])
        start += p*width
      })
    } else {
      const count = cell.state.length
      const cols = Math.ceil(Math.sqrt(count))
      const rows = Math.ceil(count/cols)
      const w = (box+2)/cols, h = (box+2)/rows
      cell.state.forEach((value, j) => {
        rect(x+(j%cols)*w, y+Math.floor(j/cols)*h, w-2, h-2, activationColour(kind, value))
      })
    }
  })
}

function describe(tokens) {
  if (!tokens.length) return 'Type a sequence'
  if (tokens.length > 48) return 'Use 48 tokens or fewer'
  if (tokens.includes('<unk>')) return 'Unknown words share <unk>'
  const [a,l,c,b,m,d,q,n] = tokens
  if (tokens.length !== 8 || n !== 'likes' || m !== n || l !== n || a === b ||
      !names.includes(a) || !names.includes(b) || !colours.includes(c) || !colours.includes(d) ||
      (q !== a && q !== b)) return 'Generalisation probe'
  const total = names.indexOf(a) + names.indexOf(b) + colours.indexOf(c) + colours.indexOf(d)
  return total%4 === 0 ? 'Held-out combination' : 'Training combination'
}

function app({models, interrupted, tokenize, results}) {
  const dualIndex = models.findIndex(m => m.id === 'dual')
  const standard = models[dualIndex]
  let dual = standard
  const field = byId('entry')
  let tokens = [], position = 0, timer = null, playing = false
  let selected = null, showRules = false, changed = false
  let frames = [], words = []
  const probs = {}, predictions = {}
  const initialNote = byId('change').textContent
  const views = ['experiment', 'benchmarks', 'guide']
  for (const view of views) on(view+'Tab', () => {
    pause()
    for (const id of views) {
      show(id, view === id)
      pressed(id+'Tab', view === id)
    }
  })

  benchmark(results)
  for (const word of colours) {
    const row = node(byId('distribution'), 'div', '', 'row')
    const name = node(row, 'span', '', 'colour')
    node(name, 'i', '', 'swatch '+word)
    node(name, 'span', title(word))
    const bar = node(node(row, 'span', '', 'track'), 'b', '', word)
    const num = node(row, 'span', '', 'num')
    probs[word] = {bar, num}
  }
  for (const m of models) {
    const row = node(byId('comparison'), 'div', '', 'row')
    node(row, 'span', m.label)
    const value = node(row, 'span', '', 'colour')
    const dot = node(value, 'i')
    const label = node(value, 'span')
    const num = node(row, 'span', '', 'num')
    predictions[m.id] = {dot, label, num}
  }

  function plot() {
    const snapshot = frames[dualIndex]
    draw('fast', snapshot.fast, showRules, selected)
    draw('slow', snapshot.slow, showRules, selected)
    show('inspector', !!selected)
    if (!selected) return
    const {kind, index} = selected
    const cell = snapshot[kind][index]
    const xy = 'R'+(Math.floor(index/dual.size)+1)+' · C'+(index%dual.size+1)
    const name = kind === 'fast' ? 'Processing' : 'Memory'
    set('inspectTitle', name+' · '+xy+' · RMS '+cell.activity.toFixed(3))
    set('inspectGates', cell.damaged ? 'Cell erased' : cell.gates.length ?
      cell.gates.map((v,i) => 'Rule '+(i+1)+'  '+percent(v)).join('   ·   ') : 'No rule applied yet')
    set('inspectState', 'Channels  '+Array.from(cell.state).map(v => v.toFixed(3)).join('  '))
  }

  function controls() {
    const ended = position >= tokens.length
    set('playText', playing ? 'Pause' : ended ? 'Replay' : 'Play')
    show('playIcon', !playing)
    show('pauseIcon', playing)
    byId('step').disabled = ended
    byId('reset').disabled = position === 0
    byId('clearFast').disabled = byId('sleep').disabled = byId('damage').disabled = position === 0
    byId('undo').disabled = !changed
  }

  function render() {
    frames = models.map(m => m.snapshot())
    plot()
    for (const {word,p} of frames[dualIndex].probabilities) {
      const {bar, num} = probs[word]
      bar.style.width = (100*p)+'%'
      num.textContent = confidence(p)
      num.setAttribute('title', (100*p).toFixed(5)+'%')
    }
    models.forEach((m,i) => {
      const {dot, label, num} = predictions[m.id]
      const {word,p} = frames[i].probabilities[0]
      dot.className = 'swatch '+word
      label.textContent = title(word)
      num.textContent = confidence(p)
      num.setAttribute('title', (100*p).toFixed(5)+'%')
    })
    set('count', position+' / '+tokens.length)
    words.forEach((button,i) => {
      button.className = i === position-1 ? 'current' : i < position ? 'past' : ''
      button.setAttribute('aria-pressed', String(i === position-1))
    })
    controls()
  }

  function pause() {
    if (timer !== null) clearTimeout(timer)
    playing = false
    timer = null
    controls()
  }

  function advance() {
    if (position >= tokens.length) return
    for (const model of models) model.step(tokens[position])
    position += 1
  }

  function seek(target) {
    pause()
    for (const model of models) model.reset()
    position = 0
    changed = false
    set('change', initialNote)
    while (position < target) advance()
    render()
  }

  function tick() {
    timer = null
    if (!playing) return
    advance()
    if (position === tokens.length) playing = false
    render()
    if (playing) timer = setTimeout(tick, Number(byId('speed').value))
  }

  function play() {
    if (position === tokens.length) seek(0)
    playing = true
    tick()
  }

  function validate() {
    const input = tokenize(field.value)
    set('scope', describe(input))
    byId('run').disabled = !input.length || input.length > 48
    return input
  }

  function submit(preview = false) {
    const input = validate()
    if (byId('run').disabled) return
    tokens = input
    set('tokens', '')
    words = tokens.map((token,i) => {
      const button = node(byId('tokens'), 'button', names.includes(token) ? title(token) : token)
      button.setAttribute('aria-label', 'Replay through token '+(i+1)+' '+token)
      button.addEventListener('click', () => seek(i+1))
      return button
    })
    seek(preview ? tokens.length : 0)
    if (!preview) play()
  }

  function intervene(action) {
    pause()
    const before = dual.snapshot().probabilities[0]
    let note
    if (action === 'damage') {
      const fraction = Number(byId('fraction').value)
      dual.damage(fraction)
      note = Math.round(fraction*dual.size*dual.size)+' cells targeted'
    } else if (action === 'clearFast') {
      dual.clearFast()
      note = 'Processing grid cleared'
    } else {
      dual.sleep()
      note = 'One sleep cycle'
    }
    changed = true
    render()
    const after = dual.snapshot().probabilities.find(p => p.word === before.word)
    set('change', note+' · '+title(before.word)+' moved from '+confidence(before.p)+' to '+confidence(after.p)+'.')
  }

  for (const kind of ['fast', 'slow']) {
    const canvas = byId(kind)
    const n = dual.size
    function inspect(x, y) {
      const bound = v => Math.min(n-1, Math.max(0, Math.floor(v)))
      selected = {kind, index:bound(y)*n+bound(x)}
      plot()
    }
    canvas.addEventListener('pointerdown', event => {
      const box = canvas.getBoundingClientRect()
      inspect((event.clientX-box.left)*n/box.width, (event.clientY-box.top)*n/box.height)
    })
    canvas.addEventListener('keydown', event => {
      const i = selected && selected.kind === kind ? selected.index : 0
      let x = i%n, y = Math.floor(i/n)
      if (event.key === 'ArrowUp') y--
      else if (event.key === 'ArrowDown') y++
      else if (event.key === 'ArrowLeft') x--
      else if (event.key === 'ArrowRight') x++
      else if (event.key !== 'Enter' && event.key !== ' ') return
      event.preventDefault()
      inspect(x, y)
    })
  }
  on('close', () => { selected = null; plot() })
  for (const id of ['activation','rules']) on(id, () => {
    showRules = id === 'rules'
    pressed('activation', !showRules)
    pressed('rules', showRules)
    show('activationKey', !showRules)
    show('ruleKey', showRules)
    plot()
  })
  field.addEventListener('input', () => { pause(); validate() })
  field.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      submit()
    }
  })
  byId('examples').addEventListener('change', () => {
    const chooser = byId('examples')
    if (!chooser.value) return
    field.value = examples[chooser.value]
    chooser.value = ''
    submit()
  })
  on('run', () => submit())
  on('play', () => playing ? pause() : play())
  on('step', () => { pause(); advance(); render() })
  on('reset', () => seek(0))
  for (const id of ['damage','sleep','clearFast']) on(id, () => intervene(id))
  for (const id of ['standard','interrupted']) on(id, () => {
    const useInterrupted = id === 'interrupted'
    const next = useInterrupted ? interrupted : standard
    if (dual === next) return
    models[dualIndex] = dual = next
    pressed('standard', !useInterrupted)
    pressed('interrupted', useInterrupted)
    show('mode', useInterrupted)
    seek(position)
    set('change', useInterrupted
      ? 'Interrupted training cleared the fast grid, damaged memory and ran a sleep cycle in half the examples.'
      : 'Standard training kept both grids intact in every example.')
  })
  on('undo', () => seek(position))
  byId('speed').addEventListener('change', () => {
    if (!playing) return
    clearTimeout(timer)
    timer = setTimeout(tick, Number(byId('speed').value))
  })

  submit(true)
  byId('play').disabled = false
  set('backend', portable ? 'SoftN · Local' : dual.backend)
  byId('dot').className = 'ready'
}

loadLab({portable}).then(app).catch(error => {
  set('backend', 'Load failed')
  set('scope', 'Unable to open the models. '+String(error))
  console.error(error)
})
