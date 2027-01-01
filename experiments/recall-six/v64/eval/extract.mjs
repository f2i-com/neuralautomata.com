// Convert a finished study to small, side-by-side inspection files.
import {resolve} from 'node:path';
import {mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {read,lines,jsonl,write} from '../../eval/io.mjs';
const [source,out]=process.argv.slice(2);
assert(source&&out,'Pass the completed study folder and a fresh review folder');
assert.equal(read(resolve(source,'complete.json')).split,'full');
const arms=['v63-v63','v63-v64','v64-v63','v64-v64'];
const input=file=>lines(resolve(source,file+'.jsonl'));
const app=Object.fromEntries(arms.map(tag=>[tag,new Map(input('live/'+tag).filter(r=>r.family==='novel').map(r=>[r.key,r]))]));
const items=[...app['v63-v63']].map(([key,r])=>{
  const replies={};
  for(const tag of arms){
    const x=app[tag].get(key);
    assert.equal(x.question,r.question);
    replies[tag]={raw:x.raw.text,pass:x.grade.raw,display:x.display,verified:x.verified,checkedPass:x.grade.shown,origin:x.origin};
  }
  return {key,question:r.question,replies};
});
assert.equal(items.length,48);
const fixed=Object.fromEntries(['v62','v63','new','mixed','v64'].map(tag=>[tag,Object.groupBy(
  input('legacy/'+tag).filter(r=>r.family==='D'),r=>r.group)]));
const pairs=Object.entries(fixed.v63).map(([world,before])=>{
  const sides=Object.fromEntries(Object.entries(fixed).map(([tag,group])=>{
    assert.equal(group[world].length,2);
    return [tag,group[world].map(r=>({side:r.side,draft:r.raw.text,rawPass:r.grade.raw,pending:r.grade.pending,
      checked:r.checked,checkedPass:r.grade.shown,origin:r.origin}))];
  }));
  const success=tag=>sides[tag].every(r=>r.rawPass);
  const delta=Number(success('v64'))-Number(success('v63'));
  return {world,task:before[0].task,delta,sides};
});
assert.equal(pairs.length,500);
mkdirSync(out);
jsonl(resolve(out,'changed-wording.jsonl'),items);
jsonl(resolve(out,'legacy-pairs.jsonl'),pairs);
const escape=s=>s.replaceAll('|','\\|').replace(/\s+/g,' ');
const views=['# Changed wording, drafts before checking','',
  'Each reader follows its own conversation. A cross runs both writers on that reader’s identical recorded input. A × flags a strict draft miss. The machine-readable file also includes verification and displayed answers.','',
  '| Turn | Question | '+arms.map(tag=>tag.replaceAll('v63','6.3').replaceAll('v64','6.4').replace('-',' reader, writer ')).join(' | ')+' |',
  '|---|---|---|---|---|---|',...items.map(({key,question,replies})=>'| '+[key,escape(question),...arms.map(tag=>
  (replies[tag].pass?'':'× ')+escape(replies[tag].raw))].join(' | ')+' |')];
write(resolve(out,'drafts.md'),views.join('\n')+'\n');
