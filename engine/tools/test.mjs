import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../weights.js';
import '../inference.js';

const fixture = JSON.parse(readFileSync(new URL('reference-fixtures.json', import.meta.url)));
const maxError = (a, b) => {
  assert.equal(a.length, b.length);
  return Math.max(...a.map((x, i) => Math.abs(x - b[i])));
};
const { memory, language } = globalThis.NAEngine;

// Four held-out memory examples from the PyTorch reference, including two
// keys at the same writer. Verify every matrix entry and every output logit.
const m = memory();
m.clear();
for (const {key, bits, cell} of fixture.memory.events) m.write(key, bits.join(''), cell);
const matrixError = maxError(m.matrix.flat(), fixture.memory.matrix.flat());
assert.ok(matrixError < 2e-5);
let memoryError = 0;
for (const {key, origin, logits} of fixture.memory.queries) {
  const q = m.query(key, origin);
  memoryError = Math.max(memoryError, maxError(q.logits, logits));
  assert.equal(q.answer, fixture.memory.events.find(r => r.key === key).bits.join(''));
}
assert.ok(memoryError < 2e-4);
console.log('Memory max absolute error against PyTorch', {matrixError, memoryError});

m.reset();
assert.equal(m.records.length, 8);
const state = structuredClone(m.matrix);
for (const {key, bits} of m.records) {
  for (let origin = 0; origin < 8; origin++) {
    const q = m.query(key, origin);
    assert.equal(q.answer, bits);
    assert.equal(q.path.at(-1), origin);
    assert.equal(new Set(q.path).size, 8);
    assert.deepEqual(m.query(key, origin, false).path, Array(8).fill(origin));
  }
}
assert.deepEqual(state, m.matrix);
assert.equal(m.query().answer, '10010000');
assert.equal(m.query(5, 6, false).answer, '00101000');
m.erase(2);
assert.equal(m.query().answer, '10111000');
assert.equal(m.records[0].bits, '10010000');
m.write(5, '01010011');
assert.equal(m.records.length, 8);
assert.equal(m.query().answer, '01010011');
for (let cell = 0; cell < 8; cell++) {
  if (cell !== 2) assert.deepEqual(m.matrix[cell], state[cell]);
}
assert.throws(() => m.write(5, '11111111', 7));
assert.throws(() => m.write(5, '11111112'));
m.records[0].bits = '00000000';
assert.equal(m.query().answer, '01010011');
for (let cell = 0; cell < 8; cell++) m.erase(cell);
assert.equal(m.query().answer, '00000000');
assert.deepEqual(memory().matrix, state);
console.log('Memory writes, erasures, relay, label isolation and resets passed.');

// For every prefix in the native stream fixture check all 256 logits.
let prompt = '', languageError = 0;
for (const {token, logits, argmax} of fixture.language.sequence) {
  prompt += String.fromCharCode(token);
  const model = language(prompt);
  languageError = Math.max(languageError, maxError(model.logits, logits));
  assert.equal(model.top()[0].byte, argmax);
}
assert.ok(languageError < 2e-3);
console.log('Language max absolute error against PyTorch', {languageError, prefixes: prompt.length});

const l = language();
assert.equal(l.stages.length, 8);
for (const stage of l.stages) {
  assert.equal(stage.length, 32);
  assert.ok(stage.every(x => Math.abs(x) <= 1));
}
for (const temp of [0.1, 0.3, 1, 2]) {
  const p = l.top(temp, 256);
  assert.equal(p.length, 256);
  assert.ok(Math.abs(p.reduce((sum, x) => sum + x.probability, 0) - 1) < 1e-12);
}
const generated = l.generate(120);
assert.ok(generated.startsWith('The blue raven carries the key.\n'));
l.reset();
for (let i = 0; i < 120; i++) l.generate();
assert.equal(l.text, generated);
assert.notEqual(language('The ', 42).generate(120), generated);
assert.notEqual(language().generate(120, 1), generated);
const suffix = '0123456789abcdef!';
assert.deepEqual(language('A' + suffix).logits, language('B' + suffix).logits);
assert.equal(language('abcé').bytes.length, 5);
assert.throws(() => l.generate(300));
assert.throws(() => l.generate(1, 0));
assert.throws(() => language(''));
assert.throws(() => language('é'.repeat(33)));
console.log('Byte sampling, temperature, probability sums, context limit and UTF-8 input passed.');
