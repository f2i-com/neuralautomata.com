import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {stores, query} from './stores.mjs';

// Cross-check the complete holdout against the supplied JavaScript replay,
// including ordering, both questions, the final labels and the blank ticks.
const original = fileURLToPath(new URL('../pilot/original/replay/memory.mjs', import.meta.url));
const rows = JSON.parse(execFileSync(process.execPath, [original]));
const {pilot} = JSON.parse(readFileSync(new URL('../data/probes.json', import.meta.url)));
const words = 'will bill maya tess luca noor red blue green gold likes'.split(' ');
assert.deepEqual(pilot.map(({facts, path, answer}) =>
  [...facts.flat(), ...path].map(w => words.indexOf(w)).concat(Array(7).fill(-1), words.indexOf(answer)-6)
), rows);

for (const [name, create] of Object.entries(stores)) {
  const s = create();
  assert.equal(query(s, ['Will','likes']), null);
  s.teach('Will','likes','red');
  s.teach('Bill','likes','red');
  s.teach('Will','knows','Bill');
  s.teach('Bill','knows','Bill');
  s.sleep();
  s.teach('  WILL','LIKES','gold');
  s.teach('bill','likes','red');
  assert.equal(query(s, ['will','likes']), 'gold');
  assert.equal(query(s, ['will','knows','likes']), 'red');
  assert.equal(query(s, ['bill','knows','likes']), 'red');
  assert.equal(query(s, ['will','knows','hates']), null);
  assert.equal(query(s, ['red','likes']), null);
  const restored = create();
  restored.load(JSON.parse(JSON.stringify(s.save())));
  assert.equal(query(restored, ['bill','likes']), 'red');
  assert.equal(query(restored, ['will','likes']), 'gold');
  restored.damage(100, 123);
  restored.sleep();
  assert.equal(query(restored, ['will','likes']), null);
  assert.equal(query(restored, ['will','knows','likes']), null);
  restored.teach('Bill','likes','blue');
  assert.equal(query(restored, ['bill','likes']), 'blue');
  assert.equal(query(s, ['bill','likes']), 'red');
  console.log(name, 'passed');
}

const full = stores.graph();
for (let i = 0; i < 7; i++) full.teach('visitor' + i,'likes','blue');
assert.throws(() => full.teach('visitor0','likes','red'), RangeError);
assert.equal(full.read('visitor0','likes'), 'blue');
assert.throws(() => full.teach('visitor7','likes','blue'), RangeError);
const reuse = stores.graph();
for (let i = 0; i < 4; i++) reuse.teach('visitor' + i,'likes','item' + i);
for (let i = 0; i < 12; i++) reuse.teach('visitor1','likes','other' + i);
assert.equal(reuse.read('visitor1','likes'), 'other11');
console.log('Graph limits and all', rows.length, 'pilot rows match.');
