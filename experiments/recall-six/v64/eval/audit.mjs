// Optional, read-only cross-check. Does not select a checkpoint, rerun an app
// reader or edit the study. Takes a study path, optionally a 6.3 output root.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {read,lines,dataHash,norm} from '../../eval/io.mjs';
import {interval} from '../../eval/score.mjs';
import {native,hashes} from '../native.mjs';
import {generate} from '../../core.mjs';
const [root,old]=process.argv.slice(2);
const summary=read(resolve(root,'complete.json'));
assert.equal(summary.model,hashes.model);
const out={hash:hashes.model,wasm:[],baseline:{},details:{}};
const rows=name=>lines(resolve(root,name+'.jsonl'));
const split=(values,field)=>Object.entries(Object.groupBy(values,field));
function archive(name,original,id){
  const actual=rows(name),index=new Map(lines(resolve(old,original)).map(r=>[id(r),r]));
  const counts={n:actual.length};
  for(const row of actual){
    const before=index.get(row.key);
    assert(before,'No control archived for '+row.key);
    for(const [key,value,prior] of [['input',row.ids,before.ids],['tokens',row.raw.tokens,before.raw.tokens],['checked',row.checked,before.checked],['verified',row.verified,before.verified]]){
      counts[key]=(counts[key]||0)+Number(JSON.stringify(value)===JSON.stringify(prior));
    }
  }
  out.baseline[name]=counts;
}
if(old){
  archive('legacy/v63','v63/main.jsonl',r=>r.key);
  archive('live/v63-v63','chats/v63.jsonl',r=>r.group+'-'+r.j);
}
const tests=rows('challenge');
const worlds=new Map(tests.map(t=>[t.group+'-'+t.side,t]));
const model=await native();
const values=rows('fresh/v64-v64');
for(const [family,records] of split(values,r=>r.family)){
  for(const position of [0,records.length-1]){
    const row=records[position];
    const nativeDraft=await generate({...row,seed:0},model);
    out.wasm.push({key:row.key,status:nativeDraft.status,text:nativeDraft.text,tokens:nativeDraft.tokens,
      match:nativeDraft.status===row.raw.status&&nativeDraft.text===row.raw.text&&dataHash(nativeDraft.tokens)===dataHash(row.raw.tokens)});
  }
}
for(const tag of ['v63-v63','v64-v64']){
  const cases=rows('fresh/'+tag);
  const names=cases.filter(x=>x.family==='names');
  const verified=r=>r.grade.value&&r.verified;
  const sentence=r=>verified(r)&&r.grade.source&&r.grade.person;
  const grouped=split(names,r=>r.group).map(([k,v])=>v);
  const d=out.details[tag]={names:{correctVerified:names.filter(verified).length,withSentence:names.filter(sentence).length,
    sentencePairs:grouped.filter(v=>v.every(sentence)).length,withOffsets:names.filter(r=>sentence(r)&&r.grade.offset).length}};
  d.intent={};
  for(const [action,records] of split(cases.filter(r=>r.family==='intent'),r=>r.grade.action)){
    d.intent[action]={n:records.length,decisions:records.filter(r=>r.grade.actionMatch).length,repairs:records.filter(r=>r.repaired).length};
    for(const label of ['rawSocial','shownSocial']){
      const grades=records.map(r=>r.grade[label]);
      const replies=records.map(r=>norm(label==='rawSocial'?r.raw.text:r.display));
      d.intent[action][label]={distinct:new Set(replies).size,noQuestion:grades.filter(v=>!v.questions).length,
        multiple:grades.filter(v=>v.questions>1).length,pass:grades.filter(v=>v.pass).length};
    }
  }
  d.story={};
  for(const [kind,records] of split(cases.filter(r=>r.family==='narrative'),r=>r.kind)){
    d.story[kind]={n:records.length,known:records.filter(r=>!r.grade.unknown).length,
      knownShown:records.filter(r=>!r.grade.unknown&&r.grade.shown).length,
      withheld:records.filter(r=>r.grade.unknown&&r.grade.shown).length};
  }
}
const original=new Map(rows('fresh/v63-v63').map(r=>[r.key,r.grade]));
const byContext=split(values.filter(r=>r.family==='intent'),r=>dataHash(worlds.get(r.key).history));
const byGroup=byContext.map(([_,records])=>split(records,r=>r.group).map(([id,both])=>{
  assert.equal(both.length,2);
  return Number(both.every(r=>r.grade.shown))-Number(both.every(r=>original.get(r.key).shown));
}));
out.contextSensitivity={worlds:byGroup.flat().length,contexts:byGroup.length,
  uniqueTurns:new Set(tests.filter(t=>t.family==='intent').map(t=>dataHash([t.history,t.question]))).size,
  equalWeightPerContext:interval(byGroup.map(v=>v.reduce((a,b)=>a+b,0)/v.length))};
console.log(JSON.stringify(out,null,2));
