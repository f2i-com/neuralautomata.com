import { strict as assert } from 'node:assert';
import { readFileSync,writeFileSync } from 'node:fs';
import { createRuntime } from '../../zipp/src/runtime.mjs';
import { swap,modes,glyph } from './index.mjs';

const bytes = readFileSync(new URL('../../zipp/wasm/kernels.wasm', import.meta.url));
const filename = new URL('measurements.csv', import.meta.url);
const delays = [1, 8, 32, 128];
const startSeed = 10001;
const trials = 256;
const same = [0,1,2,3], swapped = [1,0,2,3];

function expected(cues,mode,order,permutation) {
  if (mode === 'none') return [0,0,0,0];
  if (mode === 'shared') return cues;
  if (mode === 'fixed') return cues.map(()=>cues[order[3]]);
  return permutation.map(i=>cues[i]);
}

async function parity(runtime) {
  const ref = await swap(null), zipp = await swap(runtime);
  const compare = () => {
    assert.equal(ref.tick, zipp.tick);
    assert.deepEqual(ref.cues, zipp.cues);
    assert.deepEqual(ref.order, zipp.order);
    assert.deepEqual(ref.slots, zipp.slots);
    assert.deepEqual(ref.answers,zipp.answers);
    assert.equal(ref.matches,zipp.matches);
  };
  try {
    await assert.rejects(zipp.read([0,0]), RangeError);
    await assert.rejects(zipp.read([2,4]), RangeError);
    await assert.rejects(zipp.reset({mode:'unavailable'}), RangeError);
    for (const mode of modes) for (const seed of [18, 10442, 8976]) for (const noise of [false,true]) {
      const options = {seed,mode,noise};
      await ref.reset(options);
      await zipp.reset(options);
      compare();
      assert.deepEqual(zipp.answers,expected(zipp.cues,mode,zipp.order,same));
      // Copies returned to the renderer must not give it a route back into the model.
      zipp.cues.fill(0);
      zipp.slots.fill(0);
      zipp.answers.fill(0);
      compare();
      for (let t = 1; t <= 128; t++) {
        await ref.step();
        await zipp.step();
        assert.equal(zipp.tick,t);
        compare();
        if (!delays.includes(t)) continue;
        const before = ref.slots;
        await ref.read();
        await zipp.read();
        const baseline = ref.answers;
        for (let a=0; a<4; a++) for (let b=a+1; b<4; b++) {
          await ref.read([a,b]);
          await zipp.read([a,b]);
          compare();
          assert.deepEqual(zipp.slots,before);
          const expected = baseline.slice();
          if (mode === 'local') [expected[a],expected[b]] = [expected[b],expected[a]];
          assert.deepEqual(zipp.answers,expected);
        }
      }
    }
  } finally {
    ref.dispose();
    zipp.dispose();
  }
}

function summary() {
  return delays.flatMap(delay => ['normal','swap_top'].map(read => ({
    delay, read, counts: [0,0,0,0], redirected: 0
  })));
}

function collect(model,row) {
  const response = model.answers;
  const input = model.cues;
  for (let q=0; q<4; q++) row.counts[q] += Number(response[q] === input[q]);
  row.redirected += Number(response.every((byte,i)=>byte === input[swapped[i]]));
}

// Each pair of reads interrogates exactly the same eight-bit ring snapshots.
// Disturbance masks and writes are matched by trial seed across strategies.
async function measure(runtime) {
  const model = await swap(runtime);
  const lines = ['mode,flip_probability,delay,read,first_seed,trials,nw_correct,ne_correct,sw_correct,se_correct,correct,queries,exact_fraction,top_pair_exchanged_and_bottom_unchanged'];
  const cues = [];
  try {
    for (const noise of [false,true]) for (const mode of modes) {
      const rows = summary();
      for (let i=0; i<trials; i++) {
        const seed = startSeed + i;
        await model.reset({seed,noise,mode});
        const input = model.cues;
        assert.equal(new Set(input).size,4);
        assert.ok(input.every(x=>x>=1 && x<=255));
        if (!noise && mode === 'local') cues.push(input);
        else assert.deepEqual(input,cues[i]);
        let j = 0;
        for (const delay of delays) {
          while (model.tick < delay) await model.step();
          if (!noise) assert.deepEqual(model.answers,expected(input,mode,model.order,same));
          collect(model,rows[j++]);
          const before = model.answers;
          await model.read([0,1]);
          if (!noise) assert.deepEqual(model.answers,expected(input,mode,model.order,swapped));
          collect(model,rows[j++]);
          assert.deepEqual(await model.read(),before);
        }
      }
      for (const {delay,read,counts,redirected} of rows) {
        const total = counts.reduce((n,x)=>n+x,0);
        const fraction = total/(trials*4);
        const rate = noise && mode !== 'none' ? 1/512 : 0;
        // No-bank readout is forced blank. It is identical in both runs.
        if (mode === 'none' && noise) continue;
        if (read==='normal' && (mode==='local'||mode==='shared')) {
          const transmissions = delay * (mode==='shared'?3:1);
          const theory = ((1+(1-2*rate)**transmissions)/2)**8;
          assert.ok(Math.abs(fraction-theory)<.07);
        }
        lines.push([mode,rate,delay,read,startSeed,trials,...counts,total,4*trials,
          fraction.toFixed(8),redirected].join(','));
      }
    }
  } finally {
    model.dispose();
  }
  return lines.join('\n')+'\n';
}

assert.equal(new Set(Array.from({length:256},(_,byte)=>glyph(byte).join(''))).size,256);
assert.equal(glyph(0).some(Boolean),false);
for (const backend of ['cpu-js','wasm']) {
  const runtime = await createRuntime({backend,wasmBytes:bytes});
  try {
    await parity(runtime);
    console.log('Swap', backend, 'matches portable mode, all six read swaps, clean and noisy.');
    if (backend === 'wasm') {
      const csv = await measure(runtime);
      if (process.argv.includes('--record')) writeFileSync(filename,csv);
      assert.equal(csv,readFileSync(filename,'utf8').replaceAll('\r\n','\n'));
      console.log('Swap reproduced',trials,'paired cue sets, all delays and modes.');
    }
    assert.equal(runtime.residentBytes(),0);
  } finally {
    runtime.dispose();
  }
}
