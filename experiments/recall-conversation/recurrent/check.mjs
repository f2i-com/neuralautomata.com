// Regression and parity checks. Truth comes from the test generator and is
// never passed to answer(). None of these checks suppresses a model error.
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {answer,params} from './model.mjs';
import {config as c,weights} from './weights.mjs';

const read=file=>JSON.parse(readFileSync(new URL(file,import.meta.url),'utf8'));
const corpus=read('english.json');
assert.deepEqual(c.forms,corpus.heldOut);
assert.equal(params,Object.values(weights).reduce((n,w)=>n+w.length,0));
for(const family of ['question','statement']){
  for(const s of c.forms[family])assert(!corpus.train[family].includes(s));
}
const {names,values,rows,seed}=read('reference.json');
const fact=([s,r,v])=>({subject:names[s],relation:c.relations[r],value:values[r][v]});
const stats={},misses=[];
let exact=0,tokenCount=0,scoreDelta=0,attentionDelta=0;
function delta(obs,ref){
  assert.equal(obs.length,ref.length);
  return Math.max(...obs.map((x,i)=>Math.abs(x-ref[i])));
}
for(const [id,r] of rows.entries()){
  const [a,b]=r.query,subject=names[a],relation=c.relations[b];
  const input={story:r.story.map(fact),record:r.record?fact(r.record):null,
    subject,relation,wording:r.style};
  const result=answer(input);
  const {text,tokens,value,attention}=result;
  assert.deepEqual(tokens,r.ids.map(i=>c.vocab[i]),'PyTorch token disagreement on row '+id);
  scoreDelta=Math.max(scoreDelta,delta(result.scores,r.scores));
  attentionDelta=Math.max(attentionDelta,delta(attention,r.attention));
  tokenCount+=tokens.length;
  assert.equal(result.kept,Math.min(input.story.length,12));
  assert.equal(attention.length,result.kept+1+Number(!!input.record));
  assert(Math.abs(attention.reduce((s,v)=>s+v,0)-1)<1e-6);
  const target=r.expected===null?null:values[b][r.expected];
  const wanted=target===null?'I don’t know.':subject+'’s '+relation+' is '+target+'.';
  const ok=text===wanted&&value===target&&tokens.at(-1)==='<end>';
  const stat=stats[r.mode]??={n:0,exact:0,incorrectValue:0,declined:0,other:0};
  stat.n++;
  if(ok){stat.exact++;exact++}
  else{
    if(value!==null&&value!==target)stat.incorrectValue++;
    else if(text==='I don’t know.')stat.declined++;
    else stat.other++;
    misses.push({id,mode:r.mode,wanted,text});
  }
}
assert(scoreDelta<.0001&&attentionDelta<.0001);
const summary={seed,nativeParity:rows.length,tokenCount,scoreDelta:+scoreDelta.toPrecision(4),
  attentionDelta:+attentionDelta.toPrecision(4),exact,stats,misses};

const row={subject:'Mira',relation:'city',value:'Perth'};
const probe=(story,subject='Mira',record=null)=>answer({story,subject,relation:'city',record});
const full=probe([...Array.from({length:12},(_,i)=>({...row,subject:'person '+i,value:'place '+i}))],
  'Mira',{...row,subject:'extra',value:'another place'});
assert.deepEqual([full.slots.subjects.length,full.slots.values.length],[14,13]);
const old=probe([row,...Array.from({length:12},(_,i)=>({...row,subject:'person '+i,value:'place '+i}))]);
assert(!old.slots.values.includes('Perth'));
const folded=probe([row,{...row,subject:' mira ',value:'PERTH'}],'MIRA');
assert.deepEqual(folded.slots,{subjects:['Mira'],values:['Perth']});
const fresh=probe([]);
assert.deepEqual(fresh.slots,{subjects:['Mira'],values:[]});
const substitution=probe([{...row,subject:'Mina',value:'Fremantle'}],'Mina');
assert.deepEqual(probe([row]).tokens,substitution.tokens);
assert.deepEqual(probe([row]).prompt,substitution.prompt);
assert.throws(()=>probe([{...row,relation:'unsupported'}]),RangeError);
console.log('PyTorch and JS',summary.nativeParity,'sequences',tokenCount,'tokens, max differences',
  summary.scoreDelta,summary.attentionDelta);
console.table(stats);
const file=new URL('results.json',import.meta.url);
if(process.argv.includes('--write')) writeFileSync(file,JSON.stringify(summary,null,2)+'\n');
else {
  const saved=read('results.json');
  // JS engines may differ in their final floating-point bits.
  for(const k of ['scoreDelta','attentionDelta']){
    assert(Math.abs(summary[k]-saved[k])<1e-7);delete saved[k];delete summary[k];
  }
  assert.deepEqual(summary,saved);
}
