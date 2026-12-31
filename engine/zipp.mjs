// F2i Neural Automata checkpoints on ZIPP GPU Lab's prepared graph API (IR v4).
// Load weights.js first. Pass an initialised ZIPP runtime to either factory.
const range = n => Array.from({length: n}, (_, i) => i);
const modulus = 2147483647;
function seedValue(n) {
  if (!Number.isSafeInteger(n)) throw new RangeError('Enter an integer seed.');
  return ((n % modulus) + modulus) % modulus;
}
function index(n, size) {
  if (!Number.isInteger(n) || n < 0 || n >= size) throw new RangeError('Index out of range.');
  return n;
}
function unpack(mode) {
  const weights = {};
  for (const [name, {f32le}] of Object.entries(globalThis.NAWeights[mode].parameters)) {
    const raw = Uint8Array.from(atob(f32le), c => c.charCodeAt(0));
    const view = new DataView(raw.buffer);
    weights[name] = Float32Array.from({length: raw.length / 4}, (_, i) => view.getFloat32(4 * i, true));
  }
  return weights;
}

function graph() {
  const nodes = [], outputs = [];
  function node(op, fields) {
    const id = nodes.length;
    nodes.push({id, op, ...fields});
    return id;
  }
  return {
    program: {version: 4, nodes, outputs},
    input: (shape, data) => node('input', data === undefined ? {shape} : {shape, data}),
    output: (name, id) => outputs.push({name, id}),
    op: (op, a, b) => node(op, b === undefined ? {a} : {a, b}),
    reshape: (a, shape) => node('reshape', {a, shape}),
    select: (a, b) => node('index_select', {a, b, axis: 0}),
    linear: (a, b) => node('matmul', {a, b, transposed: true}),
    node
  };
}

// A delta write only touches the selected cell. Each row of its 8 × 16
// matrix receives a correction proportional to the error in that channel.
async function writer(runtime, weights, keys) {
  const {program, input, select, op, reshape, output} = graph();
  const matrix = input([8, 16]), key = input([1]), bits = input([8, 1]);
  const row = select(input([16, 16], keys), key), col = reshape(row, [16, 1]);
  const encoded = op('matmul', input([8, 8], weights['value_encoder.weight']), bits);
  const diff = op('sub', encoded, op('matmul', matrix, col));
  const norm = op('add', op('matmul', row, col), input([1], [1e-8]));
  const delta = op('div', op('matmul', diff, row), norm);
  output('state', op('add', matrix, delta));
  const session = await runtime.prepare(program, {typedOutputs: false});
  return {
    async run(a, id, value) {
      const inputs = {[matrix]: a, [key]: [id], [bits]: Array.from(value, bit => 2 * Number(bit) - 1)};
      return (await session.run({inputs})).outputs.state.data;
    },
    dispose: () => session.dispose()
  };
}

// A fixed route lets one graph evaluate all eight local reads in parallel.
// The reduction adds the reads in visit order before decoding the packet.
async function reader(runtime, weights, keys) {
  const {program, input, select, op, reshape, output, node} = graph();
  const matrix = input([8, 128]), key = input([1]), path = input([8]);
  const col = reshape(select(input([16, 16], keys), key), [16, 1]);
  const visited = reshape(select(matrix, path), [64, 16]);
  const reads = reshape(op('matmul', visited, col), [8, 8]);
  const sum = node('sum', {a: reads, axis: 0});
  const decoded = op('matmul', input([8, 8], weights['decoder.weight']), reshape(sum, [8, 1]));
  const scale = Math.exp(Math.min(5, Math.max(-2, weights.log_scale[0])));
  output('logits', op('mul', decoded, input([1], [scale])));
  const session = await runtime.prepare(program, {typedOutputs: false});
  return {
    async run(cells, id, route) {
      const inputs = {[matrix]: cells.flat(), [key]: [id], [path]: route};
      return (await session.run({inputs})).outputs.logits.data;
    },
    dispose: () => session.dispose()
  };
}

export async function memory(runtime, seed = 1) {
  const weights = unpack('memory');
  const keys = weights['keys.weight'];
  for (let i = 0; i < 16; i++) {
    const row = keys.subarray(16 * i, 16 * i + 16);
    const norm = Math.max(1e-8, Math.hypot(...row));
    for (let j = 0; j < 16; j++) row[j] /= norm;
  }
  const matrix = range(8).map(() => new Array(128).fill(0));
  const records = [];
  const store = await writer(runtime, weights, keys);
  let read;
  function dispose() {
    store.dispose();
    read?.dispose();
  }
  function clear() {
    records.length = 0;
    for (const cell of matrix) cell.fill(0);
  }
  async function reset(seed = 1) {
    let state = seedValue(seed);
    clear();
    for (let i = 0; i < 8; i++) {
      state = (state * 48271 + 1) % modulus;
      await write((i * 5 + 5) % 16, (state % 256).toString(2).padStart(8, '0'), (i * 3 + 2) % 8);
    }
  }
  async function write(key, bits, cell) {
    index(key, 16);
    if (typeof bits !== 'string' || !/^[01]{8}$/.test(bits)) throw new RangeError('Enter eight bits.');
    const record = records.find(r => r.key === key);
    if (cell === undefined) cell = record?.cell;
    if (record && record.cell !== cell) throw new Error('Overwrite at the original writer cell.');
    const updated = await store.run(matrix[index(cell, 8)], key, bits);
    matrix[cell] = updated;
    if (record) record.bits = bits;
    else records.push({key, cell, bits});
  }
  function erase(cell) {
    matrix[index(cell, 8)].fill(0);
  }
  async function query(key = 5, origin = 6, relay = true) {
    index(origin, 8);
    const path = range(8).map(i => relay ? (origin + i + 1) % 8 : origin);
    const logits = await read.run(matrix, index(key, 16), path);
    const answer = logits.map(x => Number(x > 0)).join('');
    return {answer, logits, path};
  }
  try {
    read = await reader(runtime, weights, keys);
    await reset(seed);
    return {matrix, records, clear, reset, write, erase, query, dispose};
  } catch (error) {
    dispose();
    throw error;
  }
}

// Each token uses one prepared graph for embedding, all eight causal
// updates and the 256 output logits. Only the token and cache change.
async function byteGraph(runtime, weights) {
  const {program, input, select, op, linear, output} = graph();
  function layer(name, rows, cols) {
    const w = input([rows, cols], weights[name + '.weight']);
    const b = input([rows], weights[name + '.bias']);
    return x => op('add', linear(x, w), b);
  }
  const toAnchor = layer('anchor', 64, 32), toLogits = layer('head', 256, 32);
  const gate = layer('gate', 32, 64), candidate = layer('candidate', 32, 64);
  // Split the PyTorch Conv1d kernel [64, 32, 3] into two predecessor taps
  // and a current-state tap. The taps are shared across all eight updates.
  const kernel = weights['perception.weight'];
  const history = input([64, 64], Float32Array.from({length: 64 * 64}, (_, i) =>
    kernel[96 * Math.floor(i / 64) + 3 * (i % 32) + Math.floor(i / 32) % 2]));
  const current = input([64, 32], kernel.filter((_, i) => i % 3 === 2));
  const token = input([1]);
  let state = op('tanh', select(input([256, 32], weights['embedding.weight']), token));
  output('initial', state);
  const anchor = toAnchor(state);
  const previous = range(8).map(() => input([1, 64]));
  for (let t = 0; t < 8; t++) {
    const local = op('add', linear(previous[t], history), linear(state, current));
    const x = op('add', local, anchor);
    const hidden = op('mul', x, op('sigmoid', x));
    const g = op('sigmoid', gate(hidden));
    const change = op('sub', op('tanh', candidate(hidden)), state);
    state = op('add', state, op('mul', g, change));
    output('s' + t, state);
  }
  output('logits', toLogits(state));
  const session = await runtime.prepare(program, {typedOutputs: false});
  return {
    async run(id, cache) {
      const inputs = {[token]: [id]};
      previous.forEach((node, i) => { inputs[node] = cache[i]; });
      const {outputs} = await session.run({inputs});
      const stages = range(8).map(i => outputs['s' + i].data);
      // Stage t observes each predecessor BEFORE its update at t.
      for (let t = 0; t < 8; t++) {
        cache[t].copyWithin(0, 32);
        cache[t].set(t === 0 ? outputs.initial.data : stages[t - 1], 32);
      }
      return {stages, logits: outputs.logits.data};
    },
    dispose: () => session.dispose()
  };
}

function byteLabel(byte) {
  if (byte === 32) return 'space';
  if (byte === 10) return 'newline';
  if (byte >= 33 && byte <= 126) return String.fromCharCode(byte);
  return '0x' + byte.toString(16).toUpperCase().padStart(2, '0');
}
export async function language(runtime, prompt = 'The ', seed = 1) {
  const model = await byteGraph(runtime, unpack('language'));
  const encoder = new TextEncoder(), decoder = new TextDecoder();
  let cache, stages, logits, bytes, random;
  async function reset(prompt = 'The ', seed = 1) {
    const input = encoder.encode(prompt);
    if (!input.length || input.length > 64) throw new RangeError('Use a prompt of 1–64 UTF-8 bytes.');
    random = Math.max(1, seedValue(seed));
    cache = range(8).map(() => new Float32Array(64));
    bytes = [];
    for (const token of input) await feed(token);
  }
  async function feed(token) {
    ({stages, logits} = await model.run(token, cache));
    bytes.push(token);
  }
  function probabilities(temperature) {
    if (!(temperature >= 0.1 && temperature <= 2)) throw new RangeError('Use a temperature of 0.1–2.');
    const peak = Math.max(...logits);
    const weights = logits.map(x => Math.exp((x - peak) / temperature));
    const total = weights.reduce((sum, x) => sum + x, 0);
    return weights.map(x => x / total);
  }
  function top(temperature = 0.3, n = 5) {
    return probabilities(temperature)
      .map((probability, byte) => ({byte, label: byteLabel(byte), probability}))
      .sort((a, b) => b.probability - a.probability)
      .slice(0, n);
  }
  const text = () => decoder.decode(Uint8Array.from(bytes));
  async function generate(count = 1, temperature = 0.3) {
    if (!Number.isInteger(count) || count < 0 || count + bytes.length > 384) {
      throw new RangeError('Use a whole number of bytes and at most 384 bytes in total.');
    }
    for (let i = 0; i < count; i++) {
      const p = probabilities(temperature);
      random = (random * 48271) % modulus;
      let target = random / modulus, token = 0;
      while (token < 255 && (target -= p[token]) > 0) token++;
      await feed(token);
    }
    return text();
  }
  try {
    await reset(prompt, seed);
    return {
      reset, generate, top, dispose: model.dispose,
      get text() { return text(); },
      get bytes() { return bytes.slice(); },
      get stages() { return stages; },
      get logits() { return logits; }
    };
  } catch (error) {
    model.dispose();
    throw error;
  }
}
