// Exploratory follow-up on a known weakness. Fixed own histories, no rollouts.
// node experiments/recall-six/v70/focus.mjs ../recall70-work cuda:0
import {resolve} from 'node:path';
import {existsSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {read,lines,json,jsonl,digest,norm} from '../eval/io.mjs';
import {lab,route,packed} from '../v64/eval/engine.mjs';
import {inference} from '../v66/eval/inference.mjs';
import {prompt} from '../released.mjs';
import * as frozen from './chat.mjs';

const [dir,device='cuda:0']=process.argv.slice(2);
const source=k=>resolve(dir,'eval/release',k),to=k=>resolve(dir,'replay/focus',k);
if(existsSync(to('')))throw Error('Choose a new root with no replay/focus directory.');
const study=read(source('study.json')),model=packed(resolve(lab,'v70'));
assert.equal(study.models.candidate.sha256,model.sha256);
for(const f of ['v70/chat.mjs','v70/context.mjs','v70/eval/score.mjs','v68/eval/score.mjs','v67/eval/score.mjs'])
  assert.equal(digest(resolve(lab,f)),study.source[f]);
const full=lines(source('thread/app.jsonl'));
const turns=full.filter(r=>r.family==='follow');
assert.equal(turns.length,32);
const arms=['actual','removed','subject'],inputs=[],jobs=[];
for(const row of turns){
 const {key,side,world,turn,question,supplied}=row;
 assert.equal(row.action,'ask');assert.equal(turn,3);
 const own=full.filter(r=>r.side===side&&r.world===world&&r.turn<turn).map(r=>[r.question,r.display]);
 assert.deepEqual(supplied,own);
 const job=await route(frozen,question,own);
 jobs.push(job);
 assert.deepEqual(job.turn.ids,row.ids);
 assert.deepEqual(job.turn.history,row.history);assert.deepEqual(row.history,own.slice(-row.history.length));
 assert.deepEqual(job.turn.context,row.context);
 assert.equal(job.turn.action,row.action);
 const {sourceTurn,start,end,text}=row.context;
 assert.equal(own[sourceTurn][0].slice(start,end),text);
 // Pick the first whole sentence of the user's introduction, including
 // punctuation. No answer vocabulary or scorer data is available here.
 const index=own.findIndex(([user])=>/^My new hobby is /i.test(user));
 assert(index>=0&&index<sourceTurn);
 const sentence=own[index][0].match(/^[^.!?]+[.!?]/u)[0];
 const references={actual:{sourceTurn,start,end,text},removed:null,subject:{sourceTurn:index,start:0,end:sentence.length,text:sentence}};
 const original='[ask]\nEarlier: '+text+'\n'+question;
 assert.equal(row.formatted,original);
 for(const arm of arms){
   const ref=references[arm],formatted='[ask]\n'+(ref?'Earlier: '+ref.text+'\n':'')+question;
   const {tokens:ids,omitted}=prompt(formatted,row.history);
   assert(!omitted&&ids.length<=160);
   if(arm==='actual')assert.deepEqual(ids,row.ids);
   inputs.push({key,world,side,arm,question,action:row.action,supplied:own,history:row.history,ref,formatted,ids});
 }
}
const batch=12;
mkdirSync(to(''),{recursive:true});
jsonl(to('inputs.jsonl'),inputs);
const meta={exploratory:true,writer:model.sha256,batch,device,inputs:digest(to('inputs.jsonl')),
  code:digest(resolve(lab,'v70/focus.mjs')),scorer:study.source['v70/eval/score.mjs'],
  original:digest(source('thread/app.jsonl')),study:digest(source('study.json')),
  design:'Same own histories, same ask action and frozen checker. Change only the writer reminder line. One sentence template, two question templates, 16 worlds. Chosen after inspecting the study. No future turns generated.'};
json(to('study.json'),meta);
const engine=await inference({device,batch,to,models:{v70:model}});
let drafts;
try{drafts=await engine.decode('v70',inputs.map(({ids})=>({ids})))}
finally{engine.close()}
assert.equal(drafts.length,96);
// Load scoring targets only after every intervention has been decoded.
assert.equal(digest(source('reserved.jsonl')),read(source('freeze70.json')).sha256);
const targets=lines(source('reserved.jsonl'));
const {gradeThread}=await import('./eval/score.mjs');
const records=[];
for(const [i,input] of inputs.entries()){
 const j=Math.floor(i/arms.length),row=turns[j],raw=drafts[i];
 const target=targets.find(t=>t.group===row.group&&t.side===row.side);
 assert.equal(target.question,input.question);
 const reply=await jobs[j].finish(raw);
 assert(!reply.stale&&!reply.verified);
 assert.deepEqual(reply.raw,raw);
 assert.equal(reply.action,row.action);
 const {display,origin}=reply,grade=gradeThread(target,reply);
 if(input.arm==='actual'){
   assert.deepEqual(raw,row.raw);
   assert.equal(display,row.display);
   assert.deepEqual(grade,row.grade);
 }
 records.push({key:input.key,world:input.world,side:input.side,arm:input.arm,raw,display,origin,grade});
}
jsonl(to('results.jsonl'),records);
const stats={};
for(const arm of arms){
 const rows=records.filter(r=>r.arm===arm),pairs=Object.values(Object.groupBy(rows,r=>r.world));
 assert.equal(pairs.length,16);assert(pairs.every(([x,y,...rest])=>x.side!==y.side&&!rest.length));
 const counts=k=>({passes:rows.filter(r=>r.grade[k]).length,both:pairs.filter(p=>p.every(r=>r.grade[k])).length,
   topical:rows.filter(r=>r.grade[k+'Social'].topical).length,exactEcho:rows.filter(r=>r.grade[k+'Social'].repeat).length,
   distinct:new Set(rows.map(r=>norm(k==='raw'?r.raw.text:r.display))).size});
 stats[arm]={n:rows.length,pairs:pairs.length,raw:counts('raw'),shown:counts('shown'),
   edited:rows.filter(r=>r.raw.text!==r.display).length,errors:rows.filter(r=>r.raw.status!=='ok').length};
}
json(to('scores.json'),{stats,study:digest(to('study.json')),results:digest(to('results.jsonl')),decoder:engine.stats});
console.log(stats);
