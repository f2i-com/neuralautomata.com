// Every reader has an identity (the output cell) and a requested tile.
// Only the local strategy consults the tile. The global reader uses its
// identity to combine the other three rows of one shared memory.
export const modes = ['local', 'shared', 'fixed', 'none'];
const quadrants = [0, 1, 2, 3];
const zero = [0, 0, 0, 0];

function random(seed) {
  let n = seed >>> 0;
  return () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let z = Math.imul(n ^ (n >>> 15), n | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return (z ^ (z >>> 14)) >>> 0;
  };
}

// The same seed emits the same trial across modes. The cue generator,
// write order and relay disturbances have separate random streams.
function trial(seed) {
  const draw = random(seed);
  const shuffle = random(seed ^ 0x573a4d17);
  const cues = [], order = quadrants.slice();
  while (cues.length < 4) {
    const byte = 1 + Math.floor(draw() * 255 / 4294967296);
    if (!cues.includes(byte)) cues.push(byte);
  }
  for (let i = 3; i > 0; i--) {
    const j = Math.floor(shuffle() * (i + 1) / 4294967296);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { cues, order, relay: random(seed ^ 0x36ae45fb) };
}

// Mirror the triangular key to make an eightfold, 9 × 9 pixel glyph.
// Each of the eight data bits has a distinct orbit. Zero means blank.
const key = [
  [0],
  [1, 2],
  [3, 4, 5],
  [6, 7, 0, 1],
  [2, 3, 5, -1, -1]
];
export function glyph(byte) {
  const pixels = new Uint8Array(81);
  for (let i = 0; i < 81; i++) {
    const x = Math.abs(i % 9 - 4), y = Math.abs(Math.floor(i / 9) - 4);
    const bit = key[Math.max(x,y)][Math.min(x,y)];
    if (bit >= 0) pixels[i] = (byte >>> bit) & 1;
  }
  return pixels;
}

// Clockwise neighbour copy followed by a possible independent bit flip.
// Shared storage is a lossless linear mixing over bits. XOR of the other
// three bytes is its own inverse when applied to all four output slots.
function portable(slots, move, faults, tick, mode, requests) {
  const state = slots.map((v, i) =>
    (((move ? (v << 1) | (v >>> 7) : v) & 255) ^ faults[i]));
  const p = tick & 7;
  const aligned = state.map(v => ((v >>> p) | (v << (8 - p))) & 255);
  const all = aligned[0] ^ aligned[1] ^ aligned[2] ^ aligned[3];
  const decoded = quadrants.map(i => {
    if (mode === 'shared') return all ^ aligned[i];
    if (mode === 'fixed') return aligned[0];
    if (mode === 'none') return 0;
    return aligned[requests[i]];
  });
  return {state, decoded};
}

function unpack(bytes) {
  const data = new Float32Array(32);
  for (let i = 0; i < 32; i++) data[i] = (bytes[i >>> 3] >>> (i & 7)) & 1;
  return data;
}
function pack(data) {
  const bytes = [0, 0, 0, 0];
  for (let i = 0; i < 32; i++) bytes[i >>> 3] |= data[i] << (i & 7);
  return bytes;
}

async function prepare(runtime) {
  const nodes = [];
  const op = (name, spec) => {
    const id = nodes.length;
    nodes.push({ id, op: name, ...spec });
    return id;
  };
  const input = (...shape) => op('input', { shape });
  const scalar = value => op('input', { shape:[1], data:[value] });
  const bin = (name,a,b) => op(name,{a,b});
  const turn = (a,b) => op('index_select',{a,b,axis:1});
  const board = input(4,8), copy = input(8), faults = input(4,8);
  const align = input(8), routing = input(4,4);
  // (bit - flip)^2 is XOR for binary inputs. A two-ReLU network gives
  // parity of each routed sum (0..3), with no rounding or thresholds.
  const diff = bin('sub',turn(board,copy),faults);
  const state = bin('mul',diff,diff);
  const sums = bin('matmul',routing,turn(state,align));
  const one = scalar(1), two = scalar(2);
  const hinge = at => op('relu',{a:bin('sub',sums,at)});
  const answer = bin('sub',sums,bin('mul',two,bin('sub',hinge(one),hinge(two))));
  const session = await runtime.prepare({
    version:4, nodes, outputs:[{name:'state',id:state},{name:'answer',id:answer}]
  });
  const phases = Array.from({length:8}, (_,p) =>
    Float32Array.from({length:8},(_,k)=>(k+p)&7));
  return {
    async run(slots, move, mask, tick, mode, requests) {
      const matrix = new Float32Array(16);
      for (let i = 0; i < 4; i++) {
        if (mode === 'shared') {
          for (let j = 0; j < 4; j++) matrix[4*i+j] = Number(j !== i);
        } else if (mode === 'local') matrix[4*i + requests[i]] = 1;
        else if (mode === 'fixed') matrix[4*i] = 1;
      }
      const { outputs } = await session.run({inputs:{
        [board]:unpack(slots), [copy]:phases[move ? 7 : 0],
        [faults]:unpack(mask), [align]:phases[tick & 7], [routing]:matrix
      }});
      return {state:pack(outputs.state.data), decoded:pack(outputs.answer.data)};
    },
    dispose: () => session.dispose()
  };
}

export async function swap(runtime=null) {
  const net = runtime ? await prepare(runtime) : {run:portable,dispose(){}};
  let cues, slots, answers, mode, order, requests, relay, noise, tick, revision=0;

  async function reset({seed=18, mode:kind='local', noise:noisy=false}={}) {
    if (!modes.includes(kind)) throw new RangeError('Unknown memory strategy');
    if (!Number.isSafeInteger(seed)) throw new RangeError('Expected integer seed');
    const current = ++revision;
    const initial = trial(seed);
    ({cues,order,relay} = initial);
    mode = kind;
    noise = Boolean(noisy);
    tick = 0;
    requests = quadrants.slice();
    slots = zero.slice();
    if (mode === 'shared') {
      const encoded = await net.run(cues,false,zero,0,mode,requests);
      if (current !== revision) return;
      slots = encoded.decoded;
    } else if (mode !== 'none') {
      for (const i of order) slots[mode === 'local' ? i : 0] = cues[i];
    }
    return read();
  }

  async function read(pair=null) {
    const map = quadrants.slice();
    if (pair != null) {
      if (pair.length !== 2 || pair[0] === pair[1] || !pair.every(i => quadrants.includes(i)))
        throw new RangeError('Choose two distinct quadrants 0 to 3');
      map[pair[0]] = pair[1];
      map[pair[1]] = pair[0];
    }
    const current = revision;
    const result = await net.run(slots,false,zero,tick,mode,map);
    if (current !== revision) return;
    requests = map;
    answers = result.decoded;
    return answers.slice();
  }

  async function step() {
    const mask = zero.slice();
    if (noise && mode !== 'none') {
      for (let i = 0; i < 32; i++) if (relay() < 8388608) mask[i>>>3] |= 1 << (i&7);
    }
    const current = revision;
    const result = await net.run(slots,true,mask,tick+1,mode,requests);
    if (current !== revision) return;
    slots = result.state;
    answers = result.decoded;
    tick++;
    return answers.slice();
  }

  await reset();
  return {
    reset, read, step, dispose(){ revision++; net.dispose(); },
    get tick(){return tick}, get mode(){return mode}, get noise(){return noise},
    get cues(){return cues.slice()}, get slots(){return slots.slice()},
    get answers(){return answers.slice()}, get order(){return order.slice()},
    get matches(){return answers.reduce((n,v,i)=>n+Number(v===cues[i]),0)}
  };
}
