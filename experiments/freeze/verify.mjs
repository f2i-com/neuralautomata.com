import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRuntime} from '../../zipp/src/runtime.mjs';
import {freeze} from './index.mjs';
import {freeze as replay} from './portable.mjs';
import {size, end, release, radii, names, survivors} from './shared.mjs';

const wasmBytes = readFileSync(new URL('../../zipp/wasm/kernels.wasm',import.meta.url));
const wasm = await createRuntime({backend:'wasm', wasmBytes});
const cpu = await createRuntime({backend:'cpu-js'});
const live = await freeze(wasm), softn = await replay(), js = await freeze(cpu);
const csv = readFileSync(new URL('measurements.csv',import.meta.url),'utf8').trim().split(/\r?\n/);
const measured = new Map(csv.slice(1).map(s=>{
  const r=s.split(',');
  return [[r[0],r[1],r[2],r[4],r[9]].join('/'),r];
}));
assert.equal(measured.size,5*radii.length*2*3*(end+1));

function compare(a,b) {
  assert.deepEqual(a.frame(),b.frame());
  assert.deepEqual(a.drift,b.drift);
  assert.deepEqual(a.mask,b.mask);
  for (const key of ['first95','changed','overlap','rgb','change']) assert.equal(a[key],b[key]);
}

try {
  for (const block of [true,false]) for (const radius of radii) {
    const opts={seed:1,radius,block};
    await live.reset(opts);
    await softn.reset(opts);
    assert.equal(live.outside.mask.reduce((a,b)=>a+b,0),live.count);
    assert.equal(live.random.mask.reduce((a,b)=>a+b,0),live.count);
    assert.equal(softn.count,live.count);
    const before = live.baseline.frame();
    const survivorsSet = new Set(survivors);
    for (let i=0; i<size**2; i++) if (!survivorsSet.has(i)) {
      assert.equal(live.random.mask[i]+live.outside.mask[i],0);
    }
    for (let t=0; t<=end; t++) {
      if (t) {await live.step(); await softn.step();}
      assert.equal(live.tick,t);
      assert.equal(softn.tick,t);
      assert.equal(live.holding,t<release);
      assert.equal(softn.holding,t<release);
      for (const name of names) {
        const a = live[name];
        compare(a,softn[name]);
        const row = measured.get([1,radius,name,t,Number(block)].join('/'));
        assert.ok(Math.abs(a.overlap-Number(row[5]))<1e-8);
        assert.ok(Math.abs(a.rgb-Number(row[6]))<1e-8);
        assert.ok(Math.abs(a.change-Number(row[7]))<1e-11);
        assert.equal(a.changed,Number(row[8]));
        assert.equal(a.first95,t<Number(row[10]) ? null : Number(row[10]));
        if (t<=release) {
          const frame = a.frame();
          for (const i of survivors) if (a.mask[i]) {
            assert.equal(a.drift[i],0);
            for (let c=0; c<4; c++) assert.equal(frame[4*i+c],before[4*i+c]);
          }
        }
      }
      if (radius===15 && block && t<=release) assert.deepEqual(live.outside.frame(),before);
      if (radius===46) compare(live.baseline,live.outside);
    }
    if (radius===15) assert.equal(live.outside.first95,block ? 46 : 17);
    if (radius===16) assert.equal(live.random.first95,block ? 33 : 17);
    if (!block) assert.equal(live.random.first95,live.baseline.first95);
  }

  // Exercise the CPU fallback with a different schedule and inspect the
  // central repair and survivor response while messages are blocked.
  const options={seed:13,radius:16,block:true};
  await js.reset(options);
  await live.reset(options);
  for (let t=0; t<5; t++) {await js.step(); await live.step();}
  for (const name of names) {
    const a = js[name], b = live[name];
    assert.deepEqual(a.mask,b.mask);
    assert.ok(Math.abs(a.overlap-b.overlap)<1e-5);
    assert.ok(Math.abs(a.rgb-b.rgb)<.01);
    assert.ok(Math.abs(a.change-b.change)<1e-6);
  }
  // Resetting midway restores the original mask and paired schedule.
  await js.reset(options);
  assert.equal(js.tick,0);
  compare(js.baseline, {...js.random,mask:js.baseline.mask});
  console.log('Freeze passed 12 live/portable comparisons at all 61 time points, release controls, CSV and CPU fallback.');
} finally {
  live.dispose(); softn.dispose(); js.dispose(); cpu.dispose(); wasm.dispose();
}
