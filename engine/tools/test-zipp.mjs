import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import '../weights.js';
import '../inference.js';
import {memory, language} from '../zipp.mjs';

const zipp = process.argv[2]
  ? pathToFileURL(resolve(process.argv[2]) + '/')
  : new URL('../../zipp/', import.meta.url);
const {createRuntime} = await import(new URL('src/runtime.mjs', zipp));
const wasmBytes = readFileSync(new URL('wasm/kernels.wasm', zipp));
const fixture = JSON.parse(readFileSync(new URL('reference-fixtures.json', import.meta.url)));
const reference = globalThis.NAEngine;
function maxError(a, b) {
  assert.equal(a.length, b.length);
  return Math.max(...a.map((v, i) => Math.abs(v - b[i])));
}

async function checkMemory(runtime) {
  const m = await memory(runtime);
  m.clear();
  for (const {key, cell, bits} of fixture.memory.events) await m.write(key, bits.join(''), cell);
  const matrixError = maxError(m.matrix.flat(), fixture.memory.matrix.flat());
  assert.ok(matrixError < 2e-5);
  let memoryError = 0;
  for (const {key, origin, logits} of fixture.memory.queries) {
    const q = await m.query(key, origin);
    memoryError = Math.max(memoryError, maxError(q.logits, logits));
    assert.equal(q.answer, fixture.memory.events.find(r => r.key === key).bits.join(''));
  }
  assert.ok(memoryError < 2e-4);

  for (const seed of [1, 42, 2026]) {
    const js = reference.memory(seed);
    await m.reset(seed);
    assert.deepEqual(m.records, js.records);
    assert.ok(maxError(m.matrix.flat(), js.matrix.flat()) < 1e-5);
    const snapshot = structuredClone(m.matrix);
    for (const {key} of m.records) {
      for (let origin = 0; origin < 8; origin++) {
        for (const relay of [true, false]) {
          const q = await m.query(key, origin, relay);
          const expected = js.query(key, origin, relay);
          assert.deepEqual(q.path, expected.path);
          assert.equal(q.answer, expected.answer);
          assert.ok(maxError(q.logits, expected.logits) < 2e-4);
        }
      }
    }
    assert.deepEqual(m.matrix, snapshot);
    await m.erase(2);
    js.erase(2);
    assert.equal((await m.query()).answer, js.query().answer);
    await m.write(5, '01101010');
    assert.equal((await m.query()).answer, '01101010');
    m.records[0].bits = '00000000';
    assert.equal((await m.query()).answer, '01101010');
    for (let i = 0; i < 8; i++) await m.erase(i);
    assert.equal((await m.query()).answer, '00000000');
  }
  await assert.rejects(m.write(5, '01101100', 7));
  await assert.rejects(m.query(-1));
  m.dispose();
  return {matrixError, memoryError};
}

async function checkLanguage(runtime) {
  const l = await language(runtime);
  let languageError = 0, stateError = 0, prompt = '';
  for (const {token, logits, argmax} of fixture.language.sequence) {
    prompt += String.fromCharCode(token);
    await l.reset(prompt);
    languageError = Math.max(languageError, maxError(l.logits, logits));
    assert.equal(l.top()[0].byte, argmax);
    stateError = Math.max(stateError, maxError(l.stages.flat(), reference.language(prompt).stages.flat()));
  }
  assert.ok(languageError < 2e-3);
  assert.ok(stateError < 5e-5);
  for (const [prompt, seed, temperature] of [['The ', 1, 0.3], ['The silver robot ', 42, 1], ['é', 2026, 0.7]]) {
    const js = reference.language(prompt, seed);
    await l.reset(prompt, seed);
    for (let i = 0; i < 4; i++) {
      assert.equal(await l.generate(30, temperature), js.generate(30, temperature));
      assert.deepEqual(l.bytes, js.bytes);
      assert.ok(maxError(l.logits, js.logits) < 2e-3);
      assert.ok(maxError(l.stages.flat(), js.stages.flat()) < 5e-5);
      const total = l.top(temperature, 256).reduce((p, b) => p + b.probability, 0);
      assert.ok(Math.abs(total - 1) < 1e-12);
    }
  }
  await l.reset('X0123456789abcdef!');
  const previous = l.logits;
  await l.reset('Y0123456789abcdef!');
  assert.deepEqual(l.logits, previous);
  await assert.rejects(l.reset('é'.repeat(33)));
  await assert.rejects(l.generate(384));
  await assert.rejects(l.generate(1, 0));
  l.dispose();
  return {languageError, stateError};
}

for (const backend of ['wasm', 'cpu-js']) {
  const runtime = await createRuntime({backend, wasmBytes});
  try {
    assert.equal(runtime.backend, backend);
    const m = await checkMemory(runtime);
    const l = await checkLanguage(runtime);
    await assert.rejects(memory(runtime, 1.5));
    await assert.rejects(language(runtime, ''));
    assert.equal(runtime.sessions.size, 0);
    console.log('ZIPP ' + backend + ' parity passed', {...m, ...l});
  } finally {
    runtime.dispose();
  }
}
