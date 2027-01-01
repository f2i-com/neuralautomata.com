// Both backends evaluate the exported learned affine maps. No fact parser or lookup.
import bundle from './weights.mjs';

function unpack(record) {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const raw = new Uint8Array(Math.floor(record.data.length * 3 / 4));
  let carry = 0, bits = 0, offset = 0;
  for (let i = 0; i < record.data.length; i++) {
    const v = abc.indexOf(record.data[i]);
    if (v < 0) break;
    carry = (carry << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      raw[offset++] = (carry >> bits) & 255;
    }
  }
  const w = {};
  let pos = 0;
  for (const [key, length] of record.specs) {
    w[key] = new Float32Array(raw.buffer, pos, length);
    pos += length * 4;
  }
  if (pos !== offset) throw Error('Incomplete checkpoint');
  return w;
}

const zero = n => new Float32Array(n);
function softmax(arr) {
  const top = Math.max(...arr);
  const p = Array.from(arr, v => Math.exp(v - top));
  const den = p.reduce((a,b) => a + b, 0);
  return p.map(v => v / den);
}

// The same transposed product as ZIPP's bmm_t, for a portable SoftN guest.
function product(a, b, m, k, n) {
  const y = zero(m*n);
  for (let i=0; i<m; i++) for (let j=0; j<n; j++) {
    let s = 0;
    for (let l=0; l<k; l++) s += a[i*k+l] * b[j*k+l];
    y[i*n+j] = s;
  }
  return y;
}

async function zipp(bytes) {
  if (!bytes) {
    const response = await fetch(new URL('./zipp/kernels.wasm', import.meta.url));
    if (!response.ok) throw Error('Missing ZIPP kernels');
    bytes = await response.arrayBuffer();
  }
  const {instance} = await WebAssembly.instantiate(bytes, {});
  const e = instance.exports, start = Number(e.__heap_base.value);
  return (a,b,m,k,n) => {
    const len = a.length + b.length + m*n;
    const extra = start + 4*len - e.memory.buffer.byteLength;
    if (extra > 0) e.memory.grow(Math.ceil(extra/65536));
    const slab = new Float32Array(e.memory.buffer, start, len);
    slab.set(a);
    slab.set(b, a.length);
    e.bmm_t(start, start+4*a.length, start+4*(a.length+b.length), 1,m,k,n,0,0);
    return slab.slice(a.length+b.length);
  };
}

function create(record, multiply) {
  const w = unpack(record);
  const {width:c, size, rules:k, dual, rate, steps, neighbours, coarse} = record.config;
  if (coarse || neighbours !== 4) throw Error('This viewer expects equal grids with four neighbours');
  const count = size*size;
  const near = [];
  for (let i=0; i<count; i++) {
    const list = [];
    if (i >= size) list.push(i-size);
    if (i < count-size) list.push(i+size);
    if (i % size) list.push(i-1);
    if (i % size < size-1) list.push(i+1);
    near.push(list);
  }
  let fast, slow, damageIndex;
  function empty() {
    return {s:zero(count*c), gate:[], holes:zero(count)};
  }
  function reset() {
    fast = empty();
    slow = dual ? empty() : null;
    damageIndex = 0;
  }
  reset();

  function field(old, name, inputs, speed) {
    const b = w[name+'.net.bias'], n = b.length;
    const features = c*(2+inputs.length);
    const x = zero(count*features);
    for (let i=0; i<count; i++) {
      const offset = i*features;
      for (let j=0; j<c; j++) {
        x[offset+j] = old.s[i*c+j];
        let sum = 0;
        for (const nb of near[i]) sum += old.s[nb*c+j];
        x[offset+c+j] = sum*.25;
        for (let l=0; l<inputs.length; l++) x[offset+(2+l)*c+j] = inputs[l][i*c+j];
      }
    }
    const z = multiply(x,w[name+'.net.weight'],count,features,n);
    const next = empty();
    for (let i=0; i<count; i++) {
      const row = i*n;
      for (let j=0; j<n; j++) z[row+j] += b[j];
      const mix = k === 1 ? [1] : softmax(z.slice(row+c,row+c+k));
      next.gate.push(mix);
      const start = row+c+(k === 1 ? 0 : k);
      for (let j=0; j<c; j++) {
        const prev = old.s[i*c+j], gate = 1/(1+Math.exp(-z[row+j]));
        let update = 0;
        for (let r=0; r<k; r++) update += mix[r]*Math.tanh(z[start+r*c+j]);
        next.s[i*c+j] = prev + speed*gate*(update-prev);
      }
    }
    return next;
  }

  function step(word) {
    const id = Math.max(bundle.words.indexOf(word.toLowerCase()), 0);
    const pulse = zero(count*c);
    for (let j=0; j<pulse.length; j++) pulse[j] = w['embed.weight'][id*c+j%c]*w.spatial[j];
    for (let t=0; t<steps; t++) fast = field(fast, 'fast', dual ? [pulse,slow.s] : [pulse], 1);
    if (dual) slow = field(slow, 'slow', [fast.s, pulse], rate);
  }
  function sleep() {
    if (!dual) return;
    const rest = zero(count*c);
    for (let i=0; i<count; i++) rest.set(w.rest, i*c);
    slow = field(slow, 'slow', [zero(count*c), rest], rate);
  }
  function damage(fraction) {
    if (!dual) return;
    if (!(fraction >= 0 && fraction <= 1)) throw Error('Invalid damage fraction');
    for (let j=0; j<Math.round(count*fraction); j++) {
      const i = (3+5*damageIndex++)%count;
      slow.s.fill(0,i*c,(i+1)*c);
      slow.holes[i] = 1;
    }
  }
  function cells(grid) {
    if (!grid) return null;
    const list = [];
    for (let i=0; i<count; i++) {
      const state = Array.from(grid.s.slice(i*c,(i+1)*c));
      const activity = Math.sqrt(state.reduce((a,v) => a+v*v,0)/c);
      list.push({state, activity, gates:(grid.gate[i] || []).slice(), damaged:!!grid.holes[i]});
    }
    return list;
  }
  function snapshot() {
    const read = zero(dual ? c*2 : c);
    for (let i=0; i<count; i++) for (let j=0; j<c; j++) {
      read[j] += fast.s[i*c+j]/count;
      if (dual) read[c+j] += slow.s[i*c+j]/count;
    }
    const bias = w['readout.bias'];
    const out = multiply(read, w['readout.weight'], 1,read.length,bias.length);
    for (let j=0; j<out.length; j++) out[j] += bias[j];
    const probabilities = softmax(out).map((p,i) => ({word:bundle.colors[i], p}));
    probabilities.sort((a,b) => b.p-a.p);
    return {fast:cells(fast), slow:cells(slow), probabilities};
  }
  function clearFast() { fast = empty(); }
  return {id:record.id === 'interrupted' ? 'dual' : record.id, label:record.label, seed:record.seed, size, channels:c, rules:k,
          backend:multiply === product ? 'Portable JS' : 'ZIPP · WASM',
          step, reset, sleep, damage, snapshot, clearFast};
}

export async function loadLab({portable=false, wasmBytes}={}) {
  let multiply = product;
  if (!portable) {
    try { multiply = await zipp(wasmBytes); }
    catch (e) {
      if (wasmBytes) throw e;
      console.warn('ZIPP unavailable, using local JS', e);
    }
  }
  function tokenize(text) {
    return (text.toLowerCase().match(/[a-z]+/g) || []).map(w => bundle.words.includes(w) ? w : '<unk>');
  }
  const models = bundle.records.map(r => create(r, multiply));
  const interrupted = models.pop();
  return {models, interrupted, tokenize, results:bundle.results};
}
