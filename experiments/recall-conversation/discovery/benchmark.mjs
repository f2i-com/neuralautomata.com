// Online prediction. Strict prequential order, with labels kept in the scorer.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {learner,check} from './learner.mjs';

const count=64,seed=418061;
const settings=[
  ['tune','cello','bow','violin','metronome'],
  ['paint','easel','palette','brush','canvas'],
  ['print','ink','paper','roller','press']
];
const names=['Ani','Kiri','Max','Sam','Rae','Bo','Jules','Jo','Mai','Noel','Samir','Amy'];
function world(i){
  let x=seed+i*13537;
  const random=()=>((x=x*16807%2147483647)/2147483647);
  function shuffle(items){
    const a=items.slice();
    for(let j=a.length-1;j>0;j--){
      const k=Math.floor(random()*(j+1));[a[j],a[k]]=[a[k],a[j]];
    }
    return a;
  }
  const actors=shuffle(names);
  const categories=shuffle(settings).map(([action,...objects])=>[action,...shuffle(objects)]);
  // Each person sees two settings with different partners. A new
  // partner is the third, preserving distinct outcomes for the same person.
  const switched=Math.floor(random()*6),exception=(switched+3)%6;
  const stream=[];
  const visits=Array(6).fill(0);
  for(const repeats of [6,6,1]){
    const batch=[];
    // Shuffle entire half-sessions. Shuffling only six events at a time
    // would let the order of a person's past visits betray their next cue.
    for(const j of shuffle(Array.from({length:6*repeats},(_,k)=>k%6))){
      const day=visits[j]++;
      const a=Math.floor(j/2),b=j%2,k=(a+b)%3;
      const [action,...items]=categories[k];
      const objects=random()<.7?shuffle([items[0],shuffle(items.slice(1))[0]]):shuffle(items).slice(0,2);
      const changed=j===switched&&day>=6,anomaly=j===exception&&day===4;
      const person=actors[a],partner=actors[3+(a+(changed||anomaly?2:b))%3];
      const event={id:stream.length+batch.length+1,person,partner,features:[...objects,action]};
      batch.push({day,k,changed,anomaly,event});
    }
    // Preserve the partner labels for this block, break their assignment.
    const scrambled=shuffle(batch.map(row=>row.event.partner));
    batch.forEach((row,n)=>stream.push({...row,permuted:{...row.event,partner:scrambled[n]}}));
  }
  return stream;
}

const blank=()=>({n:0,confirmed:0,refuted:0,abstained:0});
function score(total,guess,event){
  const {status}=check(guess,event);
  total.n++;total[status]++;
  return status;
}
const policies=['learned','raw','last','person','lifetime','shuffled'];
const group=()=>Object.fromEntries(policies.map(k=>[k,blank()]));
const pairs=()=>({n:0,issued:0,both:0});
const outcome={all:group(),warm:group(),changed:Array.from({length:6},group),
  exceptions:group(),contrasts:Object.fromEntries(policies.map(k=>[k,pairs()]))};
const clustering={same:0,together:0,both:0,exactlyThree:0};
const runs=[];
for(let i=0;i<count;i++){
  const m=learner(),shuffled=learner(),prior=[],groups=[];
  const stats=group(),tests=[];
  for(const {day,k,event,permuted,changed,anomaly} of world(i)){
    const {person,features:[cue]}=event;
    const predictions={
      learned:m.decide(person,cue),
      raw:m.decide(person,cue,'object'),
      person:m.decide(person,cue,'person'),
      lifetime:m.decide(person,cue,'lifetime'),
      shuffled:shuffled.decide(person,cue)
    };
    // Non-neural exact cue table, using the most recent visit with the
    // same person and object in either observed object slot.
    const last=prior.findLast(e=>e.person===person&&e.features.slice(0,2).includes(cue));
    predictions.last=last?{partner:last.partner,action:last.features[2]}:{partner:null};
    if(day===12){
      // Neither encounter can teach the other. Keep both out of fitting.
      tests.push({event,permuted,predictions});
      continue;
    }
    for(const policy of policies){
      const actual=policy==='shuffled'?permuted:event;
      const value=predictions[policy];
      score(stats[policy],value,actual);
      score(outcome.all[policy],value,actual);
      if(day>=2)score(outcome.warm[policy],value,actual);
      if(changed)score(outcome.changed[day-6][policy],value,actual);
      if(anomaly)score(outcome.exceptions[policy],value,actual);
    }
    // No hidden context index, anomaly flag or partner rule enters the learner.
    const id=m.observe(event);
    shuffled.observe(permuted);
    prior.push(event);
    for(const [truth,assigned] of groups){
      clustering.same+=Number(truth===k);
      clustering.together+=Number(assigned===id);
      clustering.both+=Number(truth===k&&assigned===id);
    }
    groups.push([k,id]);
  }
  if(new Set(groups.map(row=>row[1])).size===3)clustering.exactlyThree++;
  for(const person of new Set(tests.map(t=>t.event.person))){
    const pair=tests.filter(t=>t.event.person===person);
    assert.equal(pair.length,2);
    assert.notEqual(pair[0].event.partner,pair[1].event.partner);
    assert.notEqual(pair[0].event.features[2],pair[1].event.features[2]);
    for(const policy of policies){
      const result=outcome.contrasts[policy];
      result.n++;
      result.issued+=Number(pair.every(t=>!!t.predictions[policy].partner));
      result.both+=Number(pair.every(t=>check(t.predictions[policy],
        policy==='shuffled'?t.permuted:t.event).status==='confirmed'));
    }
  }
  runs.push(stats);
}
const result={seed,worlds:count,...outcome,clustering,runs};
for(const policy of policies){
  const {n,confirmed,refuted,abstained}=outcome.all[policy];
  assert.equal(n,72*count);
  assert.equal(n,confirmed+refuted+abstained);
}
const file=new URL('./results.json',import.meta.url);
if(process.argv.includes('--write'))writeFileSync(file,JSON.stringify(result)+'\n');
else assert.deepEqual(result,JSON.parse(readFileSync(file,'utf8')));
console.table(outcome.all);
console.table(outcome.warm);
console.table(outcome.changed.map((g,i)=>({visit:i+1,...g.learned,lifetime:g.lifetime.confirmed})));
console.table(outcome.contrasts);
console.log('Exceptions',outcome.exceptions.learned,'Pairwise clustering',clustering);
