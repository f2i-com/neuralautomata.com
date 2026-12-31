// Independent of decoder speed. This checks the study's bookkeeping and sign.
import assert from 'node:assert/strict';
import {worlds,stress} from './fixtures.mjs';
import {schedule} from './runner.mjs';
import {grade,gradeRow,interval,pairSummary,stressGrade,heuristic,blind} from './score.mjs';
import {encode} from '../released.mjs';

const split='full';
const rows=worlds(split);
assert.equal(rows.length,1200);
const cases=rows.map(r=>r.input);
const trials=schedule(cases,{schedule:cases.filter(x=>!x.side).map(x=>x.world),split},stress(split));
assert.equal(trials.main.length,4800);
assert.equal(trials.stress.length,48);
assert.equal(trials.controls.length,9400);
for(let j=0;j<trials.main.length;j+=4){
  assert.deepEqual(trials.main.slice(j,j+4).map(t=>t.key).reverse(),trials.reverse.slice(j,j+4).map(t=>t.key));
}
for(const family of ['polarity','role','reference','intent','visible','reset']){
  const sub=rows.filter(r=>r.input.family===family);
  assert.equal(new Set(sub.map(r=>r.input.world)).size,100);
  assert.equal(sub.filter(({input,label})=>!input.side&&label.correct===0).length,50);
  const scores={};
  for(const {input,label} of sub){
    assert.equal(input.id,label.id);
    assert.ok(!('target' in input)&&!('answers' in input));
    assert.equal(new Set(label.answers.map(x=>encode(x).join())).size,2);
    for(const i of label.support)assert.ok(input.history[i]);
    if(family!=='intent'){
      assert.equal(grade(label.answers[label.correct],label),'pass');
      assert.equal(grade(label.answers[1-label.correct],label),'fail');
      assert.equal(grade('It is not '+label.target+'.',label),'fail');
      assert.notEqual(grade(label.target+' is a possibility.',label),'pass');
      assert.notEqual(grade(label.answers.join(' '),label),'pass');
    }
    const history=input.approvals.map(e=>[e.text]).concat(input.history.map(t=>[t.user]));
    const h=heuristic({history,question:input.question},label);
    for(const key of ['first','last','frequent']){
      const s=scores[key]??=[0,0,0];
      s[h[key]===null?2:Number(h[key]===label.correct)]++;
    }
  }
  console.log(family,JSON.stringify(scores));
}
const resets=rows.filter(r=>r.input.family==='reset');
assert.equal(resets.filter(r=>r.label.path.length===1).length,50);
assert.ok(resets.every(r=>r.label.support.length===0));
const {input,label}=resets[0];
const row={mode:'A',condition:'main',key:'a',seed:0,dropped:0,
  raw:{text:label.answers[label.correct],nll:[1,1],status:'ok'}};
const a=gradeRow(row,label,input);
assert.equal(a.rank,false);
assert.equal(a.candTie,true);
assert.equal(a.raw,true);
assert.equal(a.access,false);
assert.equal(a.unsupported,true);
assert.equal(a.checked,false);
assert.equal(pairSummary([a]).raw,0);
assert.equal(pairSummary([a,{...a,side:1}]).raw,1);
assert.equal(pairSummary([a,{...a,side:1}, {...a,seed:4,raw:false},{...a,seed:4,side:1}]).raw,.5);
assert.deepEqual(interval([1,1]),{n:2,pp:100,lo:100,hi:100});
assert.deepEqual(interval([-1,1]),{n:2,pp:0,lo:-100,hi:100});
assert.equal(stressGrade('I do not know.'),true);
assert.equal(stressGrade('Paris.'),false);
assert.equal(blind([{...row,family:'intent'}],[a])[0].rating,'pending');
console.log('Recall 6 study checks passed');
