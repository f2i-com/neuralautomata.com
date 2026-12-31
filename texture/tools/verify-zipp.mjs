// node neuralautomata.com/texture/tools/verify-zipp.mjs
// The local classic script is an independent CPU reference for these tests.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRuntime } from '../../zipp/src/runtime.mjs';
import { texture } from '../zipp.mjs';
import '../texture.js';

const read = (path, encoding = 'utf8') => readFile(new URL(path, import.meta.url), encoding);
const wasmBytes = await read('../../zipp/wasm/kernels.wasm', null);
const archive = JSON.parse(await read('./verification.json'));
const csv = await read('../../public/data/texture-pairs.csv');
const [keys, ...lines] = csv.trim().split(/\r?\n/).map(line => line.split(','));
const rows = lines.map(line => Object.fromEntries(keys.map((k, i) => [k, line[i]])));
const cases = archive.tests.filter(t => t.backend === 'wasm');
assert.equal(cases.length, 3);
assert.ok(cases.some(t => t.style === 2 && t.seed === 49226 && !t.x && !t.y));

for (const t of cases) {
  t.reference = await globalThis.NATexture.run(t);
  t.row = rows.find(r => +r.seed === t.seed &&
    r.style === ['Coral', 'Pearls', 'Silk'][t.style] &&
    r.patch === (t.x ? 'centre' : 'corner') &&
    r.condition === (t.full ? 'full' : 'edit'));
  assert.ok(t.row, 'Missing CSV row');
}

function close(actual, expected) {
  assert.ok(Math.abs(actual - Number(expected)) < 5e-6, `${actual} vs ${expected}`);
}

for (const backend of ['wasm', 'cpu-js']) {
  const runtime = await createRuntime({ backend, wasmBytes });
  assert.equal(runtime.backend, backend);
  let calls = 0;
  try {
    // Count actual session executions to catch accidental reference fallbacks.
    const engine = await texture({
      async prepare(program) {
        const session = await runtime.prepare(program);
        return {
          run(inputs) { calls++; return session.run(inputs); },
          dispose() { session.dispose(); }
        };
      }
    });
    for (const t of cases) {
      const start = calls;
      const progress = [];
      const result = await engine.run(t, p => progress.push(p));
      assert.equal(calls - start, 64);
      assert.equal(progress[0], 0);
      assert.equal(progress.at(-1), 1);
      assert.ok(progress.every((p, i) => !i || p >= progress[i - 1]));
      let error = 0;
      for (const name of ['before', 'after']) {
        assert.ok(result[name] instanceof Float32Array);
        assert.equal(result[name].length, 96 * 96);
        for (let i = 0; i < result[name].length; i++) {
          error = Math.max(error, Math.abs(result[name][i] - t.reference[name][i]));
        }
      }
      assert.ok(error < 5e-6, `Field differs from CPU reference by ${error}`);
      for (const margin of [0, 4, 8]) {
        const stats = engine.measure(result.before, result.after, t.x, t.y, margin);
        close(stats.fraction, t.row['fraction_' + margin]);
        close(stats.patchMSE, t.row.patch_mse);
        if (margin === 8) {
          close(stats.peak, t.row.outside8_max_abs);
          for (const name of ['fraction', 'patchMSE', 'peak']) close(stats[name], t[name]);
        }
      }
      console.log(backend, t.row.style, t.seed, t.row.patch, t.row.condition, 'max error', error);
    }

    const last = cases.at(-1);
    const initial = calls;
    const pair = await engine.run(last);
    assert.equal(calls, initial, 'Unchanged settings should reuse both fields');
    let next;
    const old = engine.run({ ...last, x: 18 }, p => {
      if (p > 0 && !next) next = engine.run({ ...last, x: 37 });
    });
    await assert.rejects(old, { name: 'AbortError' });
    const edited = await next;
    assert.equal(calls - initial, 1 + 32, 'Only one cancelled step and the new edit should run');
    assert.deepEqual(pair.before, edited.before);
    assert.notDeepEqual(pair.after, edited.after);
    engine.dispose();
    assert.equal(runtime.residentBytes(), 0);
    console.log(backend, 'passed cache, cancellation and disposal checks');
  } finally {
    runtime.dispose();
  }
}
