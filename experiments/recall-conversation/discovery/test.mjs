import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createLab} from './lab.mjs';
import {learner} from './learner.mjs';

const equal=assert.deepEqual;
async function exercise(runtime=null){
  const lab=await createLab(runtime);
  try{
    const opening=lab.snapshot();
    equal(opening.events.length,12);
    equal(opening.links.length,6);
    equal(opening.concepts.map(c=>c.support),[4,4,4]);
    equal(opening.pending.evidence,[1,7]);
    equal(opening.pending.partner,'Leo');
    equal(opening.pending.action,'tune');
    equal(opening.pending.cue,'cello');
    const contrast=await lab.predict('Mira','roller');
    equal(contrast.partner,'Finn');
    equal(contrast.action,'print');
    equal(contrast.evidence,[4,10]);
    equal((await lab.predict('Mira','unseen')).partner,null);
    equal(lab.snapshot(),opening);
    const detached=lab.snapshot();
    detached.events[0].features[0]='forged';
    detached.pending.partner='not the prediction';
    equal(lab.snapshot(),opening);
    // Revisions and retractions remove the superseded observations.
    const edited=await lab.revise(7,{partner:'Kai'});
    equal(edited.pending.partner,null);
    equal(edited.links.length,5);
    const changed=await lab.revise(1,{partner:'Kai'});
    equal(changed.pending.partner,'Kai');
    const omitted=await lab.remove(7);
    equal(omitted.pending.partner,null);
    equal(omitted.pending.total,1);
    equal(omitted.events.length,11);
    equal(omitted.round,12);
    await assert.rejects(lab.remove(7));
    await assert.rejects(lab.revise(1,{person:'Kai'}));
    await assert.rejects(lab.revise(13,{partner:'Kai'}));
    await assert.rejects(lab.load({version:1,start:99,log:[]}));
    equal(lab.snapshot(),omitted);
    const saved=JSON.parse(JSON.stringify(lab.save()));
    await lab.reset(0);
    equal(lab.snapshot().pending.partner,null);
    equal(lab.snapshot().concepts,[]);
    equal(await lab.load(saved),omitted);
    equal(await lab.reset(),opening);
    const frames=[opening];
    for(let i=13;i<=36;i++){
      const before=lab.snapshot();
      const current=await lab.next();
      equal(current.last.prediction,before.pending);
      equal(current.last.event.id,i);
      equal(current.events.length,i);
      assert.ok(!current.pending||current.pending.evidence.every(k=>k<=i));
      frames.push(current);
    }
    equal(frames.slice(1,5).map(v=>v.last.status),['confirmed','refuted','abstained','confirmed']);
    equal(frames[2].pending.partner,null);
    equal(frames[3].pending.partner,'Kai');
    equal(frames[3].pending.evidence,[14,15]);
    equal(frames.at(-1).scores,{confirmed:15,refuted:3,abstained:6});
    equal(frames.at(-1).pending,null);
    equal(await lab.next(),frames.at(-1));
    // Changing a historical observation after evaluation must not turn
    // a failed forecast into a success. Save/load replays in original order.
    const replay=await lab.revise(14,{partner:'Leo'});
    equal(replay.scores,frames.at(-1).scores);
    equal(replay.events[13].partner,'Leo');
    equal(await lab.load(lab.save()),replay);
    return frames;
  }finally{lab.dispose()}
}

const reference=await exercise();
const m=learner();
for(const event of reference.at(-1).events){
  const [a,b]=event.features;
  // Changing names and outcomes and swapping the two objects cannot
  // change a concept assignment. Object pairs are the only inputs to it.
  const id=m.observe({id:event.id,person:'someone',partner:'other',features:[b,a,'other '+event.id]});
  equal(id,event.concept);
}
console.log('Verified 36 visits, 24 forecasts, alternative cues, correction, retraction and replay.');
if(process.argv.includes('--zipp')){
  const {createRuntime}=await import('../../../zipp/src/runtime.mjs');
  const wasmBytes=readFileSync(new URL('../../../zipp/wasm/kernels.wasm',import.meta.url));
  for(const backend of ['cpu-js','wasm']){
    const runtime=await createRuntime({backend,wasmBytes});
    try{
      equal(await exercise(runtime),reference);
      console.log('Full forecast and evidence match in Zipp',backend);
    }finally{runtime.dispose?.()}
  }
}
