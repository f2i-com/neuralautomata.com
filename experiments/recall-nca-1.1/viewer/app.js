// Strictly a replay. No inference, invented frames, or time interpolation.
(() => {
  'use strict'
  const byId = id => document.getElementById(id)
  const text = (id, value) => { byId(id).textContent = value }
  const pressed = (button, state) => button.setAttribute('aria-pressed', String(state))
  const node = (parent, tag, label, cls) => {
    const n = document.createElement(tag)
    if (label != null) n.textContent = label
    if (cls) n.className = cls
    parent.append(n)
    return n
  }
  const colours = ['red','blue','green','gold']
  const swatches = ['#df404d','#2460f4','#009966','#d9950c']
  const rules = ['#315cff','#00957e','#cd571c','#7d46c7','#d1277b','#93610d','#0072a4','#5b6544']
  const title = s => s.charAt(0).toUpperCase() + s.slice(1)
  const pct = v => (100*v).toFixed(1)+'%'
  const number = v => v === 0 ? '0' : v < .001 ? v.toExponential(2) : v.toFixed(4)
  const best = arr => arr.indexOf(Math.max(...arr))
  const heat = (rgb, frac) => 'rgb('+rgb.map((v,i) => Math.round([240,244,251][i]*(1-frac)+v*frac)).join(',')+')'
  // Reserve the palest shade for exact zeros, with one fixed scale for both roles.
  const diffScale = v => v > 0 ? Math.min(1,.09+.91*Math.max(0,Math.log10(v)+8)/(8+Math.log10(2))) : 0
  const fields = [
    {key:'diff', label:'Query effect', colour:[17,52,183]},
    {key:'fast', label:'Processing', colour:[23,78,246]},
    {key:'slow', label:'Memory', colour:[0,121,104]},
    {key:'signal', label:'Signal', colour:[113,58,202]},
    {key:'gates', label:'Rules'}
  ]
  function start({models, memory}) {
    let model = models.find(m => m.id === 'dual') || models[models.length-1]
    let example = 0, alternate = false, cut = false
    let tick = 14, cell = 15, field = fields[0], timer = null
    const select = byId('model')
    models.forEach(m => {node(select,'option',m.label).value = m.id})
    select.value = model.id
    model.examples.forEach((ex,i) => {node(byId('example'),'option',ex.label).value = String(i)})
    const group = m => m.examples[example]
    const getFrames = (m, other = alternate) => {
      const e = group(m)
      return cut ? (other ? e.cutOtherFrames : e.cutFrames) : (other ? e.otherFrames : e.frames)
    }
    const names = () => [group(model).tokens[6], group(model).otherTokens[6]]
    const answer = (other = alternate) => other ? group(model).otherAnswer : group(model).answer
    const signals = models.flatMap(m => m.examples.flatMap(e =>
      [e.frames,e.otherFrames,e.cutFrames,e.cutOtherFrames].flatMap(rows =>
        rows.map(r => Math.max(...(r.signal || [0]))))))
    const signalMax = Math.max(1, Math.ceil(Math.max(...signals)))
    const scale = (key, v) => key === 'diff' ? diffScale(v) : Math.min(1,v / (key==='signal' ? signalMax : 1))
    function paint(el, type, value) {
      const rule = type.key === 'gates'
      const t = rule ? 1 : scale(type.key, value)
      el.style.setProperty('--heat',rule ? rules[best(value)] : heat(type.colour,t))
      el.style.setProperty('--type',t > .55 ? 'white' : '#142542')
    }

    const cells = Array.from({length:16}, (_,i) => {
      const b = node(byId('grid'),'button')
      b.onclick = () => {cell = i; renderGrid()}
      return b
    })
    const tabs = fields.map(f => {
      const b = node(byId('fields'),'button')
      const mini = node(b,'span',null,'mini')
      const blocks = cells.map(() => node(mini,'i'))
      node(b,'span',f.label)
      b.onclick = () => {field = f; renderGrid()}
      return {f,b,blocks}
    })
    const ticks = Array.from({length:15}, (_,i) => {
      const b = node(byId('strip'),'button')
      if (i>=8) b.dataset.blank = 'true'
      b.onclick = () => seek(i)
      return b
    })
    const probability = colours.map((word,j) => {
      const line = node(byId('prob'),'div')
      line.style.setProperty('--rule',swatches[j])
      const label = node(line,'span',null,'swatch')
      node(label,'i')
      node(label,'span',title(word))
      const fill = node(node(line,'span',null,'track'),'b')
      return {fill, label:node(line,'span',null,'number')}
    })
    const head = node(byId('compareHeader'),'tr')
    node(head,'th','Model')
    const person = [node(head,'th'),node(head,'th')]
    const compare = models.map(m => {
      const row = node(byId('compareRows'),'tr')
      node(row,'td',m.label)
      return {row, m, guesses:[node(row,'td'),node(row,'td')]}
    })

    function renderGrid() {
      const r = getFrames(model)[tick]
      if (!r[field.key]) field = fields[0]
      text('fieldTitle', field.label)
      text('cornerName', field.key === 'gates' ? 'Top rule' : 'RMS')
      const scaleText = field.key === 'diff' ? '10⁻⁸ – 2 · log' : field.key === 'gates' ?
        'Processing rules' : '0 – '+(field.key === 'signal' ? signalMax : 1)+' · linear'
      text('gridScale',scaleText)
      let distance = -1
      r.diff.forEach((v,i) => {if(v>0) distance = Math.max(distance,Math.floor(i/4)+i%4)})
      byId('reach').classList.toggle('cut', cut)
      text('reach', cut ? 'Links cut from tick 1' : distance < 0 ? 'No query effect yet' :
        distance === 0 ? 'At input only' : 'Reached '+distance+' of 6 hops')
      tabs.forEach(({f,b,blocks}) => {
        b.hidden = !r[f.key]
        pressed(b, f === field)
        if (!b.hidden) blocks.forEach((block,i) => paint(block,f,r[f.key][i]))
      })
      cells.forEach((b,i) => {
        const v = r[field.key][i]
        const gates = field.key === 'gates'
        const val = gates ? 'R'+(1+best(v)) : v === 0 ? '0' : v < .001 ? v.toExponential(0) : v.toFixed(3)
        const coord = 'Row '+(Math.floor(i/4)+1)+', column '+(1+i%4)
        b.textContent = val
        b.title = coord+' · '+field.label+' '+(gates ? val : number(v))
        b.setAttribute('aria-label', b.title)
        pressed(b,i===cell)
        paint(b,field,v)
      })
      const site = cell === 15 ? 'Readout' : cell === 0 ? 'Input' : 'Cell'
      text('location', site+' · R'+(Math.floor(cell/4)+1)+' C'+(1+cell%4))
      text('cellValue',field.key==='gates' ? 'Top weight '+pct(Math.max(...r.gates[cell])) :
        'RMS '+number(r[field.key][cell]))
      text('gateBar','')
      text('gateValues','')
      r.gates[cell].forEach((v,j) => {
        const segment = node(byId('gateBar'),'i')
        segment.style.setProperty('--rule',rules[j])
        segment.style.flex = v+' 1 0px'
        const label = node(byId('gateValues'),'span')
        label.style.setProperty('--rule',rules[j])
        node(label,'i')
        node(label,'span','Rule '+(j+1)+' · '+pct(v))
      })
    }

    function chart(frames) {
      const svg = byId('chart')
      svg.replaceChildren()
      function part(tag, attrs) {
        const el = document.createElementNS('http://www.w3.org/2000/svg',tag)
        for (const [k,v] of Object.entries(attrs)) el.setAttribute(k, String(v))
        svg.append(el)
        return el
      }
      const x = i => 10+20*i
      const y = v => 60-54*diffScale(v)
      part('rect',{x:x(12)-10,y:0,width:60,height:66,fill:'#dce6ff'})
      for (const i of [6,12]) part('line',{x1:x(i),x2:x(i),y1:0,y2:64,stroke:'#899cbd','stroke-dasharray':'3 3'})
      frames.forEach((r,i) => {
        const bar = part('rect',{x:x(i)-6,width:12,y:y(r.diff[15]),height:Math.max(2,61-y(r.diff[15])),rx:1.5,
          fill:i===tick?'#174ef6':r.diff[15]>0?'#7291ef':'#a8b7cd'})
        const label = document.createElementNS('http://www.w3.org/2000/svg','title')
        label.textContent = 'Tick '+(i+1)+' · RMS '+number(r.diff[15])
        bar.append(label)
      })
      part('circle',{cx:x(tick),cy:y(frames[tick].diff[15])-2,r:3.2,fill:'#174ef6'})
      text('effect',number(frames[tick].diff[15]))
    }

    function render() {
      const e = group(model)
      const words = alternate ? e.otherTokens : e.tokens
      const frames = getFrames(model)
      const r = frames[tick]
      byId('askA').textContent = title(e.tokens[6])
      byId('askB').textContent = title(e.otherTokens[6])
      pressed(byId('askA'), !alternate)
      pressed(byId('askB'), alternate)
      text('source','Recorded seed '+model.seed+' · '+model.label)
      text('modelName',model.label)
      text('description', model.description)
      text('context','Only the queried name changes. Try tick 7, then advance six steps. Tick 13 is the first time the far corner can respond. The bars under the grid show the selected cell’s processing rules.')
      ticks.forEach((b,i) => {
        b.textContent = i>=8 ? '· '+(i-7) : (colours.includes(words[i]) || words[i]==='likes' ? words[i] : title(words[i]))
        b.title = 'Tick '+(i+1)+' · '+(i>=8 ? 'Silent update '+(i-7) : words[i])
        b.setAttribute('aria-label', b.title)
        b.classList.toggle('past',i<tick)
        pressed(b,i===tick)
      })
      text('tick','Tick '+(tick+1)+' / 15 · '+(tick<8 ? words[tick] : 'silent'))
      byId('back').disabled = tick===0
      byId('step').disabled = tick===14
      const playing = timer != null
      const play = byId('play')
      play.querySelector('span').textContent = playing ? 'Pause' : tick===14 ? 'Replay' : 'Play'
      play.querySelector('path').setAttribute('d',playing ? 'M5 4h3v12H5zM12 4h3v12h-3z':'M5 3.5l11 6.5-11 6.5Z')
      renderGrid()
      text('question',title(words[6])+' likes…')
      text('expected','Target · '+title(answer()))
      probability.forEach(({fill,label},j) => {
        const p = r.prob[j]
        fill.style.width = p*100+'%'
        label.textContent = p>.999&&p<1 ? '>99.9%' : p>0&&p<.001 ? '<0.1%' : pct(p)
        label.title = (p*100).toFixed(6)+'%'
      })
      chart(frames)
      text('timing', tick === 14 ? 'Final answer' : 'Intermediate')
      names().forEach((s,j) => {person[j].textContent = title(s)})
      compare.forEach(({m,row,guesses}) => {
        row.classList.toggle('selected', model === m)
        guesses.forEach((td,j) => {
          const probs = getFrames(m,!!j)[tick].prob
          const index = best(probs)
          td.replaceChildren()
          const chip = node(td,'span',null,'swatch')
          chip.style.setProperty('--rule',swatches[index])
          node(chip,'i')
          node(chip,'span',title(colours[index]))
          if (colours[index] === answer(!!j)) node(td,'span','✓','answer')
          td.title = title(colours[index])+' '+pct(probs[index])+' · Expected '+title(answer(!!j))
        })
      })
    }

    function pause() { clearTimeout(timer); timer = null }
    function seek(i) {pause(); tick=Math.max(0,Math.min(14,i)); render()}
    function play() {
      if (tick === 14) tick = 0
      timer = setTimeout(() => {
        tick++
        if (tick === 14) seek(14)
        else play()
      },Number(byId('speed').value))
      render()
    }
    select.onchange = () => {model = models.find(m=>m.id===select.value); render()}
    byId('example').onchange = ev => {example=Number(ev.target.value); render()}
    byId('askA').onclick = () => {alternate=false; render()}
    byId('askB').onclick = () => {alternate=true; render()}
    byId('cut').onchange = ev => {cut=ev.target.checked; render()}
    byId('play').onclick = () => timer == null ? play() : seek(tick)
    byId('speed').onchange = () => {if(timer!=null){pause(); play()}}
    byId('step').onclick = () => seek(tick+1)
    byId('back').onclick = () => seek(tick-1)

    const nav = document.querySelectorAll('nav button')
    nav.forEach(button => {
      button.onclick = () => {
        seek(tick)
        nav.forEach(tab => {
          pressed(tab,tab===button)
          byId(tab.getAttribute('aria-controls')).hidden = tab!==button
        })
      }
    })
    models.forEach(m => {
      const row = node(byId('scores'),'tr')
      node(row,'td',m.label)
      for (const [value, colour] of [[m.accuracy,'#174ef6'],[m.paired,'#008775'],[m.cutAccuracy,'#8391a8']]) {
        const td = node(row,'td',pct(value))
        const bar = node(node(td,'span',null,'track'),'b')
        bar.style.setProperty('--rule',colour)
        bar.style.width = (100*value)+'%'
      }
      const seeds = node(row,'td',String(m.seeds.length))
      seeds.title = m.seeds.join(', ')
    })
    memory.forEach(m => {
      const row = node(byId('memoryScores'),'tr')
      node(row,'td',m.label)
      m.values.forEach(v => node(row,'td',pct(v)))
    })
    text('summary','Each number is the arithmetic mean over the listed number of seeds. All seeds use the same questions. The replay shows one checkpoint per model. The older model averages four neighbours. The newer grids receive messages from the north and west.')
    render()
    byId('lab').hidden = false
    byId('loading').hidden = true
  }
  try {start(window.TRACES)}
  catch(error) {
    text('loading','Unable to load the recorded trials. Check that traces.js is present and rebuild the viewer.')
    console.error(error)
  }
})()
