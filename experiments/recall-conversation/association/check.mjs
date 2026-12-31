// Fixed comparison of field selection. No factual values or subject state.
import {readFileSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {rank,match,prepare,embed,dot} from './rank.mjs';
import {config} from './weights.mjs';
import {surface,tokens} from './tokens.mjs';
import {seed,suite} from './cases.mjs';

const rows=suite();
const digest=createHash('sha256').update(JSON.stringify(rows)).digest('hex');
assert.equal(digest,'41c77043bcf86fc4d7ecf7afe2155f40714f821e617fd408723c092ed14634b3');
const corpus=JSON.parse(readFileSync(new URL('./phrases.json',import.meta.url),'utf8'));
const phrases=new Set([...corpus.groups.flat(), ...corpus.distractors.flat(), ...corpus.mixed.map(r=>r[0])]
  .map(s=>tokens(s).join(' ')));
assert.equal(phrases.size,config.examples);
const grams=s=>new Set(Array.from(' '+s,(_,i)=>(' '+s+' ').slice(i,i+3)).filter(x=>x.length===3));
function cosine(a,b){
  let common=0;
  for(const token of a)if(b.has(token))common++;
  return common/Math.sqrt(Math.max(1,a.size*b.size));
}
function lexical(q, labels, exact){
  const words=tokens(q,true),key=words.join(' ');
  const scores=labels.map(label=>{
    const other=tokens(label), text=other.join(' ');
    let s=surface(q)===surface(label)?1:key&&key===text?.99:0;
    if(!s&&!exact)s=.94*Math.max(cosine(new Set(words),new Set(other)),cosine(grams(key),grams(text)));
    return {label,s};
  }).sort((x,y)=>y.s-x.s);
  const [a,b]=scores;
  return a.s>=.42&&(!b||a.s-b.s>=.12||a.s>=.99&&a.s>b.s)?a.label:null;
}
const round=x=>Number(x.toFixed(5));
function run({q,group,expected,labels}){
  if(group==='combination')assert(!phrases.has(tokens(q,true).join(' ')),q);
  if(group==='novelLabels')assert(!phrases.has(tokens(expected).join(' ')),expected);
  const p=prepare(q,labels);
  assert.deepEqual(p.query,embed(q,true));
  const {ranking,match:selected}=p.finish(p.labels.map(z=>dot(p.query,z)));
  assert.deepEqual(rank(q,labels),ranking);
  assert.equal(match(q,labels),selected);
  assert.equal(match(q,labels.slice().reverse()),selected);
  const lowPrecision=(v,z)=>v.reduce((s,a,i)=>Math.fround(s+Math.fround(a*z[i])),0);
  assert.equal(match(q,labels,lowPrecision),selected);
  assert.equal(p.labels.length,labels.length);
  for(const vector of [p.query,...p.labels]){
    assert(vector instanceof Float32Array && vector.length===48);
    const length=dot(vector,vector);
    assert(length===0||Math.abs(length-1)<.00001);
  }
  return {group,q,expected,labels,exact:lexical(q,labels,true),lexical:lexical(q,labels,false),neural:selected,
    top:ranking.slice(0,2).map(r=>[r.label,round(r.score)])};
}
const results=rows.map(run);
function count(data){
  const row={n:data.length};
  for(const model of ['exact','lexical','neural']){
    row[model]=data.filter(r=>r[model]===r.expected).length;
    row[model+'Wrong']=data.filter(r=>r[model]!==null&&r[model]!==r.expected).length;
    row[model+'Miss']=data.filter(r=>r[model]===null&&r.expected!==null).length;
  }
  return row;
}
const metrics=Object.fromEntries([...new Set(results.map(r=>r.group))].map(group=>[group,count(results.filter(r=>r.group===group))]));
metrics.answerable=count(results.filter(r=>r.expected!==null));
metrics.refusals=count(results.filter(r=>r.expected===null));
console.table(metrics);
for(const r of results.filter(r=>r.neural!==r.expected)) console.log(r.q,'wanted',r.expected,'got',r.neural,r.top);
const file=new URL('./results.json',import.meta.url);
const report={seed,digest,config,metrics,results};
if(process.argv.includes('--write'))writeFileSync(file,JSON.stringify(report,null,2)+'\n');
else assert.deepEqual(JSON.parse(readFileSync(file,'utf8')), report);
