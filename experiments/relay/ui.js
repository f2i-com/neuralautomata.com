// pack.py prepends network.mjs. All graphics are drawn from live cell state.
const el = id => document.getElementById(id)
const canvas=el('field')
const ctx=canvas.getContext('2d')
const world=circuit()
const reduce=window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
let running=!reduce
let cursor=-1
const colours=['#408aff','#9876ff','#42dbc9']
const lights=['#58dfff','#c7a6ff','#75ffe0']
const box=(x,y,z)=>[320+32*(x-y-2),400+6.85*(x+y-8)-151*z]
const loc=id=>box(...point(id))
const positions=Array.from({length:N},(_,i)=>loc(i))
const base='#050c24', mint='#71ffe1', amber='#ffc758', coral='#ff6682'
const purple='#ad84ff'
function polygon(vertices,fill,border,size=1) {
  ctx.beginPath()
  ctx.moveTo(vertices[0][0],vertices[0][1])
  for(let i=1;i<vertices.length;i++) ctx.lineTo(vertices[i][0],vertices[i][1])
  ctx.closePath()
  ctx.fillStyle=fill
  ctx.fill()
  if(border) {
    ctx.strokeStyle=border
    ctx.lineWidth=size
    ctx.stroke()
  }
}
function line(a,b,colour,width=1) {
  ctx.beginPath()
  ctx.moveTo(a[0],a[1])
  ctx.lineTo(b[0],b[1])
  ctx.lineWidth=width
  ctx.strokeStyle=colour
  ctx.stroke()
}
function circle(x,y,r,fill) {
  ctx.beginPath()
  ctx.arc(x,y,r,0,Math.PI*2)
  ctx.fillStyle=fill
  ctx.fill()
}
function label(text,x,y,colour,size=14) {
  ctx.font='bold '+size+'px Geist, Arial, sans-serif'
  ctx.fillStyle=colour
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.fillText(text,x,y)
}
function surface(z) {
  const front=box(-.5,6.5,z), back=box(10.5,-.5,z)
  const north=box(-.5,-.5,z), south=box(10.5,6.5,z)
  const below=p=>[p[0],p[1]+8]
  polygon([front,south,below(south),below(front)],'#162957',colours[z]+'75')
  polygon([south,back,below(back),below(south)],'#101b42',colours[z]+'75')
  polygon([front,north,back,south],'#0a1838',colours[z],1.4)
  for (let y=0;y<Y;y++) {
    for (let x=0;x<X;x++) {
      const c=box(x,y,z), v=c[0], h=c[1]
      const live=world.arrival[at(x,y,z)]>=0
      const phase=world.phased && ((x+y+world.tick)&1)===0
      const tile=[[v-30,h],[v,h-6.3],[v+30,h],[v,h+6.3]]
      polygon(tile,live?colours[z]+'3c':phase?colours[z]+'1c':'#101f42','#21365c',.55)
      if (!links[at(x,y,z)].length) circle(v,h,1.7,colours[z]+'75')
    }
  }
}
function liftX(i) {
  return positions[bridges[i][0]][0]+(i===0?-14:14)
}
function trace(edge) {
  const {a,b,bridge}=edge
  const p=positions[a],q=positions[b]
  const inactive=world.blocked[a] || world.blocked[b] || (bridge && !world.enabled[bridge-1])
  const routed=world.route[a]&&world.route[b] && (world.parent[a]===b || world.parent[b]===a)
  const active=world.arrival[a]>=0 && world.arrival[b]>=0
  const waiting=world.pending[a]===b||world.pending[b]===a
  const layer=point(b)[2]
  const idle=bridge===2?purple:colours[layer]
  const stroke=routed?mint:waiting?amber:active?lights[layer]:idle
  if (bridge) {
    const x=liftX(bridge-1)
    const path=[p,[x,p[1]-12],[x,q[1]+12],q]
    const tube=(col,w)=>{
      for(let i=1;i<path.length;i++)line(path[i-1],path[i],col,w)
    }
    tube('#07112f',12)
    tube(inactive?'#552643':idle+'55',9)
    tube(base,5)
    if(inactive) {
      for(let j=0;j<12;j++)line([x,p[1]-12-j*11],[x,p[1]-16-j*11],coral,2)
    }else{
      tube(stroke,routed?5:3.4)
      if(routed)tube('#efffff',1.6)
    }
    return
  }
  if (inactive)return
  if (routed || waiting) line(p,q,stroke+'30',12)
  line(p,q,stroke,routed?5:waiting||active?3.4:2)
  if (routed) line(p,q,'#efffff',1.6)
}
function relayDot(id) {
  const [x,y]=positions[id], z=point(id)[2]
  const age=world.arrival[id]<0?-1:world.tick-world.arrival[id]
  const pin=id===INPUT||id===OUTPUT
  const via=bridges.some(pair=>pair[0]===id || pair[1]===id)
  const waiting=world.pending[id]>=0, blocked=world.blocked[id]
  const bright=age===0 || pin || waiting || world.route[id]
  const colour=blocked?coral:waiting?amber:world.route[id]||age===0?mint:age>0?lights[z]:colours[z]
  if(bright) {
    circle(x,y,pin?24:13,colour+'18')
    circle(x,y,pin?18:9,colour+'2f')
  }
  const r=pin?11:via?8:blocked?7:bright?5.8:4.8
  circle(x,y,r+1.4,base)
  circle(x,y,r,colour)
  if (pin||via||blocked)circle(x,y,r-2.4,base)
  if (blocked) {
    line([x-5,y-5],[x+5,y+5],coral,2.6)
    line([x-5,y+5],[x+5,y-5],coral,2.6)
  } else if (bright||via||pin)circle(x,y,pin?5:via?3.5:2.8,bright?'#fff':colour)
  else if (age<0)circle(x,y,2.7,base)
}
function marker(i) {
  const b=bridges[i]
  const x=liftX(i), y=positions[b[0]][1]-75
  const on=world.enabled[i]
  const col=on?(i===0?'#559cff':purple):coral
  circle(x,y,15,base)
  circle(x,y,13,col)
  circle(x,y,11,'#121c43')
  label(i===0?'A':'B',x,y+.5,on?'#ffffff':coral,15)
}
function render() {
  ctx.fillStyle=base
  ctx.fillRect(0,0,640,500)
  ctx.lineCap='round'
  ctx.lineJoin='round'
  for(const z of [2,1,0]) surface(z)
  for(const edge of edges) trace(edge)
  for(const id of nodes) relayDot(id)
  marker(0)
  marker(1)
  let c=positions[INPUT]
  line([c[0],c[1]+15],[c[0],c[1]+32],'#5788cb',1.8)
  label('SENSOR',c[0],c[1]+48,'#aedaff',15)
  c=positions[OUTPUT]
  line([c[0],c[1]-15],[c[0],c[1]-32],'#4b978f',1.8)
  label('MOTOR',c[0],c[1]-48,'#95ffe9',15)
  if (cursor>=0) {
    const [x,y]=positions[nodes[cursor]]
    ctx.beginPath()
    ctx.arc(x,y,14,0,Math.PI*2)
    ctx.strokeStyle='#fff'
    ctx.lineWidth=2
    ctx.stroke()
  }
  el('phase').textContent=world.phased?(world.tick%2?'Second group':'First group'):'Both groups'
  el('buffer').textContent=world.waiting?world.waiting+' buffered':''
  el('count').textContent='Step '+world.tick
  el('active').textContent=world.fired+' / '+nodes.length+' fired'
  el('play').textContent=world.done?'Send again':running?'Pause':'Play'
  el('arrival').textContent=world.arrival[OUTPUT]>=0?world.arrival[OUTPUT]+' steps':world.done?'No route':'In transit'
  let hint=world.phased?'Follow the bright dots upwards. The two groups take turns, so each climb adds a step of waiting.':'Both groups can now light up each step. A climb takes the same time as a move across a layer.'
  if(world.done) {
    if (world.arrival[OUTPUT]<0) hint=!world.enabled[0]&&!world.enabled[1]
      ?'Both bridges are off. The pulse cannot leave the bottom layer. Switch A or B on to restore a path.'
      :'A cut has blocked the way. Tap a pink dot to reconnect it, or press Reset and Play for the original trip.'
    else {
      let hops=0
      for(let id=OUTPUT;id!==INPUT;id=world.parent[id])hops++
      const waits=world.tick-hops
      const delta=world.tick-34
      const comparison=delta===0?'Same time as the original trip.':Math.abs(delta)+' steps '+(delta>0?'slower':'faster')+' than the original trip.'
      hint=hops+' moves and '+waits+' waits. '+comparison+' '+(world.enabled[0]?'Tap a dot to cut its connection.':world.enabled[1]?'Turn off B as well. Can the pulse still get through?':'Turn A on to restore the shortcut.')
    }
  }
  if(el('hint').textContent!==hint)el('hint').textContent=hint
  el('direct').setAttribute('aria-pressed',String(world.enabled[0]))
  el('outer').setAttribute('aria-pressed',String(world.enabled[1]))
  el('phases').setAttribute('aria-pressed',String(world.phased))
}
function advance() {
  world.step()
  if (world.done) running=false
  render()
}
function restart() {
  world.send()
  running=!reduce
  if(reduce)while(!world.done)world.step()
  render()
}
function toggleBridge(i) {
  world.enabled[i]=!world.enabled[i]
  restart()
}
function toggleRelay(id) {
  if(id===INPUT||id===OUTPUT)return
  world.blocked[id]=1-world.blocked[id]
  restart()
}
el('play').addEventListener('click',()=>{
  if(world.done)world.send()
  running=!running
  render()
})
el('step').addEventListener('click',()=>{
  running=false
  if(world.done)world.send()
  advance()
})
el('reset').addEventListener('click',()=>{
  world.reset()
  running=false
  cursor=-1
  render()
})
el('direct').addEventListener('click',()=>toggleBridge(0))
el('outer').addEventListener('click',()=>toggleBridge(1))
el('phases').addEventListener('click',()=>{
  world.phased=!world.phased
  restart()
})
canvas.addEventListener('pointerdown',event=>{
  const rect=canvas.getBoundingClientRect()
  const x=(event.clientX-rect.left)*640/rect.width, y=(event.clientY-rect.top)*500/rect.height
  cursor=-1
  for(let i=0;i<2;i++){
    const p=positions[bridges[i][0]]
    if ((x-liftX(i))**2+(y-p[1]+75)**2<=20**2) {
      toggleBridge(i)
      return
    }
  }
  let closest=-1, distance=15*15
  for(const id of nodes) {
    const p=positions[id]
    const d=(x-p[0])**2+(y-p[1])**2
    if(d<distance) {closest=id;distance=d}
  }
  if(closest>=0)toggleRelay(closest)
})
canvas.addEventListener('keydown',event=>{
  const key=event.key
  if(key==='ArrowRight'||key==='ArrowDown') cursor=(cursor+1)%nodes.length
  else if(key==='ArrowLeft'||key==='ArrowUp')cursor=(cursor<=0?nodes.length:cursor)-1
  else if((key===' '||key==='Enter')&&cursor>=0)toggleRelay(nodes[cursor])
  else return
  event.preventDefault()
  render()
})
canvas.addEventListener('blur',()=>{cursor=-1;render()})
ctx.scale(2,2)
restart()
setInterval(()=>{if(running)advance()},120)
