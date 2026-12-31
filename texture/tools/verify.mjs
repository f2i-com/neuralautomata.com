// From any directory: node path/to/texture/tools/verify.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInThisContext } from 'node:vm';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
runInThisContext(await read('../texture.js'), { filename: 'texture.js' });
const { run, radius, measure } = globalThis.NATexture;
const csv = await read('../../public/data/texture-pairs.csv');
const [keys, ...lines] = csv.trim().split(/\r?\n/).map(line => line.split(','));
const recorded = lines.map(line => Object.fromEntries(keys.map((key, i) => [key, line[i]])));
const styles = ['Coral', 'Pearls', 'Silk'];

function compare(actual, expected, label) {
  // CSV measurements used PyTorch on CUDA, so allow rounding differences.
  assert.ok(Math.abs(actual - Number(expected)) < 0.000005, `${label}: ${actual} vs ${expected}`);
}

let previous;
for (const [style, seed, patch, condition] of [
  [0, 49196, 'centre', 'edit'],
  [1, 49197, 'centre', 'full'],
  [2, 49226, 'centre', 'edit'],
  [2, 49226, 'corner', 'edit'],
]) {
  const row = recorded.find(r => r.style === styles[style] && +r.seed === seed &&
    r.patch === patch && r.condition === condition);
  assert.ok(row, 'Missing recorded pair');
  const x = patch === 'corner' ? 0 : 48, y = x;
  const options = { style, seed, x, y, full: condition === 'full' };
  const progress = [];
  const { before, after } = await run(options, value => progress.push(value));
  assert.equal(progress[0], 0);
  assert.equal(progress.at(-1), 1);
  assert.ok(progress.every((n, i) => !i || n >= progress[i - 1]));
  for (const field of [before, after]) {
    assert.ok(field instanceof Float32Array);
    assert.equal(field.length, 96 * 96);
    assert.ok(field.every(v => Number.isFinite(v)));
  }
  assert.equal(before.filter((_, i) => radius(i, x, y) < 8).length, 256);
  for (const margin of [0, 4, 8]) {
    const stats = measure(before, after, x, y, margin);
    compare(stats.fraction, row['fraction_' + margin], 'Inside fraction');
    compare(stats.patchMSE, row.patch_mse, 'Patch MSE');
    if (margin === 8) compare(stats.peak, row.outside8_max_abs, 'Peak outside');
  }
  if (previous?.seed === seed && previous.style === style) {
    assert.deepEqual(before, previous.before);
    assert.ok(progress.length < previous.progress.length, 'Expected the cached original');
  }
  previous = { ...options, before, after, progress };
  console.log(`Passed: ${styles[style]} ${seed} ${patch} ${condition}`);
}

// Mutating a returned field must leave the cached fields intact.
const corner = { style: 2, seed: 49226, x: 0, y: 0 };
const copies = await run(corner);
copies.before.fill(0);
copies.after.fill(0);
const again = await run(corner);
assert.deepEqual(again.before, previous.before);
assert.deepEqual(again.after, previous.after);
assert.equal(measure(again.before, again.before, 0, 0, 8).fraction, null);
assert.equal(radius(9215, 0, 0), 0.5);
assert.equal(radius(0, 0, 0), 0.5);

// Supersede a running edit as soon as work begins, then check its replacement.
let next;
const old = run({ ...corner, x: 4 }, f => {
  if (f > 0 && !next) next = run(corner);
});
await assert.rejects(old, { name: 'AbortError' });
assert.deepEqual((await next).after, previous.after);
console.log('Passed: cache isolation, periodic edges and cancellation');
