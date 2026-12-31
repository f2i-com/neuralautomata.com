import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {createRuntime} from '../../zipp/src/runtime.mjs';
import {bloom} from './index.mjs';
import {model} from './model.mjs';
import {targetBytes} from './target.mjs';

const wasmBytes = readFileSync(new URL('../../zipp/wasm/kernels.wasm',import.meta.url));
const runtime = await createRuntime({backend:'wasm', wasmBytes});
const cpu = await createRuntime({backend:'cpu-js'});
const rule = await bloom(runtime), reference = await bloom(cpu);
const target = rule.target();
const round = x => Number(x.toFixed(6));

function observe() {
  const current = rule.frame();
  assert.equal(current.length, rule.size**2*4);
  let error = 0;
  for (let i = 0; i < current.length; i++) {
    if (i%4===3) assert.equal(current[i], 255);
    else error += Math.abs(target[i]-current[i]);
  }
  return {
    softIoU:round(rule.score()),
    rgbMAE255:round(error/(3*rule.size**2)),
    activeFraction:round(rule.coverage())
  };
}

async function advance(ticks, simulation = rule) {
  for (let j=0; j<ticks; j++) await simulation.step();
}

async function verify() {
  const initial = rule.frame();
  assert.equal(rule.coverage(), 1/4225);
  await advance(35);
  const partial = rule.frame();
  assert.ok(rule.score()>.25 && rule.score()<.8);
  rule.reset();
  assert.deepEqual(rule.frame(), initial);
  // Erase the reference image entirely for the replay. A stray target
  // dependency in the local rule would make this frame change.
  const saved = targetBytes.slice();
  try {
    targetBytes.fill(0);
    rule.reset();
    await advance(35);
    assert.deepEqual(rule.frame(),partial);
  } finally {
    targetBytes.set(saved);
  }
  await advance(35, reference);
  assert.ok(Math.abs(rule.score()-reference.score())<1e-5);
  let maximum = 0;
  const cpuFrame = reference.frame();
  for (let i=0; i<partial.length; i++) maximum = Math.max(maximum, Math.abs(partial[i]-cpuFrame[i]));
  assert.ok(maximum<=1);
  await advance(55);
  const grown = observe();
  assert.ok(grown.softIoU>.96 && grown.rgbMAE255<8);
  rule.erase(32,32,15);
  assert.ok(rule.score() < .7);
  await advance(60);
  const repaired = observe();
  assert.ok(repaired.softIoU>.96 && repaired.rgbMAE255<8);
  rule.erase(32,32,44.9);
  const corners = rule.frame();
  const signals = rule.signalFrame();
  assert.equal(rule.coverage(), 4/4225);
  assert.equal(rule.score(),0);
  await advance(90);
  assert.ok(rule.score()>.96);
  rule.erase(32,32,46);
  assert.deepEqual(rule.frame(),corners);
  assert.notDeepEqual(rule.signalFrame(),signals);
  await advance(60);
  assert.equal(rule.coverage(),0);
  assert.equal(rule.score(),0);
  console.log('Bloom passed growth, repair, extinction, deterministic replay and ZIPP WASM/JS parity.');
}

async function record() {
  const seeds = [1, 7, 13, 29, 43];
  const lesions = {
    tip:[32,12,9],
    centre:[32,32,15],
    side:[47,32,19],
    almostAll:[32,32,44.9],
    all:[32,32,46]
  };
  const result = {
    backend:runtime.backend,
    parameters:model.layers.reduce((n,l)=> n+l.weight.length+l.bias.length,0),
    seeds, lesions, growth:{}, repair:{}
  };
  for (const seed of seeds) {
    rule.reset(seed);
    const trajectory = result.growth[seed] = {};
    let previous = 0;
    for (const tick of [0,20,30,40,50,60,90,240]) {
      await advance(tick-previous);
      trajectory[tick] = observe();
      previous = tick;
    }
    assert.ok(trajectory[90].softIoU>.96 && trajectory[240].rgbMAE255<8);
    for (const [name, circle] of Object.entries(lesions)) {
      rule.reset(seed);
      await advance(90);
      rule.erase(...circle);
      const trial = {seed};
      let previous = 0, first = null;
      for (const tick of [0,10,20,30,45,60,90]) {
        for (let j = previous; j < tick; j++) {
          await rule.step();
          if (first===null && rule.score()>=.95) first=j+1;
        }
        trial[tick] = observe();
        previous = tick;
      }
      trial.firstTickAt95 = first;
      assert.ok(name==='all' ? trial[90].softIoU===0 : trial[90].softIoU>.96);
      (result.repair[name] ??= []).push(trial);
    }
  }
  writeFileSync(new URL('./results.json', import.meta.url),JSON.stringify(result,null,2)+'\n');
  const csv = ['case,seed,global_tick,ticks_since_cut,cut_x,cut_y,cut_radius,soft_opacity_iou,rgb_mae_0_to_255,active_fraction,first_tick_after_cut_at_95_percent'];
  for (const seed of seeds) {
    for (const [tick,m] of Object.entries(result.growth[seed])) {
      csv.push(['growth',seed,tick,'','','','',m.softIoU,m.rgbMAE255,m.activeFraction,''].join(','));
    }
    for (const [name,circle] of Object.entries(lesions)) {
      const trial = result.repair[name].find(t=>t.seed===seed);
      for (const [tick,m] of Object.entries(trial)) {
        if (!Number.isInteger(Number(tick))) continue;
        csv.push([name,seed,90+Number(tick),tick,...circle,m.softIoU,m.rgbMAE255,m.activeFraction,trial.firstTickAt95].join(','));
      }
    }
  }
  writeFileSync(new URL('./measurements.csv',import.meta.url), csv.join('\n')+'\n');
  for (const [name,trials] of Object.entries(result.repair)) {
    const mean = t => round(trials.reduce((sum,x)=>sum+x[t].softIoU,0)/seeds.length);
    console.log(name, 'mean overlap 0/30/90',mean(0),mean(30),mean(90),
      'first tick reaching 95% by seed',trials.map(t=>t.firstTickAt95));
  }
}
try {
  await verify();
  if (process.argv.includes('--record')) await record();
} finally {
  rule.dispose(); reference.dispose(); runtime.dispose(); cpu.dispose();
}
