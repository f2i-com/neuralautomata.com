// Post-study only. Rerun the installed presentation layer on frozen drafts.
import {resolve} from 'node:path';
import {mkdirSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {lines,json,jsonl,digest,read,dataHash} from '../../eval/io.mjs';
import {lab,route,trace,packed} from '../../v64/eval/engine.mjs';
import {grade,dialogue,summarize,compare} from '../../v65/eval/score.mjs';
import {inference} from '../../v66/eval/inference.mjs';
import {contrast} from './score.mjs';
import * as original from '../chat.mjs';
import {display,finish} from '../display.mjs';

const [root,out]=process.argv.slice(2);
const at=(...p)=>resolve(root,...p),to=k=>resolve(out,k);
assert(!existsSync(out),'Use a fresh follow-up folder');
const study=read(at('study.json'));
const candidate=packed(resolve(lab,'v67'));
assert.equal(candidate.sha256,study.models.candidate.sha256);
assert.equal(read(at('complete.json')).split,'full');
for(const [file,hash] of Object.entries(study.source))assert.equal(digest(resolve(lab,file)),hash);
const folders=['contrast','matched','live','held','reserved','fresh','routed'];
const lock=()=>Object.fromEntries(['v67/display.mjs','v67/eval/display.mjs'].map(f=>[f,digest(resolve(lab,f))])
  .concat(['study.json','complete.json',...folders.map(f=>f+'/app.jsonl')].map(f=>[f,digest(at(f))])));
const signatures=lock();
mkdirSync(out);
json(to('study.json'),{signatures,candidate});
const fixes=[],summary={postStudy:true,rows:0,changed:0,diverged:0,bySuite:{}};
const app={...original,async finish(t,raw,snapshot){
 const base=await original.finish(t,raw,snapshot);
 const expected=display(structuredClone(t),structuredClone(raw),structuredClone(base));
 const actual=await finish(t,raw,snapshot);
 for(const key of ['raw','checked','origin','evidence','status','verified','failure','stale']){
   assert.deepEqual(expected[key],actual[key]);
   if(!['checked','origin','failure'].includes(key))assert.deepEqual(base[key],actual[key]);
 }
 return actual;
}};
const approvals=new Map(lines(at('legacy/cases.jsonl')).map(r=>[r.id,r.approvals]));
const sessions=read(at('live/cases.json'));
const chats=new Map(sessions.flatMap(c=>c.turns.map((test,j)=>[c.group+'-'+j,{test,group:c.group}])));
const histories=new Map(sessions.map(c=>[c.group,structuredClone(c.history)]));
const suites={fresh:'challenge.jsonl',reserved:'v65/reserved.jsonl',held:'v66/reserved.jsonl',contrast:'reserved.jsonl'};
const family={request:'social',farewell:'social',rephrase:'binding',path:'retention'};
let engine;
try{
 for(const folder of folders){
   const input=lines(at(folder,'app.jsonl')),records=[];
   const tests=suites[folder]?new Map(lines(at(suites[folder])).map(t=>[t.group+'-'+t.side,t])):null;
   const chat=['live','matched'].includes(folder);
   for(const r of input){
     const session=chat?chats.get(r.key):null;
     const h=folder==='live'?structuredClone(histories.get(session.group)):r.supplied;
     const auth=folder==='routed'?approvals.get(r.key.split('/')[1]):[];
     const turn=await route(app,r.question,h,r.mode,auth);
     let raw=r.raw;
     if(dataHash(turn.turn.ids)!==dataHash(r.ids)){
       assert(folder==='live'&&dataHash(h)!==dataHash(r.supplied));
       engine??=await inference({device:'cpu',batch:8,models:{candidate},to});
       [raw]=await engine.decode('candidate',[turn.turn]);
       summary.diverged++;
     }
     const result=await turn.finish(raw);
     assert(!result.stale&&result.raw.status==='ok');
     if(folder==='live')histories.get(session.group).push([r.question,result.display]);
     if(folder==='routed')assert.equal(result.display,r.display,'Factual display changed');
     if(dataHash(h)===dataHash(r.supplied)){
       for(const key of ['ids','evidence','value','verified','raw','status','action'])assert.deepEqual(result[key],r[key],r.key);
     }
     const t=tests?.get(r.key);
     const g=chat?dialogue(session.test,result):folder==='routed'?r.grade:folder==='contrast'?contrast(t,result):
       grade(folder==='held'?{...t,family:family[t.family]}:t,result);
     if(result.display!==r.display)fixes.push({folder,key:r.key,previous:r.display,shown:result.display,before:r.grade.shown,after:g.shown});
     records.push({...r,...trace(result),tag:'display',repaired:r.repaired||r.origin!==result.origin,grade:g});
   }
   const which=chat?'live':folder;
   const report=summarize(which,records);
   report.vsOriginal=compare(which,input,records);
   report.changed=fixes.filter(r=>r.folder===folder).length;
   jsonl(to(folder+'.jsonl'),records);
   json(to(folder+'.json'),report);
   summary.rows+=records.length;
   summary.changed+=report.changed;
   summary.bySuite[folder]={changed:report.changed,scores:Object.fromEntries(Object.entries(report.scores).map(([k,v])=>
     [k,[v.rawAll??v.raw,v.shownAll??v.shown,v.pairs??v.n]]))};
   console.log(folder,JSON.stringify(summary.bySuite[folder]));
 }
 assert.equal(summary.rows,3208);
 assert.deepEqual(signatures,lock());
 jsonl(to('changes.jsonl'),fixes);
 json(to('complete.json'),summary);
}finally{engine?.close()}
