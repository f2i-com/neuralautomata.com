// Compare the same frozen rule on identical input pairs across all modes.
// The held-out backgrounds and cue pair are also matched across distances.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createRuntime} from '../../zipp/src/runtime.mjs';
import {influence,modes} from './index.mjs';

const wasmBytes=readFileSync(new URL('../../zipp/wasm/kernels.wasm',import.meta.url));
const runtime=await createRuntime({backend:'wasm',wasmBytes});
const m=await influence(runtime);
const steps=[2,3,6,10], n=256;
const rows=['distance,position_1_based,distance_set,mode,step,pairs,last_read_direct_weight,mean_tv,tv_standard_error,predictions_changed,symbols_correct,symbols_total,exact_retrieval,pairs_both_correct'];
const fixed=v=>v.toFixed(8);
try {
  for (let d=21;d<=63;d++) for (const mode of modes) {
    const stats=steps.map(()=>({correct:0,both:0,changed:0,sum:0,squares:0,weight:0}));
    for (let seed=10001;seed<=10000+n;seed++) {
      await m.reset({seed,distance:d,mode});
      for (let i=0;i<steps.length;i++) {
        while (m.tick<steps[i]) await m.step();
        const row=stats[i];
        row.weight=m.a.weights[63-d];
        row.correct+=m.hits;
        row.both+=Number(m.hits===2);
        row.changed+=Number(m.a.prediction!==m.b.prediction);
        row.sum+=m.tv;
        row.squares+=m.tv*m.tv;
        if (steps[i]===2 || mode==='off') assert.equal(m.tv,0);
      }
    }
    for (let i=0;i<steps.length;i++) {
      const {sum,squares,correct,both,changed,weight}=stats[i];
      const se=Math.sqrt(Math.max(0,squares-sum*sum/n)/(n*(n-1)));
      const row=[d,64-d,d<=42?'trained_range':'unseen_distance',mode,steps[i],n,
        fixed(weight),fixed(sum/n),fixed(se),changed,correct,2*n,fixed(correct/(2*n)),both].join(',');
      rows.push(row);
      if ([21,42,57,58,63].includes(d)&&steps[i]===10) console.log(row);
    }
  }
} finally {
  m.dispose();
  runtime.dispose();
}
const file=new URL('measurements.csv',import.meta.url);
const csv=rows.join('\n')+'\n';
if (process.argv.includes('--check')) {
  assert.ok(csv===readFileSync(file,'utf8').replaceAll('\r\n','\n'),'Measurements changed');
  console.log('Reproduced all',rows.length-1,'summary rows.');
} else writeFileSync(file,csv);
