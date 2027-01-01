// Independent parity, trajectory and paired-outcome checks.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {read,lines,json,jsonl,dataHash,write} from '../../eval/io.mjs';
import {native,hashes} from '../native.mjs';
import {generate} from '../../core.mjs';
import {compare} from './score.mjs';
const [study,old]=process.argv.slice(2);
const path=key=>resolve(study,key);
const load=(key,base=study)=>lines(resolve(base,key+'.jsonl'));
const meta=read(path('study.json'));
assert.equal(meta.prior,null);
assert.equal(meta.models.v65.sha256,hashes.model);
assert.equal(meta.split,'full');
const report={model:hashes.model,historical:{},parity:[],totals:{rows:0,errors:0,stale:0,overflow:0},identical:{},versus63:{}};
const model=await native();
const byWriter={};
for(const folder of ['legacy','routed','live','fresh','reserved']){
 const summary=read(path(folder+'/summary.json'));
 const main=folder==='legacy'?'v65':'v65-v65';
 const release=load(folder+'/'+main);
 const control=load(folder+'/'+main.replaceAll('65','63'));
 report.versus63[folder]=compare(folder,control,release).paired;
 for(const [tag,s] of Object.entries(summary.arms)){
  report.totals.rows+=s.outputs;
  report.totals.errors+=s.outputs-(s.errors.ok||0);
  report.totals.stale+=s.stale;
  report.totals.overflow+=s.overflow;
 }
 if(old&&['legacy','fresh','live'].includes(folder)){
  for(const v of ['v63','v64']){
    const key=folder+'/'+(folder==='legacy'?v:v+'-'+v);
    const baseline=new Map(load(key,old).map(r=>[r.key,r]));
    const current=load(key),details={n:current.length};
    assert.equal(current.length,baseline.size);
    for(const [name,get] of [['tokens',r=>r.raw.tokens],['ids',r=>r.ids],['checked',r=>r.checked],['verified',r=>r.verified]]){
      details[name]=current.filter(r=>JSON.stringify(get(r))===JSON.stringify(get(baseline.get(r.key)))).length;
    }
    report.historical[key]=details;
  }
 }
 const groups=Object.groupBy(release,r=>r.family);
 if(['reserved','fresh'].includes(folder)){
   for(const rows of Object.values(groups)){
    for(const r of [rows[0],rows.at(-1)]){
     const raw=await generate({...r,seed:0},model);
     const match=dataHash(raw.tokens)===dataHash(r.raw.tokens)&&raw.status===r.raw.status&&raw.text===r.raw.text;
     report.parity.push({folder,key:r.key,match,reference:r.raw.tokens,tokens:raw.tokens});
    }
   }
 }
 if(folder==='legacy'){
   for(const v of ['v63','v64','v65'])byWriter[v]=Object.groupBy(load('legacy/'+v).filter(r=>r.family==='D'),r=>r.group);
 }else{
   for(const v of ['v63','v64','v65']){
     const a=load(folder+'/'+v+'-'+v);
     for(const w of ['v63','v64','v65']){
       const key=folder+'/'+v+'-'+w;
       const b=load(key);
       assert.equal(a.length,b.length);
       assert(a.every((r,i)=>r.key===b[i].key&&dataHash(r.ids)===dataHash(b[i].ids)&&dataHash(r.supplied)===dataHash(b[i].supplied)));
       report.identical[key]=b.length;
     }
   }
 }
 console.log('checked',folder);
}
const pairs=Object.keys(byWriter.v63).map(world=>{
 const results={};
 for(const [v,by] of Object.entries(byWriter)){
   const pair=by[world];
   assert.equal(pair.length,2);
   results[v]={pass:pair.every(r=>r.grade.raw),sides:pair.map(r=>({key:r.key,input:r.question,draft:r.raw.text,
     correct:r.grade.raw,checked:r.checked,shown:r.grade.shown,origin:r.origin}))};
 }
 const delta=v=>Number(results.v65.pass)-Number(results[v].pass);
 return {world,kind:byWriter.v63[world][0].kind,versus63:delta('v63'),versus64:delta('v64'),results};
});
assert.equal(pairs.length,500);
report.legacyByTask=Object.fromEntries(Object.entries(Object.groupBy(pairs,r=>r.kind)).map(([kind,group])=>[kind,
  Object.fromEntries(['v63','v64','v65'].map(v=>[v,group.filter(r=>r.results[v].pass).length]))]));
jsonl(path('legacy-pairs.jsonl'),pairs);
const live=Object.fromEntries(['v63-v63','v64-v64','v65-v63','v65-v64','v65-v65'].map(v=>[v,load('live/'+v).filter(r=>r.family==='novel')]));
const changed=live['v65-v65'].map((r,i)=>{
 const replies={};
 for(const [v,rows] of Object.entries(live)){
   const x=rows[i];
   assert.equal(x.key,r.key);
   replies[v]={draft:x.raw.text,raw:x.grade.raw,display:x.display,verified:x.verified,shown:x.grade.shown,origin:x.origin};
 }
 return {key:r.key,question:r.question,replies};
});
assert.equal(changed.length,48);
jsonl(path('changed-wording.jsonl'),changed);
const esc=s=>s.replaceAll('|','\\|').replace(/\s+/g,' ');
const views=['# Changed wording, all 48 drafts','',
 'A cross marks a strict miss. The last column shows what the 6.5 reader and writer displayed. The table in changed-wording.jsonl includes writers swapped onto fixed 6.5 inputs.','',
 '| Question | 6.3 draft | 6.4 draft | 6.5 draft | 6.5 displayed |',
 '|---|---|---|---|---|',...changed.map(({question,replies})=>'| '+[esc(question),...['v63-v63','v64-v64','v65-v65'].map(v=>
  (replies[v].raw?'':'× ')+esc(replies[v].draft)),esc(replies['v65-v65'].display)].join(' | ')+' |')];
write(path('drafts.md'),views.join('\n')+'\n');
json(path('audit.json'),report);
console.log(report.totals,'parity',report.parity.filter(r=>r.match).length,'of',report.parity.length);
