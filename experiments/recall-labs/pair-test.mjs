// Run with --write to refresh the two measurements after intentional changes.
import {writeFileSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {engine,clone,wound,shift,ages} from './pair.mjs';
import {create as sleep} from './sleep.mjs';
import {create as forgetting,strength,boost} from './forgetting.mjs';

function verify(name,rows){
  const text=rows.map(a=>a.join(',')).join('\n')+'\n';
  const file=new URL(name+'.csv',import.meta.url);
  if(process.argv.includes('--write'))writeFileSync(file,text);
  else assert.equal(readFileSync(file,'utf8').replaceAll('\r',''),text);
}
const core=await engine(),lab=await sleep();
await lab.reset();
const initial=await lab.view();
assert.deepEqual(initial.awake,initial.sleep);
for(let k=1;k<=4;k++){
  lab.step();assert.equal((await lab.view()).sleep.copies,1+k);
}
lab.act('damage');
const v=await lab.view();
assert.equal(v.awake.outcome,'stale');assert.equal(v.awake.answer,'Unavailable');
assert.equal(v.sleep.answer,'plums');assert.equal(v.sleep.outcome,'latest');
lab.act('restore');assert.equal((await lab.view()).sleep.copies,5);
await lab.reset({seed:8});lab.act('sleep');lab.act('damage');
assert.equal((await lab.view()).sleep.answer,'Unavailable');
lab.dispose();

const sleepRows=[['story','seed','pattern','loss','shifts','bank','current_survivors','previous','expected','raw','original','adaptive','guarded','original_score','remaining']];
for(let story=0;story<16;story++){
  const s=await core.story(story),i=s.person;
  for(let depth=0;depth<=4;depth++){
    if(depth)shift(s);
    for(const pattern of ['scatter','banks'])for(const loss of [0,25,50,75,100]){
      if(depth>0&&depth<4&&!(pattern==='scatter'&&loss===50))continue;
      for(let j=0;j<4;j++){
        const seed=4*story+j+1,d=clone(s);
        wound(d,loss,seed,pattern);
        const [raw,old,temp,safe]=[
          await core.read(d,i),await core.read(d,i,1,'original'),
          await core.read(d,i,1,'adaptive'),await core.read(d,i,1,'protected')];
        const copies=ages(d,safe.bank).filter(x=>x==='current').length;
        assert.equal(safe.word,copies?s.values[i]:'Unavailable');
        assert.equal(temp.word,safe.word);
        if(depth===4&&copies)assert.equal(old.word,s.values[i]);
        sleepRows.push([story,seed,pattern,loss,depth,safe.bank,copies,s.prior,s.values[i],
          raw.word,old.word,temp.word,safe.word,old.prob.toFixed(5),safe.remaining]);
      }
    }
  }
}
core.dispose();verify('sleep',sleepRows);
const f=await forgetting();
await f.reset();for(let n=0;n<16;n++)f.step();
assert.equal((await f.view()).a.strength,.5);
await f.act('rehearse');
const before=await f.view();
assert.equal(before.a.strength,.75);
assert.deepEqual(await f.view(),before);
await f.act('sleep');assert.deepEqual(await f.view(),before);
await f.act('correct');
const after=await f.view();
assert.equal(after.a.strength,1);assert.equal(after.a.word,'plums');
assert.equal(after.b.word,before.b.word);assert.equal(after.b.strength,.5);
assert.throws(()=>strength(1,5,0));assert.throws(()=>boost(1,-.1));
const rows=[['story','condition','rehearsed','tick','role','name','strength','truth','neural','score','shown','intact']];
for(const mode of ['scale','threshold','fixed'])for(let story=0;story<8;story++)for(let target=0;target<2;target++){
  await f.reset({story,target,mode});
  for(let tick=0;tick<=128;tick++){
    if(tick)f.step();
    if(tick>0&&tick%16===0)await f.act('rehearse');
    if(![0,8,16,32,64,128].includes(tick))continue;
    const {a,b}=await f.view();
    assert.equal(a.direct,a.value);assert.equal(b.direct,b.value);
    if(mode==='fixed')assert.equal(b.word,b.value);
    for(const x of [a,b])rows.push([story,mode,target,tick,x===a?'practice':'passive',x.name,
      x.strength.toFixed(5),x.value,x.actual,x.score.toFixed(5),x.word,x.direct]);
  }
}
f.dispose();verify('forgetting',rows);
console.log('Matched Sleep trials',sleepRows.length-1,'retention probes',rows.length-1);
