import assert from 'node:assert/strict';
import { readFileSync,writeFileSync } from 'node:fs';
import { createRuntime } from '../../zipp/src/runtime.mjs';
import { swap } from '../swap/index.mjs';
import './schedule.mjs';
const {clock,BYTES,FIRST_SEED,TRIALS}=await import('./index.mjs');
const wasmBytes=readFileSync(new URL('../../zipp/wasm/kernels.wasm',import.meta.url));
const file=new URL('./measurements.csv',import.meta.url);
const delays=[1,8,16,32,64,128];
const columns=['match_by','noise_per','flip_denominator','slow_period','sample','trials','bytes_per_arm'];
const metrics=['elapsed','transfers','exposures','correct','wrong_bits','exact_fraction','predicted_fraction'];
const csv=[[...columns,...['fast','slow'].flatMap(name=>metrics.map(q=>name+'_'+q)),
  'both_correct','only_fast_correct','only_slow_correct','both_wrong'].join(',')];

// Run independent Memory swap simulations, using its own per-tick PRNG and
// right-shift readout. Match the original cues and every noisy read at the
// sampled exposures, including those longer than Memory swap's visible range.
async function reference(){
  const snapshot=new Map();
  for(const d of [0,...delays,256,512,1024])snapshot.set(d,new Uint8Array(BYTES));
  const m=await swap(null);
  try{
    for(let trial=0;trial<TRIALS;trial++){
      await m.reset({seed:FIRST_SEED+trial,mode:'local',noise:true});
      for(const [d,output] of snapshot){
        while(m.tick<d)await m.step();
        output.set(m.answers,trial*4);
      }
    }
  } finally { m.dispose(); }
  return snapshot;
}
const recorded=await reference();

function summary(lane,denominator){
  const rate=denominator?1/denominator:0;
  const predicted=((1+(1-2*rate)**lane.exposures)/2)**8;
  const estimate=lane.rate;
  assert.ok(Math.abs(estimate-predicted)<.065);
  if(denominator===512&&recorded.has(lane.exposures))
    assert.deepEqual(lane.answers,recorded.get(lane.exposures));
  if(!denominator)assert.equal(lane.correct,BYTES);
  return [lane.elapsed,lane.transfers,lane.exposures,lane.correct,lane.errors,
    estimate.toFixed(8),predicted.toFixed(8)];
}

function record(m){
  const counts=[0,0,0,0];
  for(let i=0;i<BYTES;i++){
    const wrongFast=m.fast.answers[i]!==m.cues[i];
    const wrongSlow=m.slow.answers[i]!==m.cues[i];
    counts[Number(wrongFast)*2+Number(wrongSlow)]++;
  }
  assert.equal(counts[0]+counts[1],m.fast.correct);
  assert.equal(counts[0]+counts[2],m.slow.correct);
  csv.push([m.match,m.noise,m.denominator,m.period,m.tick,TRIALS,BYTES,
    ...summary(m.fast,m.denominator),...summary(m.slow,m.denominator),...counts].join(','));
}

function check(m,ref,t){
  assert.equal(m.tick,t);
  for(const key of ['fast','slow']){
    const lane=m[key],other=ref[key];
    const period=key==='fast'?1:m.period;
    const expectedTime=m.match==='time'?t:t*period;
    assert.equal(lane.elapsed,expectedTime);
    assert.equal(lane.transfers,Math.floor(expectedTime/period));
    assert.equal(lane.exposures,m.noise==='time'?lane.elapsed:lane.transfers);
    assert.equal(lane.history.length,t+1);
    assert.equal(lane.history[t],lane.correct/BYTES);
    assert.equal(lane.correct,other.correct);
    assert.equal(lane.errors,other.errors);
    assert.deepEqual(lane.slots,other.slots);
    assert.deepEqual(lane.answers,other.answers);
  }
  if(m.match===m.noise||!m.denominator)assert.deepEqual(m.fast.answers,m.slow.answers);
  if(m.match==='transfer'&&m.noise==='transfer')assert.deepEqual(m.fast.slots,m.slow.slots);
}

for (const backend of ['cpu-js','wasm']){
  const runtime=await createRuntime({backend,wasmBytes});
  const m=await clock(runtime),ref=await clock(null);
  try{
    assert.equal(m.cues.length,1024);
    assert.deepEqual(m.cues,recorded.get(0));
    assert.throws(()=>m.reset({period:3}),RangeError);
    assert.throws(()=>m.reset({denominator:7}),RangeError);
    assert.throws(()=>m.reset({match:'unknown'}),RangeError);
    const periods=backend==='wasm'?[2,4,8]:[8];
    const rates=backend==='wasm'?[0,128,512,2048]:[512];
    for(const period of periods)for(const denominator of rates){
      for(const noise of ['time','transfer'])for(const match of ['time','transfer']){
        const options={period,denominator,noise,match};
        m.reset(options);
        ref.reset(options);
        check(m,ref,0);
        for(let t=1;t<=128;t++){
          await m.step();
          await ref.step();
          check(m,ref,t);
          if(backend==='wasm'&&delays.includes(t))record(m);
        }
        await m.step();
        assert.equal(m.tick,128);
      }
    }
    console.log('Clock',backend,'matched portable slots, answers, counts and paired fault controls.');
  }finally{
    m.dispose();
    ref.dispose();
    assert.equal(runtime.residentBytes(),0);
    runtime.dispose();
  }
}
const text=csv.join('\n')+'\n';
if(process.argv.includes('--record'))writeFileSync(file,text);
assert.equal(text,readFileSync(file,'utf8').replaceAll('\r\n','\n'));
console.log('Clock verified',csv.length-1,'comparisons over the original 256 Memory swap cue sets.');
