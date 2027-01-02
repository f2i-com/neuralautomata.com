/* Challenge the same two argument taggers with positive and reversed candidates.
   Evidence offsets locate pairs for this diagnostic only. The reader never receives these labels. */
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
for(const k of ['weights','order','semantic-weights','semantic'])require('./viewer/'+k+'.js');
const matched=Semantic22.create(MeaningWeights),labels=MeaningWeights.labels;
require('./results/supervised.js');
const supervised=Semantic22.create(MeaningWeights);
const same=(a,b)=>String(a)===String(b);
const entries=JSON.parse(fs.readFileSync('results/semantic-replay.json'));
let maxDelta=0,n=0,disagreements=0;
for(const {tokens,logits} of entries){
 const z=matched.logits(tokens)[0];
 for(const [i,v] of logits.entries()){maxDelta=Math.max(maxDelta,Math.abs(v-z[i]));n++}
 if(z.indexOf(Math.max(...z))!==logits.indexOf(Math.max(...logits)))disagreements++;
}
assert.equal(disagreements,0);assert.ok(maxDelta<.03);
const test=fs.readFileSync('../language-nca-2.0/runs/data/test.jsonl');
const result={script:sha(fs.readFileSync(__filename)),data:sha(test),parity:{n,maxDelta,disagreements},asserted:0,eligible:0,aligned:0,counts:{},examples:[]};
const cache=new Map();
function compare(tokens){
 const k=tokens.join('/');
 if(!cache.has(k))cache.set(k,{matched:matched.infer(tokens),supervised:supervised.infer(tokens)});
 return cache.get(k);
}
for(const w of test.toString('utf8').trim().split('\n').map(t=>JSON.parse(t)))for(const p of w.passages){
 for(const f of p.facts){
  if(f.status!=='asserted')continue;
  result.asserted++;
  if(!labels.includes(f.relation)||f.relation==='moved_with')continue;
  result.eligible++;
  const sentence=p.sentences[f.source.sentence-1];
  const items=Semantic22.tokenize(sentence);
  const names=items.filter(t=>t.k==='N');
  const s=names.find(t=>same(t.span,f.subjectSpan)),o=names.find(t=>same(t.span,f.objectSpan));
  if(!s||!o||s===o||items.length>19||names.length>4)continue;
  if(p.facts.some(g=>g.source.sentence===f.source.sentence&&g.relation===f.relation&&g.value===f.subjectName&&g.subjectName===f.value))continue;
  result.aligned++;
  const predict=(a,b)=>compare(['cls',...items.map(t=>t===a?'S':t===b?'O':t.k)]);
  const positive=predict(s,o),foil=predict(o,s);
  for(const setting of ['matched','supervised']){
   const a=positive[setting].probs[f.relation],b=foil[setting].probs[f.relation];
   for(const key of ['overall','panel-'+w.panel,'relation-'+f.relation]){
    const rec=(result.counts[key]??={})[setting]??={n:0,kept:0,acceptedReverse:0,bothCorrect:0};
    rec.n++;rec.kept+=+(a>=.94);rec.acceptedReverse+=+(b>=.94);rec.bothCorrect+=+(a>=.94&&b<.94);
   }
   if(result.examples.length<12&&w.id.endsWith('0')&&setting==='matched'&&
     (a<.94||b>=.94||foil.supervised.probs[f.relation]>.94))
    result.examples.push({id:w.id,text:sentence.text,subject:s.word,relation:f.relation,value:o.word,trueScore:a,swapScore:b,controlSwapScore:foil.supervised.probs[f.relation]});
  }
 }
}
console.log(result.asserted,result.eligible,result.aligned,result.counts.overall,result.parity);
fs.writeFileSync('results/roles.json',JSON.stringify(result,null,2)+'\n');
