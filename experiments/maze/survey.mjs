// Before training, compare ordinary shortest paths with exact excitable propagation.
import assert from 'node:assert/strict';
import {grid, breadthFirst, exact, perceive, evolve, SIZE, LIMIT} from './grid.mjs';

export function simulate(options, collect) {
  const board = grid(options);
  const {cells,open,goal} = board;
  const {distance} = breadthFirst(board);
  const arrival = Int16Array.from(cells, s=>s ? 0 : -1);
  const mask = new Uint8Array(SIZE), firing = new Uint8Array(SIZE);
  for (let tick = 1; tick <= LIMIT; tick++) {
    perceive(cells,open,mask,firing);
    const before = collect && cells.slice();
    evolve(cells,open,mask,exact,arrival,tick);
    if (collect) {
      for (const i of open) if (before[i] === 0) collect(mask[i], +(cells[i] === 1));
    }
  }
  return {bfs:distance[goal], wave:arrival[goal], missed:open.filter(i=>distance[i]>=0 && arrival[i]<0).length};
}

export function trainingSamples() {
  const seen = new Map();
  for (let layout = 100; layout < 116; layout++) {
    simulate({layout, gap:layout%7, direction:layout%2 ? 'left':'right'},
      (bits,label)=>seen.set(bits,label));
  }
  return [...seen.entries()].sort((a,b)=>a[0]-b[0]);
}

if (process.argv.includes('--samples')) {
  console.log(JSON.stringify(trainingSamples()));
} else if (process.argv[1]?.replaceAll('\\','/').endsWith('/survey.mjs')) {
  for (let layout = 1; layout <= 12; layout++) {
    for (const direction of ['left', 'right']) {
      const trials = Array.from({length:7}, (_,gap)=>simulate({gap,direction,layout}));
      console.log(layout, direction, trials.map(r=>[r.bfs,r.wave,r.missed].join('/')).join(' '));
      assert.ok(trials[1].bfs < trials[1].wave);
      assert.ok(trials[1].wave > trials[2].wave);
    }
  }
}
