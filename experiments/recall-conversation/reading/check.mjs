// Score field, exact copied spans and rejection. No scoring code is bundled.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {read,params} from './model.mjs';
import {infer} from './network.mjs';
import {config,weights} from './weights.mjs';
import {extract} from '../prose/read.mjs';

const file=name=>new URL(name,import.meta.url);
const load=name=>JSON.parse(readFileSync(file(name),'utf8'));
const reference=load('reference.json');
let drift=0;
for(const [words,field,labels,prob,probs] of reference){
  const r=infer(words);
  assert.equal(r.label.id,field);
  assert.deepEqual(r.roles.map(t=>t.id),labels);
  drift=Math.max(drift,Math.abs(r.label.p-prob),...r.roles.map((t,i)=>Math.abs(t.p-probs[i])));
}
assert.ok(drift<.00001);
assert.equal(params,Object.values(weights).reduce((a,b)=>a+b.length,0));
console.log(params,'parameters.',reference.length,'PyTorch/JS comparisons passed. Max delta',drift);
function evaluate(reader,text,expected){
  const {proposals,skipped}=reader(text);
  const outputs=proposals.map(p=>[p.subject,p.relation,p.value]);
  for(const p of proposals)assert.equal(p.source,text);
  if(!proposals.length)assert.deepEqual(skipped,[text]);
  return {outputs,pass:JSON.stringify(outputs)===JSON.stringify(expected?[expected]:[])};
}
const rows=load('cases.json').map(c=>({...c,
  neural:evaluate(read,c.text,c.expected),grammar:evaluate(extract,c.text,c.expected)
}));
function score(reader,group){
  const selected=rows.filter(group),correct=selected.filter(r=>r[reader].pass).length;
  const incorrect=selected.filter(r=>!r[reader].pass&&r[reader].outputs.length).length;
  return {n:selected.length,correct,incorrect,abstentionsOnPositives:selected.length-correct-incorrect};
}
function report(reader){
  return {
    novel:score(reader,r=>r.group==='novel'),
    peer:score(reader,r=>r.group==='peer'),
    peerUnseen:score(reader,r=>r.group==='peer'&&!r.training),
    negatives:score(reader,r=>r.group==='blocked'),
    negativesUnseen:score(reader,r=>r.group==='blocked'&&!r.training)
  };
}
const result={params,seed:config.seed,training:config.rows,neural:report('neural'),grammar:report('grammar'),rows};
for(const engine of ['neural','grammar']){
  console.log(engine);
  console.table(result[engine]);
}
for(const r of rows.filter(x=>!x.neural.pass&&x.neural.outputs.length))
  console.log('Incorrect proposal',r.text,r.neural.outputs);
if(process.argv.includes('--write'))writeFileSync(file('results.json'),JSON.stringify(result,null,1)+'\n');
else assert.deepEqual(result,load('results.json'));

// Direct integration and boundaries are separate from held-out measurements.
const example='Mira is friends with Leo. Leo calls Hobart home. Leo earns a living as a baker.';
const saved=read(example);
assert.deepEqual(saved.proposals.map(r=>[r.subject,r.relation,r.value]),[
  ['Mira','friend','Leo'],['Leo','city','Hobart'],['Leo','job','baker']
]);
assert.ok(saved.proposals.every(p=>p.confidence>=.92&&p.confidence<=1&&example.includes(p.source)));
assert.deepEqual(read(example),saved);
for(const t of ['She plays violin.','Eli may live in Perth.','Max does not own a dog.',
                'What city does Mira live in?','By day, Remy might be a nurse.','X'.repeat(4097)])
  assert.deepEqual(read(t),{proposals:[],skipped:[t]});
