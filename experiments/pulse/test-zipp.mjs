import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRuntime } from '../../zipp/src/runtime.mjs';
import { WIDTH, HEIGHT, PERIOD, seed, paint, stimulate, step } from './shared.mjs';
import { pulse } from './zipp.mjs';

const wasmBytes = await readFile(new URL('../../zipp/wasm/kernels.wasm', import.meta.url));
const size = WIDTH * HEIGHT;

for (const backend of ['wasm', 'cpu-js']) {
  const runtime = await createRuntime({ backend, wasmBytes });
  assert.equal(runtime.backend, backend);
  let executions = 0;
  const model = await pulse({
    async prepare(program) {
      assert.equal(program.version, 4);
      const session = await runtime.prepare(program);
      return {
        run(inputs) { executions++; return session.run(inputs); },
        dispose() { session.dispose(); }
      };
    }
  });
  const actual = new Uint8Array(size);
  const expected = new Uint8Array(size);
  const scratch = new Uint8Array(size);
  async function compare(cells, walls, label) {
    const before = cells.slice(), mask = walls.slice();
    const runs = executions;
    step(cells, walls, expected, scratch);
    actual.fill(255);
    assert.equal(await model.step(cells, walls, actual), actual);
    assert.equal(executions, runs + 1);
    assert.deepEqual(cells, before);
    assert.deepEqual(walls, mask);
    assert.deepEqual(actual, expected, backend + ' ' + label);
  }
  try {
    // Pack every binary neighbourhood mask into disjoint 3 × 3 squares.
    // Exercise both firing ages, each centre age and blocked centres.
    const { cells, walls } = seed('empty');
    const offsets = [-WIDTH-1, -WIDTH, -WIDTH+1, -1, 1, WIDTH-1, WIDTH, WIDTH+1];
    for (let age = 0; age <= 16; age++) {
      cells.fill(0);
      walls.fill(0);
      for (let mask = 0; mask < 512; mask++) {
        const k = (1 + 3 * Math.floor(mask / 32)) * WIDTH + 1 + 3 * (mask % 32);
        cells[k] = age;
        walls[k] = mask >> 8;
        for (let j = 0; j < offsets.length; j++) {
          if (mask & (1 << j)) cells[k + offsets[j]] = 1 + j % 2;
        }
      }
      await compare(cells, walls, 'age ' + age);
    }
    cells.fill(0);
    walls.fill(0);
    cells[1] = cells[WIDTH - 1] = cells[size - WIDTH] = 1;
    await compare(cells, walls, 'open edges');
    assert.equal(actual[0], 0, 'Opposite borders must not wrap');
    cells[WIDTH + 1] = 2;
    await compare(cells, walls, 'diagonal neighbour');
    assert.equal(actual[0], 1);

    for (const preset of ['spirals', 'gates']) {
      const board = seed(preset);
      for (let tick = 0; tick <= 3 * PERIOD; tick++) {
        if (tick === 10) paint(board.cells, board.walls, 0, 0, 'pulse');
        if (tick === PERIOD) paint(board.cells, board.walls, ...board.sources[0], 'wall');
        if (tick === 2 * PERIOD) paint(board.cells, board.walls, ...board.sources[0], 'erase');
        stimulate(board.cells, board.walls, board.sources, tick);
        await compare(board.cells, board.walls, preset + ' tick ' + tick);
        board.cells.set(actual);
      }
    }
    await assert.rejects(model.step(cells, walls, new Uint8Array(1)), RangeError);
    console.log('Pulse Garden', backend, executions, 'graph executions matched the reference exactly.');
  } finally {
    model.dispose();
    assert.equal(runtime.residentBytes(), 0);
    runtime.dispose();
  }
}
