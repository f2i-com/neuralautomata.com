import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {createRuntime} from '../../zipp/src/runtime.mjs';
import {step as pulseStep, WIDTH as PW, HEIGHT as PH} from '../pulse/shared.mjs';
import {maze, predictor, portableTable, measure, WIDTH, HEIGHT, LIMIT} from './index.mjs';
import {grid, exact, SIZE} from './grid.mjs';
import {trainingSamples} from './survey.mjs';

const record = process.argv.includes('--record');
const wasmBytes = readFileSync(new URL('../../zipp/wasm/kernels.wasm',import.meta.url));
const csvFile = new URL('./measurements.csv',import.meta.url);
const runtime = backend => createRuntime({backend,wasmBytes});
const masks = Float32Array.from({length:SIZE},(_,i)=>i%256);
const expected = Array.from(masks,m=>exact[m]);
const train = trainingSamples();
assert.equal(train.length,60);
assert.deepEqual(portableTable(), exact);
console.log('Learned excitation matches all 256 patterns, including',256-train.length,'absent from training.');

// Check the smaller board against the earlier Pulse Garden implementation.
// The solid rim lets us embed it with no leaking out through the padding.
async function checkBackend(backend) {
  const engine = await runtime(backend);
  const net = await predictor(engine);
  const predicted = await net.run(masks);
  assert.deepEqual(Array.from(predicted),expected);
  net.dispose();
  const world = await maze(engine);
  const portable = await maze(null);
  const pulse = new Uint8Array(PW*PH), walls = new Uint8Array(pulse.length);
  const next = new Uint8Array(pulse.length);
  const counts = new Uint8Array(pulse.length);
  const slots = Array.from({length:SIZE},(_,i)=>i%WIDTH+Math.floor(i/WIDTH)*PW);
  assert.ok(HEIGHT < PH && WIDTH < PW);
  for (const options of [{gap:1}, {layout:10,gap:2,direction:'right'}]) {
    world.reset(options);
    portable.reset(options);
    walls.fill(1);
    pulse.fill(0);
    for (let i=0;i<SIZE;i++) {
      walls[slots[i]]=world.walls[i];
      pulse[slots[i]]=world.cells[i];
    }
    for (let tick=1;tick<=LIMIT;tick++) {
      pulseStep(pulse,walls,next,counts);
      pulse.set(next);
      await world.step();
      await portable.step();
      for (let i=0;i<SIZE;i++) assert.equal(world.cells[i],pulse[slots[i]]);
      assert.deepEqual(world.wave,portable.wave);
      assert.deepEqual(world.neural,portable.neural);
      assert.deepEqual(world.wave,world.neural);
    }
  }
  world.reset({layout:1});
  const pending = world.step();
  world.reset({layout:4});
  await pending;
  assert.equal(world.tick,0);
  world.dispose();
  portable.dispose();
  engine.dispose();
  console.log('Verified',backend,'including 360 ticks against Pulse Garden and portable JS.');
}
await checkBackend('wasm');
await checkBackend('cpu-js');

const engine = record ? await runtime('wasm') : null;
const model = await maze(engine);
const fields = ['layout','direction','gap','steps','open_cells','bfs_hits','wave_hits','neural_hits',
  'goal_bfs','goal_wave','goal_neural','bfs_accuracy','bfs_recall','bfs_mae','bfs_error_sum',
  'neural_accuracy','neural_recall','neural_mae','neural_error_sum'];
const lines = [fields.join(',')];
const rate = x=>x.toFixed(8);
const trainWalls = new Set();
for (let layout=100;layout<116;layout++) trainWalls.add(grid({layout,gap:0}).walls.join(''));
assert.equal(trainWalls.size,16);
const testWalls = new Set();
let reached=0, open=0, hits=0, errors=0, elapsed=0;
for (let layout=1;layout<=12;layout++) {
  for (const direction of ['left','right']) {
    const arrivals=[];
    assert.ok(!trainWalls.has(grid({layout,gap:0}).walls.join('')));
    for (let gap=0;gap<=6;gap++) {
      model.reset({layout,direction,gap});
      const id = model.walls.join('');
      testWalls.add(id);
      for (let tick=1;tick<=LIMIT;tick++) await model.step();
      const {goal,bfs,wave,neural} = model;
      const sites = grid({layout,direction,gap}).open;
      const base = measure(wave,bfs,sites), learned = model.metrics();
      const count = arr=>sites.reduce((n,i)=>n+Number(arr[i]>=0),0);
      assert.equal(count(bfs),sites.length);
      assert.equal(learned.accuracy,1);
      assert.equal(learned.mae,0);
      assert.equal(model.path.length,bfs[goal]+1);
      for (const i of sites) if (wave[i]>=0) assert.ok(wave[i]>=bfs[i]);
      if (gap===1) {
        assert.ok(model.path.includes(25*WIDTH+40));
        assert.equal(wave[25*WIDTH+40],-1);
      }
      arrivals.push(wave[goal]);
      const row = [layout,direction,gap,LIMIT,sites.length,count(bfs),count(wave),count(neural),
        bfs[goal],wave[goal],neural[goal]];
      for (const m of [base,learned]) row.push(rate(m.accuracy),rate(m.hit/m.reachable),rate(m.mae),m.error);
      lines.push(row.join(','));
      reached += base.reachable;
      open += sites.length;
      hits += base.hit;
      errors += base.error;
      elapsed += wave[goal]-bfs[goal];
    }
    assert.equal(arrivals[0],arrivals[1]);
    assert.ok(arrivals[1]>arrivals[2]);
    if (layout===1) assert.deepEqual(arrivals,[115,115,78,78,78,78,78]);
  }
}
assert.equal(testWalls.size,12*7);
model.dispose();
engine?.dispose();
const csv = lines.join('\n')+'\n';
if (record) writeFileSync(csvFile,csv);
assert.equal(readFileSync(csvFile,'utf8').replaceAll('\r\n','\n'),csv);
console.log('Reproduced',lines.length-1,'trials. Pooled BFS comparison',
  {reached,open,accuracy:reached/open,mae:errors/hits,meanGoalLag:elapsed/(lines.length-1)});
