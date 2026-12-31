import {createNetwork,example} from './network.mjs';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';

const names=['Mira','Leo','Sora','Vic','Etta','Nia','Luca','Jae'];
const choices=['rice','pears','cake','beets','mint','dates','plums','soup'];
const rounds=16;
function fit(text,seed){
  const m=createNetwork(text,seed);
  const start=m.loss();
  for(let i=0;i<rounds;i++)m.advance(m.size);
  assert.ok(m.loss()<start);
  return m;
}
const rows=[];
for(let seed=1;seed<=32;seed++){
  const labels=Array.from(choices);
  let index=seed*1151;
  for(let i=7;i>0;i--){
    index=Math.imul(index,1664525)+1013904223>>>0;
    const j=index%(i+1);
    [labels[i],labels[j]]=[labels[j],labels[i]];
  }
  const a=names.map(n=>n+' likes');
  const b=names.map(n=>n+' usually asks for');
  const prompts=[...a,...b];
  const corpus=prompts.map((s,i)=>s+' '+labels[i%8]+'.').join('\n');
  const net=fit(corpus,seed);
  const rank=prompts.map(p=>net.predict(p)[0].word);
  const endings=net.endings();
  assert.deepEqual(endings.map(x=>x.predicted),rank);
  assert.equal(endings.filter(x=>x.ambiguous).length,8);
  assert.equal(endings.filter(x=>x.correct).length,rank.filter((x,i)=>x===labels[i%8]).length);
  // The long cues have the same final three tokens, hence identical logits.
  assert.equal(new Set(rank.slice(8)).size,1);
  rows.push({seed,labels,short:rank.slice(0,8),long:rank.slice(8)});
}
const total=rows.length*names.length;
const count=key=>rows.reduce((n,r)=>n+r.labels.filter((v,i)=>r[key][i]===v).length,0);
const sample=fit(example,471);
assert.equal(sample.generate('',0).text,fit(example,471).generate('',0).text);
assert.throws(()=>sample.generate('Unlisted'));
assert.throws(()=>createNetwork('Only one sentence.'));
assert.throws(()=>createNetwork('Hello. '+Array.from({length:125},(_,i)=>'item'+i).join(' ')));
const summaries=Array.from({length:40},(_,i)=>{
  const {text,repeated}=sample.generate('',i);
  assert.ok(text);
  return {text,repeated};
});
const result={rounds,context:3,total,short:count('short'),long:count('long'),example:{parameters:sample.parameters,
  printed:summaries.length,repeated:summaries.filter(s=>s.repeated).length,summaries},rows};
const file=new URL('./results.json',import.meta.url);
if(process.argv.includes('--write'))writeFileSync(file,JSON.stringify(result,null,2)+'\n');
else assert.deepEqual(result,JSON.parse(readFileSync(file,'utf8')));
console.log('Training recall of the next word across 32 refits, short vs long cues',result.short,result.long,'/',total);
console.log('Starter sample',result.example.parameters,'active parameters.',result.example.repeated,'/ 40 outputs exactly repeat training lines.');
