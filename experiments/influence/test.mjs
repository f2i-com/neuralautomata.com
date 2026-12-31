import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRuntime} from '../../zipp/src/runtime.mjs';
import {influence,attention,modes} from './index.mjs';
import {net} from './checkpoint.mjs';

const read=name=>readFileSync(new URL(name,import.meta.url));
const fixture=JSON.parse(read('reference.json'));
const wasm=await createRuntime({backend:'wasm',wasmBytes:read('../../zipp/wasm/kernels.wasm')});
const cpu=await createRuntime({backend:'cpu-js'});
const models=await Promise.all([influence(wasm),influence(cpu),influence(null)]);
let maxReference=0,maxBackend=0;

function close(actual,want,tolerance) {
  const error=Math.abs(actual-want);
  assert.ok(error<tolerance,'Error '+error+' between '+actual+' and '+want);
  return error;
}

// Verify support, normalisation and ranking with a separate full sort.
for (const mode of modes) for (let cue=0;cue<=42;cue++) {
  const p=attention(cue,mode);
  for (let i=0;i<64;i++) {
    const scores=Array.from({length:i+1},(_,j)=>j/net.age+(j===cue?net.salience:0));
    const keep=mode==='off'?0:mode==='full'?i+1:Math.min(4,i+1);
    const sorted=scores.map((_,j)=>j).sort((a,b)=>scores[b]-scores[a]).slice(0,keep);
    const z=sorted.reduce((sum,j)=>sum+Math.exp(scores[j]),0);
    for (let j=0;j<64;j++) {
      if (!sorted.includes(j)) assert.equal(p[64*i+j],0);
      else close(p[64*i+j],Math.exp(scores[j])/z,1e-7);
    }
  }
}

try {
  for (const seed of [1,33,10001,10256]) for (const distance of [21,34,42,55,57,58,61,63]) {
    const index=63-distance, fixtureRow=fixture.distances.indexOf(distance);
    let previous;
    for (const mode of modes) {
      for (const m of models) await m.reset({mode,distance,seed});
      const engine=models[0];
      const pair=[engine.a.input,engine.b.input];
      if (previous) assert.deepEqual(pair,previous);
      previous=pair;
      const [a,b]=pair;
      assert.deepEqual(a.slice(-21),b.slice(-21));
      for (let i=0;i<64;i++) assert.equal(a[i]!==b[i],i===index);
      if (seed===fixture.seed && fixtureRow>=0) {
        assert.deepEqual([...a],fixture.input[fixtureRow*2]);
        assert.deepEqual([...b],fixture.input[fixtureRow*2+1]);
      }
      for (let tick=0;tick<=10;tick++) {
        for (const m of models) {
          if (tick) await m.step();
          assert.equal(m.tick,tick);
          assert.equal(m.history.length,tick+1);
          assert.equal(m.effects[63],m.tv);
          assert.deepEqual(m.history[tick].effects,m.effects);
          assert.ok(m.tv>=0&&m.tv<=1);
          assert.equal(m.hits,Number(m.a.hit)+Number(m.b.hit));
          for (let i=0;i<64;i++) {
            assert.ok(m.effects[i]>=0&&m.effects[i]<=1);
            if (i<index || ((tick<3 || mode==='off') && i>index+2*tick)) assert.equal(m.effects[i],0);
            maxBackend=Math.max(maxBackend,close(m.effects[i],engine.effects[i],.00005));
          }
          for (const side of ['a','b']) {
            const s=m[side];
            close(s.probs.reduce((x,y)=>x+y,0),1,1e-6);
            assert.equal(s.prediction,engine[side].prediction);
            assert.equal(s.cue,s.input[index]);
            assert.deepEqual(s.input,engine[side].input);
            if (tick && seed===fixture.seed && fixtureRow>=0) {
              const target=fixture[mode][2*fixtureRow+Number(side==='b')][tick-1];
              for (let i=0;i<4;i++) maxReference=Math.max(maxReference,close(s.probs[i],target[i],.00005));
            }
          }
          if (mode==='topk' && tick>=3) {
            assert.equal(m.a.weights[index]>0,distance<58);
            if (tick===3 && distance>=58) assert.equal(m.tv,0);
          }
        }
      }
      if (mode==='topk'&&distance===63&&seed===1) {
        assert.equal(engine.a.weights[0],0);
        assert.ok(engine.history[6].tv>0);
      }
      assert.ok(engine.history[0].effects[index]>0, 'The changed symbol should affect its own readout at step zero.');
    }
  }
} finally {
  for (const m of models) m.dispose();
  cpu.dispose();
  wasm.dispose();
}
console.log('Influence passed all 8,256 prefix rows and 96 matched runs. Max PyTorch and backend errors',maxReference,maxBackend);
