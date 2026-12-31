// node experiments/pulse/measure.mjs [--check]
// Tick 0 is the displayed preset, including the 48 warm-up steps for Spirals.
// Sample before stimulating. A blank CSV field means no event or not applicable.
// Coordinates are zero-based. A source period of zero disables all stimulation.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { WIDTH, HEIGHT, PERIOD, seed, step, stimulate } from './shared.mjs';

function trial(preset, paced, gap) {
  const { cells, walls, sources } = seed(preset);
  if (preset === 'gates') {
    // Replace only the opening in the first barrier. Keep both downstream
    // openings and the initial radius-two pulse at (12, 40) unchanged.
    const top = 40 - Math.floor(gap / 2);
    for (let y = 0; y < HEIGHT; y++) {
      for (let x = 38; x <= 40; x++) {
        walls[y * WIDTH + x] = Number(y < top || y >= top + gap);
      }
    }
    if (gap === 9) assert.deepEqual(walls, seed('gates').walls);
  }
  let board = cells, next = new Uint8Array(cells.length);
  const scratch = new Uint8Array(cells.length);
  const history = [], firing = [];
  const first = {};
  let lastFiring, firstEmpty;
  for (let tick = 0; tick <= 10 * PERIOD; tick++) {
    // Identical grids may evolve differently if the next pulse is due at
    // different times. Match the source clock as well as every cell value.
    const start = history.findIndex((past, i) =>
      (!paced || (tick - i) % PERIOD === 0) && Buffer.compare(past, board) === 0);
    if (start >= 0) {
      const cycle = firing.slice(start);
      const min = Math.min(...cycle), max = Math.max(...cycle);
      return [
        preset, paced ? PERIOD : 0, gap, first[38], first[39], first[41], first[WIDTH-1],
        max === 0 ? lastFiring : null, firstEmpty, start, tick, tick - start, min, max
      ];
    }
    history.push(board.slice());
    let count = 0;
    for (let i = 0; i < board.length; i++) {
      if (board[i] !== 1 && board[i] !== 2) continue;
      count++;
      if (preset === 'gates') first[i % WIDTH] ??= tick;
    }
    firing.push(count);
    if (count) lastFiring = tick;
    else if (!board.some(Boolean)) firstEmpty ??= tick;
    if (paced) stimulate(board, walls, sources, tick);
    step(board, walls, next, scratch);
    [board, next] = [next, board];
  }
  throw Error('No cycle found within the observation window');
}

const rows = [[
  'preset', 'source_period', 'gap_cells', 'first_fire_x38', 'first_fire_x39',
  'first_fire_x41', 'first_fire_right_edge', 'last_fire_tick', 'first_empty_tick',
  'cycle_start', 'first_repeat', 'cycle_ticks', 'cycle_min_firing', 'cycle_max_firing'
]];
for (const paced of [false, true]) {
  rows.push(trial('spirals', paced));
  for (let gap = 0; gap <= 9; gap++) rows.push(trial('gates', paced, gap));
}
const csv = rows.map(row => row.join(',')).join('\n') + '\n';
const output = new URL('measurements.csv', import.meta.url);
if (process.argv.includes('--check')) {
  assert.equal(readFileSync(output, 'utf8').replaceAll('\r\n', '\n'), csv);
  console.log('Reproduced all ' + (rows.length - 1) + ' Pulse Garden trials.');
} else {
  writeFileSync(output, csv);
  console.log('Saved ' + (rows.length - 1) + ' trials to measurements.csv.');
}
