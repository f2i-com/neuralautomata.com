// Re-run every registered intervention, write the research CSV and the
// lossless portable replay, or check both against a fresh ZIPP run.
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {createRuntime} from '../../zipp/src/runtime.mjs';
import {freeze} from './index.mjs';
import {names, seeds, radii, end, release, survivors} from './shared.mjs';
import {decode} from './codec.mjs';

const wasmBytes = readFileSync(new URL('../../zipp/wasm/kernels.wasm',import.meta.url));
const runtime = await createRuntime({backend:'wasm', wasmBytes});
const lab = await freeze(runtime);
const csv = [
  'seed,radius,condition,frozen_during_hold,ticks_since_cut,soft_opacity_iou,rgb_mae_0_to_255,survivor_rgba_mae,survivors_changed_gt_1_over_255,block_outgoing,first_tick_at_95_percent'
];
const counts = {}, stats = {overlap:0, rgb:0, change:0, difference95:0};
const results = {};
const encoded = bytes => Buffer.from(bytes).toString('base64');
const maskCount = arm => arm.mask.reduce((a,b)=>a+b,0);
const round = (value,n=8) => Number(value.toFixed(n));

function capture(arm, reference, baseline, prior) {
  let bytes = [], changed = [], flags = 0;
  const delta = [], toggled = [], p = arm.pixels;
  for (let i=0; i<arm.mask.length; ++i) {
    if (arm.drift[i]) changed.push(i&255, i>>8);
    const k = i*4;
    if (prior) {
      if (arm.drift[i]!==prior.drift[i]) toggled.push(i&255,i>>8);
      const q = prior.pixels;
      if (p[k]!==q[k] || p[k+1]!==q[k+1] || p[k+2]!==q[k+2]) {
        delta.push(i&255,i>>8,p[k],p[k+1],p[k+2]);
      }
    }
    if (reference) {
      if (p[k]===reference[k] && p[k+1]===reference[k+1] && p[k+2]===reference[k+2]) continue;
      bytes.push(i&255, i>>8);
    }
    bytes.push(p[k], p[k+1], p[k+2]);
  }
  if (!bytes.length && baseline && arm.change===baseline.change && arm.overlap===baseline.overlap &&
    arm.rgb===baseline.rgb && baseline.drift.every((v,i)=>arm.drift[i]===v)) return null;
  // Store RGB deltas against the cheaper of this tick's control and the
  // last frame. For the survivor overlay, toggle just the changed bits.
  if (prior && delta.length < bytes.length) {
    reference = prior.pixels;
    bytes = delta;
    flags |= 1;
  }
  if (prior && toggled.length < changed.length) {
    changed = toggled;
    flags |= 2;
  }
  const sample = [arm.overlap, arm.rgb, arm.change, encoded(bytes), encoded(changed)];
  if (flags) sample.push(flags,arm.changed);
  const restored = {pixels:reference ? reference.slice() : new Uint8ClampedArray(p.length),
                    drift:prior ? prior.drift.slice() : new Uint8Array(arm.mask.length)};
  assert.equal(decode(restored,sample,!reference), arm.changed);
  assert.deepEqual(restored.pixels,p);
  assert.deepEqual(restored.drift,arm.drift);
  return sample;
}

for (const seed of seeds) {
  const samples = {base:[]};
  for (const block of [false,true]) for (const radius of radii) {
    await lab.reset({seed,radius,block});
    assert.equal(maskCount(lab.outside),maskCount(lab.random));
    const rows = [];
    const trial = [];
    const prior = {};
    let previous = null;
    counts[radius] = lab.count;
    for (let tick=0; tick<=end; tick++) {
      if (tick) await lab.step();
      const base = lab.baseline;
      const frame = capture(base,previous);
      if (radius===radii[0] && !block) samples.base.push(frame);
      else assert.deepEqual(samples.base[tick],frame);
      previous = base.pixels;
      const patches = [];
      for (const name of names) {
        const arm = lab[name];
        if (name!=='baseline') {
          patches.push(capture(arm,base.pixels,base,prior[name]));
          prior[name] = {pixels:arm.pixels,drift:arm.drift.slice()};
        }
        if (tick<=release) for (const i of survivors) assert.ok(!arm.mask[i]||!arm.drift[i]);
        if (radius===15&&name!=='baseline'&&tick<=release) assert.equal(arm.change,0);
        for (const k of ['overlap','rgb','change']) stats[k] = Math.max(stats[k],Math.abs(arm[k]-base[k]));
        rows.push([seed,radius,name,name==='baseline'?0:lab.count,tick,round(arm.overlap),
                   round(arm.rgb),round(arm.change,11),arm.changed,Number(block)]);
      }
      trial.push(patches);
    }
    samples[block ? 'b'+radius : radius] = trial;
    for (const row of rows) csv.push([...row, lab[row[2]].first95].join(','));
    for (const name of names) {
      assert.notEqual(lab[name].first95,null);
      stats.difference95 = Math.max(stats.difference95,Math.abs(lab[name].first95-lab.baseline.first95));
    }
  }
  // The portable comparison uses the first schedule and every setting.
  if (seed===seeds[0]) results[seed] = JSON.stringify(samples);
  console.log('Schedule',seed,'complete',JSON.stringify(samples).length,'bytes');
}
lab.dispose();
runtime.dispose();
console.log('Masks',counts,'Largest absolute differences from baseline',stats);
for (const [name,value] of [
  ['measurements.csv',csv.join('\n')+'\n'],
  ['trials.mjs','// Generated by record.mjs. Load only one paired schedule at a time.\nexport const trials = '+JSON.stringify(results,null,2)+';\n']
]) {
  const file = new URL(name,import.meta.url);
  if (process.argv.includes('--check')) assert.ok(readFileSync(file,'utf8').replaceAll('\r\n','\n')===value,name+' differs from fresh results.');
  else writeFileSync(file,value);
}
