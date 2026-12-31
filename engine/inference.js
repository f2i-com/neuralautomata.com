// Browser CPU port of F2i's CellularMemory (fast) and CausalNCALM.
// Source revision and checkpoint paths are embedded in weights.js.
// Each call creates an independent session. Neither experiment trains weights.
(() => {
  'use strict';

  const zeros = n => new Array(n).fill(0);
  const range = n => Array.from({ length: n }, (_, i) => i);
  const modulus = 2147483647;
  function seedValue(n) {
    if (!Number.isSafeInteger(n)) throw new RangeError('Enter an integer seed.');
    return ((n % modulus) + modulus) % modulus;
  }
  function index(n, size) {
    if (!Number.isInteger(n) || n < 0 || n >= size) throw new RangeError('Index out of range.');
    return n;
  }
  function unpack(model) {
    const params = {};
    for (const [name, { f32le }] of Object.entries(model.parameters)) {
      const raw = Uint8Array.from(atob(f32le), c => c.charCodeAt(0));
      const view = new DataView(raw.buffer);
      params[name] = Float32Array.from({ length: raw.length / 4 }, (_, i) => view.getFloat32(4 * i, true));
    }
    return params;
  }
  function multiply(matrix, x, bias) {
    const y = zeros(matrix.length / x.length);
    let k = 0;
    for (let i = 0; i < y.length; i++) {
      let sum = bias ? bias[i] : 0;
      for (let j = 0; j < x.length; j++) sum += matrix[k++] * x[j];
      y[i] = sum;
    }
    return y;
  }

  const M = unpack(globalThis.NAWeights.memory);
  const L = unpack(globalThis.NAWeights.language);
  const keys = range(16).map(i => {
    const key = Array.from(M['keys.weight'].subarray(16 * i, 16 * i + 16));
    const norm = Math.max(1e-8, Math.hypot(...key));
    return key.map(x => x / norm);
  });
  const scale = Math.exp(Math.min(5, Math.max(-2, M.log_scale[0])));

  function memory(seed = 1) {
    const matrix = range(8).map(() => zeros(128));
    // The records hold observed values for display and scoring only.
    const records = [];
    function clear() {
      records.length = 0;
      for (const cell of matrix) cell.fill(0);
    }
    function reset(seed = 1) {
      let state = seedValue(seed);
      clear();
      for (let i = 0; i < 8; i++) {
        state = (state * 48271 + 1) % modulus;
        write((i * 5 + 5) % 16, (state % 256).toString(2).padStart(8, '0'), (i * 3 + 2) % 8);
      }
    }
    function write(key, bits, cell) {
      const k = keys[index(key, 16)];
      if (typeof bits !== 'string' || !/^[01]{8}$/.test(bits)) throw new RangeError('Enter eight bits.');
      const record = records.find(r => r.key === key);
      if (cell === undefined) cell = record?.cell;
      if (record && record.cell !== cell) throw new Error('Overwrite at the original writer cell.');

      // Normalised delta write to one 8 × 16 matrix.
      const a = matrix[index(cell, 8)];
      const target = multiply(M['value_encoder.weight'], Array.from(bits, b => Number(b) * 2 - 1));
      const current = multiply(a, k);
      const denom = k.reduce((sum, x) => sum + x * x, 1e-8);
      for (let r = 0; r < 8; r++) {
        const correction = (target[r] - current[r]) / denom;
        for (let j = 0; j < 16; j++) a[r * 16 + j] += correction * k[j];
      }
      if (record) record.bits = bits;
      else records.push({ key, cell, bits });
    }
    function erase(cell) {
      matrix[index(cell, 8)].fill(0);
    }
    function query(key = 5, origin = 6, relay = true) {
      const k = keys[index(key, 16)];
      const acc = zeros(8), path = [];
      let pos = index(origin, 8);
      for (let step = 0; step < 8; step++) {
        if (relay) pos = (pos + 1) % 8;
        path.push(pos);
        const read = multiply(matrix[pos], k);
        for (let j = 0; j < 8; j++) acc[j] += read[j];
      }
      const logits = multiply(M['decoder.weight'], acc).map(x => x * scale);
      const answer = logits.map(x => Number(x > 0)).join('');
      return { answer, logits, path };
    }
    reset(seed);
    return { matrix, records, clear, reset, write, erase, query };
  }

  function byteLabel(byte) {
    if (byte === 32) return 'space';
    if (byte === 10) return 'newline';
    if (byte >= 33 && byte <= 126) return String.fromCharCode(byte);
    return '0x' + byte.toString(16).toUpperCase().padStart(2, '0');
  }
  const sigmoid = x => 1 / (1 + Math.exp(-x));
  function language(prompt = 'The ', seed = 1) {
    const encoder = new TextEncoder(), decoder = new TextDecoder();
    const flat = zeros(96);
    let cache, stages, logits, bytes, random;
    function reset(prompt = 'The ', seed = 1) {
      const input = encoder.encode(prompt);
      if (!input.length || input.length > 64) throw new RangeError('Use a prompt of 1–64 UTF-8 bytes.');
      random = Math.max(1, seedValue(seed));
      cache = range(8).map(() => [zeros(32), zeros(32)]);
      bytes = [];
      for (const token of input) feed(token);
    }
    function feed(token) {
      bytes.push(token);
      let state = Array.from(L['embedding.weight'].subarray(token * 32, token * 32 + 32), Math.tanh);
      const anchor = multiply(L['anchor.weight'], state, L['anchor.bias']);
      stages = [];
      for (let t = 0; t < 8; t++) {
        // Cache the two preceding byte states BEFORE this specific update.
        // The PyTorch Conv1d kernel orders the three taps by channel.
        const [left, near] = cache[t];
        cache[t] = [near, state];
        for (let c = 0; c < 32; c++) {
          flat[3 * c] = left[c];
          flat[3 * c + 1] = near[c];
          flat[3 * c + 2] = state[c];
        }
        const h = multiply(L['perception.weight'], flat, anchor).map(x => x * sigmoid(x));
        const gates = multiply(L['gate.weight'], h, L['gate.bias']);
        const values = multiply(L['candidate.weight'], h, L['candidate.bias']);
        state = state.map((x, i) => x + sigmoid(gates[i]) * (Math.tanh(values[i]) - x));
        stages.push(state);
      }
      logits = multiply(L['head.weight'], state, L['head.bias']);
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
        .map((probability, byte) => ({ byte, label: byteLabel(byte), probability }))
        .sort((a, b) => b.probability - a.probability)
        .slice(0, n);
    }
    const text = () => decoder.decode(Uint8Array.from(bytes));
    function generate(count = 1, temperature = 0.3) {
      if (!Number.isInteger(count) || count < 0 || count + bytes.length > 384) {
        throw new RangeError('Use a whole number of bytes and at most 384 bytes in total.');
      }
      for (let i = 0; i < count; i++) {
        const p = probabilities(temperature);
        random = (random * 48271) % modulus;
        let target = random / modulus, token = 0;
        while (token < 255 && (target -= p[token]) > 0) token++;
        feed(token);
      }
      return text();
    }
    reset(prompt, seed);
    return {
      reset, generate, top,
      get text() { return text(); },
      get bytes() { return bytes.slice(); },
      get stages() { return stages; },
      get logits() { return logits; }
    };
  }
  globalThis.NAEngine = Object.freeze({ memory, language });
})();
