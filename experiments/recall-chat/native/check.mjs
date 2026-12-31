// Standalone Node verifier. The inputs beside native/ come from export.py.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';

const read = name => readFile(new URL(name, import.meta.url));
const [bytes, packed, cases] = await Promise.all([
  read('recall.wasm'), read('../recall.bin'), read('../reference.json').then(JSON.parse)
]);

const mod = await WebAssembly.compile(bytes);
assert.deepEqual(WebAssembly.Module.imports(mod), []);
const start = performance.now();
const {exports: k} = await WebAssembly.instantiate(mod, {});
const memory = k.memory.buffer;
const upload = k.weights_ptr();
assert.ok(memory.byteLength <= 256 * 1024 * 1024);
assert.equal(packed.length, 50_050_848);
assert.equal(k.step(0, 0, 1), -1);
assert.equal(k.greedy(), -1);
const data = new Uint8Array(memory, upload, packed.length);
assert.ok(data.every(x => x === 0));
assert.equal(k.init(), -1);
const loadAt = performance.now();
data.set(packed);
assert.equal(k.init(), 1);
const initMs = performance.now() - loadAt;
assert.equal(k.init(), -2);
assert.equal(k.step(-1, 0, 0), -2);
assert.equal(k.step(4096, 0, 0), -2);
assert.equal(k.step(1, 1, 0), -2);

let maxError = 0, choices = 0, count = 0, prompt = 0;
let promptMs = 0, generationMs = 0;
assert.equal(cases.length, 4);
for (const {ids,logits} of cases) {
  assert.equal(logits.length, 4);
  k.reset();
  assert.equal(k.greedy(), -1);
  let pos = 0;
  const t = performance.now();
  for (; pos < ids.length-1; ++pos) assert.equal(k.step(ids[pos], pos, 0), 0);
  promptMs += performance.now()-t;
  prompt += pos;
  let token = ids[pos];
  for (const expected of logits) {
    const before = performance.now();
    const address = k.step(token, pos++, 1);
    token = k.greedy();
    generationMs += performance.now()-before;
    assert.ok(address > 0);
    const actual = new Float32Array(memory, address, 4096);
    assert.equal(expected.length, actual.length);
    for (let i = 0; i < actual.length; i++) {
      const err = Math.abs(expected[i] - actual[i]);
      assert.ok(err < 1e-4, 'Logit error ' + err + ' at position ' + (pos-1) + ', token ' + i);
      maxError = Math.max(maxError,err);
      count++;
    }
    assert.equal(token, expected.indexOf(Math.max(...expected)));
    choices++;
  }
}

// Verify boundary handling and the constrained greedy result, including ties.
k.reset();
const out = new Float32Array(memory,k.step(1,0,1),4096);
const first = out.slice();
out.fill(-100);
for (const i of [0,1,2,4]) out[i] = 100;
out[3] = out[5] = 50;
assert.equal(k.greedy(),3);
out[4095] = 51;
assert.equal(k.greedy(),4095);
for (let i=1; i<255; i++) assert.equal(k.step(i,i,0),0);
assert.equal(k.greedy(),-1);
assert.ok(k.step(4095,255,1)>0);
assert.ok(out.every(Number.isFinite));
assert.equal(k.step(1,256,0),-2);
k.reset();
assert.ok(out.every(x => x===0));
assert.ok(k.step(1,0,1)>0);
assert.deepEqual(out, first);
assert.equal(k.memory.buffer,memory);

console.log(JSON.stringify({
  memoryBytes: memory.byteLength, wasmBytes: bytes.byteLength, upload, initMs,
  choices, count, maxError, prompt, promptTokensPerSecond: prompt*1000/promptMs,
  generatedTokensPerSecond: choices*1000/generationMs, elapsedMs: performance.now()-start
}, null, 2));
