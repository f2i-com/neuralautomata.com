// Post-study only. Rerun the installed presentation layer on frozen drafts.
import {resolve} from 'node:path';
import {mkdirSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {lines,json,jsonl,digest,read,dataHash} from '../../eval/io.mjs';
import {lab,route,trace,packed} from '../../v64/eval/engine.mjs';
import {factual,grade,dialogue,summarize,compare} from '../../v65/eval/score.mjs';
import {inference} from '../../v66/eval/inference.mjs';
import {contrast} from '../../v67/eval/score.mjs';
import {diversity,metrics} from '../../v68/eval/score.mjs';
import {social} from '../../v69/eval/score.mjs';
import {gradeThread,threads} from './score.mjs';
import {measure} from '../../v69/eval/measures.mjs';
import * as app from '../review.mjs';

const [root,out,option]=process.argv.slice(2),rollout=option==='--rollout';
assert(rollout||!option);
const at=(...p)=>resolve(root,...p),to=k=>resolve(out,k);
assert(!existsSync(out),'Use a fresh follow-up folder');
const study=read(at('study.json'));
const candidate=packed(resolve(lab,'v70'));
assert.equal(candidate.sha256,study.models.candidate.sha256);
assert.equal(read(at('complete.json')).split,'full');
for(const [file,hash] of Object.entries(study.source))assert.equal(digest(resolve(lab,file)),hash);
const folders=['live','thread','held','diversity','social69','contrast','matched','sustained','reserved','fresh','routed'];
const lock=()=>Object.fromEntries(['v70/review.mjs','v70/eval/review.mjs'].map(f=>[f,digest(resolve(lab,f))])
  .concat(['study.json','complete.json','greedy-candidate.jsonl',...folders.map(f=>f+'/app.jsonl')].map(f=>[f,digest(at(f))])));
const signatures=lock();
const cached=new Map(lines(at('greedy-candidate.jsonl')).map(({key,...v})=>[key,v]));
mkdirSync(out);
json(to('study.json'),{signatures,candidate});
const fixes=[],summary={postStudy:true,rollout,affectsLater:[],displays:0,rows:0,changed:0,diverged:0,bySuite:{}};
const cases=new Map(lines(at('legacy/cases.jsonl')).map(r=>[r.id,r]));
const labels=new Map(lines(at('legacy/labels.jsonl')).map(r=>[r.id,r]));
const approvals=new Map(lines(at('legacy/cases.jsonl')).map(r=>[r.id,r.approvals]));
const sessions=read(at('live/cases.json'));
const chats=new Map(sessions.flatMap(c=>c.turns.map((test,j)=>[c.group+'-'+j,{test,group:c.group,more:j+1<c.turns.length}])));
const histories=new Map(sessions.map(c=>[c.group,structuredClone(c.history)]));
const suites={fresh:'challenge.jsonl',reserved:'v65/reserved.jsonl',held:'v66/reserved.jsonl',contrast:'v67/reserved.jsonl',diversity:'v68/reserved.jsonl',social69:'v69/reserved.jsonl',thread:'reserved.jsonl',sustained:'reserved.jsonl'};
const family={request:'social',farewell:'social',rephrase:'binding',path:'retention'};
let engine;
try{
 for(const folder of folders){
   const input=lines(at(folder,'app.jsonl')),records=[];
   const tests=suites[folder]?new Map(lines(at(suites[folder])).map(t=>[t.group+'-'+t.side,t])):null;
   const chat=['live','matched'].includes(folder);
   for(const r of input){
     const session=chat?chats.get(r.key):null;
     const own=folder==='live'||folder==='thread';
     const idThread=folder==='thread'?r.world+'-'+r.side:session?.group;
     if(own&&!histories.has(idThread))histories.set(idThread,[]);
     const history=own?histories.get(idThread):null;
     const h=rollout&&own?structuredClone(history):r.supplied;
     const auth=folder==='routed'?approvals.get(r.key.split('/')[1]):[];
     const turn=await route(app,r.question,h,r.mode,auth);
     let raw=r.raw;
     if(dataHash(turn.turn.ids)!==dataHash(r.ids)){
       assert(rollout&&own,'A display correction changed a fixed prompt');
       assert.notDeepEqual(h,r.supplied);
       raw=cached.get(dataHash(turn.turn.ids));
       if(!raw){
         engine??=await inference({device:'cpu',batch:8,models:{candidate},to});
         [raw]=await engine.decode('candidate',[turn.turn]);
       }
       summary.diverged++;
     }
     const result=await turn.finish(raw);
     assert(!result.stale&&result.raw.status==='ok');
     if(own){
       if(result.display!==r.display&&(folder==='live'?session.more:r.turn<13))summary.affectsLater.push(r.key);
       history.push([r.question,result.display]);
     }
     summary.displays+=Number(result.display!==r.display);
     const t=tests?.get(r.key),id=r.key.split('/')[1];
     const g=chat?dialogue(session.test,result):folder==='routed'?factual(cases.get(id),labels.get(id),result,r.key):
       ['thread','sustained'].includes(folder)?gradeThread(t,result):
       folder==='social69'?social(t,result):folder==='diversity'?diversity(t,result):folder==='contrast'?contrast(t,result):
       grade(folder==='held'?{...t,family:family[t.family]}:t,result);
     if(dataHash(h)===dataHash(r.supplied)){
       for(const k of ['evidence','status','action','verified','value','bound','choice','copyPlan','context'])assert.equal(dataHash(result[k]??null),dataHash(r[k]??null),r.key+' '+k);
     }
     const changes=['ids','raw','display','checked','origin','evidence','value','status','action','verified','supplied'].filter(k=>dataHash(result[k]??null)!==dataHash(r[k]??null));
     if(g.raw!==r.grade.raw||g.shown!==r.grade.shown)changes.push('grade');
     if(changes.length)fixes.push({folder,family:r.family,key:r.key,rawBefore:r.grade.raw,rawAfter:g.raw,changes,previous:r.display,shown:result.display,before:r.grade.shown,after:g.shown});
     const {key,group,side,kind,family:label,world,turn:index}=r;
     records.push({key,group,side,kind,family:label,world,turn:index,context:result.context,...trace(result),tag:'review',grade:g,
       topic:result.topic,missingHint:result.missingHint,greeting:result.greeting,reviewed:result.reviewed,
       compression:result.compression,choice:result.choice,copyPlan:result.copyPlan,bound:result.bound,
       repaired:r.repaired||r.origin!==result.origin,error:false});
   }
   const which=chat?'live':folder;
   const report=summarize(which,records);
   report.vsOriginal=compare(which,input,records);
   if(chat||folder==='diversity')report.diversity=metrics(records);
   if(folder==='social69')report.natural=measure(records,true);
   if(folder==='thread'||folder==='sustained')report.threads=threads(records,input);
   report.changed=fixes.filter(r=>r.folder===folder).length;
   jsonl(to(folder+'.jsonl'),records);
   json(to(folder+'.json'),report);
   summary.rows+=records.length;
   summary.changed+=report.changed;
   summary.bySuite[folder]={changed:report.changed,scores:Object.fromEntries(Object.entries(report.scores).map(([k,v])=>
     [k,[v.rawAll??v.raw,v.shownAll??v.shown,v.pairs??v.n]]))};
   if(folder==='thread')console.log('Revised replies shown before later turns',summary.affectsLater);
   console.log(folder,JSON.stringify(summary.bySuite[folder]));
 }
 assert.equal(summary.rows,4616);
 if(!rollout)assert.equal(summary.diverged,0);
 assert.deepEqual(signatures,lock());
 jsonl(to('changes.jsonl'),fixes);
 json(to('complete.json'),summary);
}finally{engine?.close()}
