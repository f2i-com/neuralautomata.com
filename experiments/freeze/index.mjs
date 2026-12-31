import {bloom} from '../bloom/index.mjs';
import {centre, cut, release, end, names, grid, survivors, resetMasks, update} from './shared.mjs';

export async function freeze(runtime) {
  const lab = grid();
  const models = {};
  for (const name of names) models[name] = await bloom(runtime);
  const target = models.baseline.target();
  let initial, cachedSeed, revision = 0;

  function observe(name) {
    const branch = models[name];
    const pixels = branch.frame();
    const now = branch.readColours();
    let rgb = 0, change = 0, changed = 0;
    for (let k = 0; k < pixels.length; k+=4) {
      for (let j = k; j < k+3; j++) rgb += Math.abs(pixels[j]-target[j]);
    }
    for (const i of survivors) {
      let largest = 0;
      for (let j = i*4; j < i*4+4; j++) {
        const delta = Math.abs(now[j]-initial.rgba[j]);
        change += delta;
        if (delta > largest) largest = delta;
      }
      lab[name].drift[i] = Number(largest>1/255);
      changed += lab[name].drift[i];
    }
    update(lab[name],lab.tick,pixels,branch.score(),rgb/(3*lab.size**2),
           change/(4*survivors.length),changed);
  }

  lab.reset = async ({radius = 22, seed = 1, block = false} = {}) => {
    const current = ++revision;
    resetMasks(lab,radius,seed);
    lab.block = block;
    if (seed !== cachedSeed) {
      const base = models.baseline;
      base.reset(seed);
      for (let tick=0; tick<90; tick++) {
        await base.step();
        if (current!==revision) return;
      }
      if (base.coverage()!==1) throw new Error('The warm-up did not reach all cells.');
      base.erase(centre, centre, cut);
      initial = base.snapshot();
      cachedSeed = seed;
    }
    for (const name of names) {
      models[name].restore(initial);
      observe(name);
    }
  };

  lab.step = async () => {
    if (lab.tick>=end) return;
    const current = revision;
    for (const name of names) {
      await models[name].step(lab.holding ? lab[name].mask : null, lab.block);
      if (current!==revision) return;
    }
    lab.tick++;
    lab.holding = lab.tick < release;
    for (const name of names) observe(name);
  };
  lab.dispose = () => {
    revision++;
    for (const name of names) models[name].dispose();
  };
  return lab;
}
