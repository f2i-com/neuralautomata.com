// Interactive replay inside the SoftN guest VM. This module imports recorded
// ZIPP output, never the trained weights, graph runtime or WebAssembly.
import {grid, names, release, end, resetMasks, update} from './shared.mjs';
import {decode} from './codec.mjs';
import {trials} from './trials.mjs';

export async function freeze() {
  const lab = grid();
  let samples, schedule, trial;
  function show() {
    const tick = lab.tick;
    const entry = samples.base[tick];
    const base = lab.baseline;
    const changed = decode(base,entry,tick===0);
    update(base,tick,base.pixels,entry[0],entry[1],entry[2],changed);
    for (let i=1; i<names.length; i++) {
      const arm = lab[names[i]];
      const sample = trial[tick][i-1];
      if (!sample || !(sample[5]&1)) arm.pixels.set(base.pixels);
      if (sample) {
        const n = decode(arm,sample,false);
        update(arm,tick,arm.pixels,sample[0],sample[1],sample[2],n);
      } else {
        arm.drift.set(base.drift);
        update(arm,tick,arm.pixels,base.overlap,base.rgb,base.change,changed);
      }
    }
    lab.holding = tick<release;
  }
  lab.reset = async ({radius=22, seed=1, block=false}={}) => {
    resetMasks(lab,radius,seed);
    lab.block = block;
    if (seed!==schedule) {
      if (!trials[seed]) throw new RangeError('This schedule was not recorded for SoftN.');
      samples = JSON.parse(trials[seed]);
      schedule = seed;
    }
    trial = samples[block ? 'b'+radius : radius];
    if (!trial) throw new RangeError('This radius was not recorded for SoftN.');
    show();
  };
  lab.step = async () => {
    if (lab.tick>=end) return;
    lab.tick++;
    show();
  };
  lab.dispose = () => { samples = trial = schedule = null; };
  return lab;
}
