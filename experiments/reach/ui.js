const get = id => document.getElementById(id);
const field = get('matrix');
const ctx = field.getContext('2d');
const labels = document.querySelectorAll('.depth span');
const navy = '#1a2749';
const colours = {
  via: ['#4b6aff','#5565ff','#635dfc','#765afe','#865afe','#935dfe','#a367ff','#b278ff'],
  near: ['#1795ec','#14a3ed','#0daef3','#0abbae','#0fcdc6','#13d6ce','#34e7cd','#62ffe2']
};
let radius = 2, position = LENGTH, depth = STEPS, prefix = true;
let plain, network, rows, baseline, timer = null, dragging = false;

function dataChanged() {
  plain = propagate(radius,false);
  network = propagate(radius,true);
  setOutput(position);
}

function setOutput(value) {
  position = Math.max(1,Math.min(LENGTH,value));
  baseline = trace(plain,position);
  rows = prefix ? trace(network,position) : baseline;
  draw();
}

function drawGrid() {
  ctx.fillStyle = '#050c24';
  ctx.fillRect(0,0,1536,440);
  ctx.fillStyle = '#101f3d';
  ctx.fillRect(0,depth*40,1536,40);
  for (let t=0; t<=STEPS; t++) {
    const live = t <= depth;
    const y = 40*t+20;
    if (t === depth) labels[t].setAttribute('class','on');
    else labels[t].setAttribute('class','');
    if (live && prefix && t > 0 && t % PERIOD === 0) {
      ctx.fillStyle = '#493485';
      ctx.fillRect(12,y-2,24*(position-1),4);
    }
    for (let i=0; i<LENGTH; i++) {
      const x = i*24+12;
      const active = live && rows[t].inputs[i];
      const local = baseline[t].inputs[i];
      const extra = active && !local;
      const column = i === position-1;
      if (active && t < depth) {
        ctx.fillStyle = column ? '#3c6a79' : extra ? '#312572' : '#064c68';
        ctx.fillRect(x-2,y,4,40);
      }
      if (active && !extra && i === position-baseline[t].count && t>0) {
        ctx.fillStyle = '#66ffe3';
        ctx.fillRect(x-9,y-15,18,30);
      } else if (active) {
        const k = Math.min(7,Math.floor(t*.6 + 2*i/LENGTH));
        ctx.fillStyle = column ? '#d4fff3' : extra ? colours.via[k] : colours.near[k];
        ctx.fillRect(x-9,y-12,18,24);
      } else {
        ctx.fillStyle = !live || i>=position ? '#101c38' : navy;
        ctx.fillRect(x-7,y-8,14,16);
      }
    }
  }
  ctx.fillStyle = '#ffd784';
  ctx.fillRect(24*(position-1)+3,0,18,5);
  ctx.fillRect(24*(position-1)+3,depth*40+35,18,5);
}

function draw() {
  const count = rows[depth].count;
  const local = baseline[depth].count;
  const start = position-count+1;
  const range = count === 1 ? 'Input '+position+' has' : 'Inputs '+start+'–'+position+' have';
  get('near').textContent = String(local);
  get('more').textContent = String(count-local);
  get('total').textContent = count+' / '+LENGTH;
  get('clock').textContent = String(depth);
  get('position').textContent = String(position);
  get('distance').textContent = String(radius);
  get('output').value = String(position);
  get('radius').value = String(radius);
  get('time').value = String(depth);
  get('prefix').setAttribute('aria-pressed',String(prefix));
  get('local').setAttribute('aria-pressed',String(!prefix));
  field.setAttribute('aria-valuenow',String(position));
  const extra=count-local;
  const path=range+' a path to place '+position+'. ';
  let reason;
  if(depth===0)reason='Start with one place. Press Step to add one round of messages.';
  else if(extra>0)reason='Reading all earlier places adds '+extra+' '+(extra===1?'input':'inputs')+' beyond local messages alone.';
  else if(position===1)reason='There are no earlier places. Tap a column further right to give the message room to travel.';
  else if(local===position)reason='Nearby messages already reach the beginning. Extra connections cannot add any more places.';
  else if(prefix&&depth<PERIOD)reason='At step 3 every place can read the whole row to its left.';
  else if(radius===0)reason='Each place reads only itself. Increase the neighbour count to let messages travel.';
  else reason='Each step reaches up to '+radius+' more '+(radius===1?'place':'places')+' to the left. Try reading all earlier places every 3 steps.';
  get('result').textContent=path+reason;
  drawGrid();
}

function pause() {
  if (timer !== null) clearInterval(timer);
  timer = null;
  get('play').textContent = 'Play';
}
function advance() {
  depth = (depth+1) % (STEPS+1);
  draw();
  if (depth === STEPS) pause();
}

get('play').addEventListener('click', () => {
  if (timer !== null) { pause(); return; }
  if (depth === STEPS) { depth = 0; draw(); }
  get('play').textContent = 'Pause';
  timer = setInterval(advance,480);
});
get('step').addEventListener('click', () => { pause(); advance(); });
get('reset').addEventListener('click', () => {
  pause();
  radius = 2;
  position = LENGTH;
  depth = 0;
  prefix = true;
  dataChanged();
});
for (const id of ['local','prefix']) {
  get(id).addEventListener('click', () => {
    prefix = id === 'prefix';
    setOutput(position);
  });
}
for (const kind of ['input','change']) {
  get('output').addEventListener(kind, () => setOutput(Number(get('output').value)));
  get('radius').addEventListener(kind, () => {
    radius = Number(get('radius').value);
    dataChanged();
  });
  get('time').addEventListener(kind, () => {
    pause();
    depth = Number(get('time').value);
    draw();
  });
}
function pick(event) {
  const bounds = field.getBoundingClientRect();
  setOutput(1+Math.floor((event.clientX-bounds.left)*LENGTH/bounds.width));
}
field.addEventListener('pointerdown', event => {
  if (field.setPointerCapture) field.setPointerCapture(event.pointerId);
  dragging = true;
  pick(event);
});
field.addEventListener('pointermove',event=>{ if (dragging) pick(event); });
for (const name of ['pointerup','pointercancel','lostpointercapture','pointerleave']) {
  field.addEventListener(name,()=>{ dragging = false; });
}
field.addEventListener('keydown',event=>{
  const key = event.key.toLowerCase();
  if (key === 'home') setOutput(1);
  else if (key === 'end') setOutput(LENGTH);
  else if (key === 'arrowleft' || key === 'arrowdown' || key === 'a') setOutput(position-1);
  else if (key === 'arrowright' || key === 'arrowup' || key === 'd') setOutput(position+1);
  else return;
  event.preventDefault();
});
dataChanged();
