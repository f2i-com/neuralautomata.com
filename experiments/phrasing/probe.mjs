// Run with node experiments/phrasing/probe.mjs. Pass --write to refresh probes.csv.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {parseTurn} from './input.mjs';
import {recall} from './model.mjs';
import {vocab} from './weights.mjs';

const local=file=>new URL(file,import.meta.url);
const {TEST_FACTS:facts,TEST_QUESTIONS:questions}=JSON.parse(readFileSync(local('phrases.json'),'utf8'));
const names=vocab.slice(12,20),colours=vocab.slice(20,32);
assert.equal(facts.length,questions.length);
assert.equal(facts.length,12);
const model=await recall();

function render(template,name,colour=''){
  return template.replace('{name}',name).replace('{colour}',colour).replaceAll(" 's","'s");
}

async function feed(raw,kind,marker){
  const turn=parseTurn(raw,vocab);
  assert.equal(turn.kind,kind,raw);
  if(marker===1)model.clearContext();
  await model.step(marker);
  for(const id of turn.ids)await model.step(id);
}

// The question is temporary. Resume the original conversation before a rewrite.
async function ask(text){
  const snapshot=model.snapshot(),original=structuredClone(snapshot);
  try{
    await feed(text,'ask',1);
    return vocab[model.logits.indexOf(Math.max(...model.logits))];
  }finally{
    model.restore(snapshot);
    assert.deepEqual(model.snapshot(),original);
  }
}

const rows=[];
try{
  for(const [i,fact] of facts.entries()){
    // Rotate the pairing for each phrase. Hold the question fixed across
    // each rewrite so the second answer can be compared with the first.
    const question=questions[(i+5)%questions.length];
    const rewrite=facts[(i+1)%facts.length];
    const row={fact,question,rewrite,cases:0,initial_correct:0,rewrite_correct:0,stale:0};
    for(const name of names)for(const [n,colour] of colours.entries()){
      const replacement=colours[(n+1+i%(colours.length-1))%colours.length];
      assert.notEqual(colour,replacement);
      const prompt=render(question,name)+'?';
      model.reset();
      await feed(render(fact,name,colour)+'.','teach',0);
      const first=await ask(prompt);
      await feed(render(rewrite,name,replacement)+'.','teach',1);
      const last=await ask(prompt);
      row.cases++;
      row.initial_correct+=Number(first===colour);
      row.rewrite_correct+=Number(last===replacement);
      row.stale+=Number(last===colour);
    }
    rows.push(row);
  }
}finally{model.dispose()}

const sum=k=>rows.reduce((n,row)=>n+row[k],0);
const n=sum('cases');
assert.equal(n,1152);
const fields=Object.keys(rows[0]);
const csv=[fields.join(','),...rows.map(row=>fields.map(k=>JSON.stringify(row[k])).join(','))].join('\n')+'\n';
const path=local('probes.csv');
if(process.argv.includes('--write'))writeFileSync(path,csv);
else assert.equal(readFileSync(path,'utf8').replaceAll('\r\n','\n'),csv,'Portable results differ from probes.csv');
console.log('Recall portable JS. Initial',sum('initial_correct'),'/',n,'after rewrite',sum('rewrite_correct'),'/',n,
  'stale',sum('stale'),'/',n,'snapshots restored',2*n);
