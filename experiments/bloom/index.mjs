import { model } from './model.mjs';
import { targetBytes } from './target.mjs';

const {size, periods, layers} = model;
const cells = size * size, channels = periods.length * 4;
const features = channels + 8, batch = 512, background = [5, 12, 36];
const directions = [[1,0], [-1,0], [0,1], [0,-1]];

// The displacement from a neighbour to the receiving cell is one step.
// Each (cos, sin) pair rotates by the corresponding signed angle.
const neighbours = directions.map(([dx, dy]) => ({
  dx, dy, offset: dx + size*dy,
  rotation: periods.flatMap(period => [dx,dy].flatMap(d => {
    const angle = d * 2*Math.PI/period;
    return [Math.cos(angle), Math.sin(angle)];
  }))
}));

async function transition(runtime) {
  const nodes = [];
  function op(name, attrs) {
    const id = nodes.length;
    nodes.push({id, op:name, ...attrs});
    return id;
  }
  const input = op('input', {shape:[batch, features]});
  let a = input, width = features;
  for (const layer of layers) {
    const out = layer.bias.length;
    const weights = op('input', {shape:[width,out], data:layer.weight});
    const bias = op('input', {shape:[out], data:layer.bias});
    a = op('matmul', {a, b:weights});
    a = op('add', {a, b:bias});
    if (layer !== layers.at(-1)) a = op('relu', {a});
    width = out;
  }
  a = op('maximum', {a, b:op('input', {shape:[1], data:[0]})});
  a = op('minimum', {a, b:op('input', {shape:[1], data:[1]})});
  const session = await runtime.prepare({version:4, nodes, outputs:[{name:'rgba', id:a}]});
  return {
    async run(rows) {
      const {outputs} = await session.run({inputs:{[input]:rows}});
      return outputs.rgba.data;
    },
    dispose: () => session.dispose()
  };
}

function composite(rgba, scale) {
  const out = new Uint8ClampedArray(4*cells);
  for (let i = 0; i < out.length; i += 4) {
    const opacity = rgba[i+3] * scale;
    for (let c = 0; c < 3; c++)
      out[i+c] = 255 * Math.min(opacity, rgba[i+c]*scale) + background[c]*(1-opacity);
    out[i+3] = 255;
  }
  return out;
}

export async function bloom(runtime) {
  const network = await transition(runtime);
  const active = new Uint8Array(cells);
  const phase = new Float32Array(cells*channels);
  const rgba = new Float32Array(cells*4);
  const firing = new Uint16Array(cells);
  // All updates in a tick read the same snapshot, including across batches.
  const rows = new Float32Array(features*batch*Math.ceil(cells/batch));
  const colours = new Float32Array(cells*4);
  let random, revision = 0;

  function reset(seed = 1) {
    revision++;
    random = seed >>> 0;
    phase.fill(0);
    rgba.fill(0);
    active.fill(0);
    const centre = (cells-1)/2;
    active[centre] = 1;
    for (let j = 0; j < channels; j += 2) phase[centre*channels+j] = 1;
    rgba.set([1, 1, 1, 1], centre*4);
  }

  function erase(x, y, radius) {
    revision++;
    for (let i = 0; i < cells; i++) {
      if ((i%size-x)**2 + (Math.floor(i/size)-y)**2 > radius**2) continue;
      active[i] = 0;
      rgba.fill(0, i*4, i*4+4);
      phase.fill(0, i*channels, i*channels+channels);
    }
  }

  function gather(i, start, silent) {
    const x = i%size, y = Math.floor(i/size), end = start + channels;
    rows.fill(0, start, start+features);
    let count = 0;
    for (const {dx, dy, offset, rotation} of neighbours) {
      if (x-dx<0 || x-dx>=size || y-dy<0 || y-dy>=size) continue;
      const source = i - offset;
      if (!active[source] || silent?.[source]) continue;
      count++;
      for (let c = 0; c < 4; c++) rows[end+4+c] += .25*rgba[source*4+c];
      if (active[i]) continue;
      // A new cell estimates its phase from the surviving neighbours.
      for (let j = 0; j < channels; j += 2) {
        const a = phase[source*channels+j], b = phase[source*channels+j+1];
        const cos = rotation[j], sin = rotation[j+1];
        rows[start+j]   += a*cos - b*sin;
        rows[start+j+1] += a*sin + b*cos;
      }
    }
    if (active[i]) {
      for (let j = 0; j < channels; j++) rows[start+j] = phase[i*channels+j];
      for (let c = 0; c < 4; c++) rows[end+c] = rgba[i*4+c];
    } else if (count) {
      for (let j = start; j < end; j++) rows[j] /= count;
    } else return false;
    return true;
  }

  // Paired interventions can branch from the same mature grid, including
  // the exact state of its random update schedule.
  function snapshot() {
    return {random, active:active.slice(), phase:phase.slice(), rgba:rgba.slice()};
  }

  function restore(state) {
    revision++;
    random = state.random;
    active.set(state.active);
    phase.set(state.phase);
    rgba.set(state.rgba);
  }

  async function step(frozen = null, block = false) {
    const current = revision;
    let n = 0;
    for (let i = 0; i < cells; i++) {
      random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
      // A frozen cell stays readable unless outgoing messages are blocked.
      // Always consume its draw so the rest keep their original firing times.
      if (random < 0x80000000 && !frozen?.[i] &&
          gather(i, n*features, block ? frozen : null)) firing[n++] = i;
    }
    for (let off = 0; off < n; off += batch) {
      const output = await network.run(rows.subarray(off*features, (off+batch)*features));
      if (revision !== current) return;
      colours.set(output.subarray(0, 4*Math.min(batch,n-off)), 4*off);
    }
    for (let k = 0; k < n; k++) {
      const i = firing[k];
      if (!active[i]) {
        active[i] = 1;
        for (let j = 0; j < channels; j++) phase[i*channels+j] = rows[k*features+j];
      }
      for (let c = 0; c < 4; c++) rgba[i*4+c] = colours[k*4+c];
    }
  }

  function signalFrame() {
    // False colour for five of the transported channels. No RGBA readout.
    const out = new Uint8ClampedArray(4*cells);
    for (let i = 0; i < cells; i++) {
      const p = channels*i;
      if (active[i]) {
        out[4*i]   = 104 + 84*phase[p+1] + 18*phase[p+8];
        out[4*i+1] = 128 + 74*phase[p+3] + 32*phase[p+10];
        out[4*i+2] = 184 + 65*phase[p+4];
      } else out.set(background, 4*i);
      out[4*i+3] = 255;
    }
    return out;
  }

  function score() {
    let intersection = 0, union = 0;
    for (let i = 3; i < rgba.length; i += 4) {
      const a = rgba[i], b = targetBytes[i]/255;
      intersection += Math.min(a,b);
      union += Math.max(a,b);
    }
    return intersection / union;
  }

  reset();
  return {
    size, reset, step, erase, score, signalFrame, snapshot, restore,
    readColours: () => rgba.slice(),
    frame: () => composite(rgba, 1),
    target: () => composite(targetBytes, 1/255),
    coverage: () => active.reduce((a,b) => a+b, 0) / cells,
    dispose: () => { revision++; return network.dispose(); }
  };
}
