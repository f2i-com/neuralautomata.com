
// This is an explicitly post-study comparison. It never writes to the primary folder.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {existsSync,mkdirSync,copyFileSync} from 'node:fs';
import {json,jsonl,read,lines,digest,dataHash} from '../../eval/io.mjs';
import {lab,packed,route,trace} from '../../v64/eval/engine.mjs';
import {kind,dialogue,summarize,compare} from '../../v65/eval/score.mjs';
import {sessions} from '../../v63/eval/protocol.mjs';
import * as app from '../chat.mjs';
import {inference} from './inference.mjs';

const [study,out]=process.argv.slice(2);
const prior=(...f)=>resolve(study,...f),to=k=>resolve(out,k);
assert(!existsSync(out),'Choose a fresh app follow-up folder.');
const s=read(prior('study.json')),candidate=packed(resolve(lab,'v66'));
assert.equal(read(prior('complete.json')).split,'full');
assert.equal(candidate.sha256,s.models.candidate.sha256);
for(const [file,hash] of Object.entries(s.source))assert.equal(digest(resolve(lab,file)),hash);
const inputs=['study.json','greedy-candidate.jsonl','legacy/cases.jsonl','live/cases.json',
   ...['live','matched','reserved','held','routed','fresh'].map(f=>f+'/candidate.jsonl')];
const lock=()=>({
 model:candidate.sha256,device:s.device,batch:s.batch,app:digest(resolve(lab,'v66/chat.mjs')),audit:digest(resolve(lab,'v66/eval/app.mjs')),
 studyInputs:Object.fromEntries(inputs.map(k=>[k,digest(prior(k))]))
});
const signature=lock();
mkdirSync(out,{recursive:true});
json(to('study.json'),signature);
copyFileSync(prior('greedy-candidate.jsonl'),to('greedy-candidate.jsonl'));
const engine=await inference({device:s.device,batch:s.batch,models:{candidate},to});
const readArm=folder=>lines(prior(folder,'candidate.jsonl'));
const end=/\b(?:bye|goodbye|goodnight|see you|take care|talk soon|catch you later)\b|^thanks for chatting[.! ]*$/i;
function count(rows){
 const scores=summarize('live',rows);
 const farewell={};
 for(const family of ['context','social','novel','control','long']){
    const tests=rows.filter(r=>r.family===family);
    farewell[family]={n:tests.length,draft:tests.filter(r=>end.test(r.raw.text)).length,display:tests.filter(r=>end.test(r.display)).length,
      corrections:tests.filter(r=>r.origin==='Conversation repair').length};
 }
 return {scores,farewell};
}
const report={postStudy:true,app:signature.app,rollouts:{},replay:{}};
const chats=sessions();
assert.deepEqual(chats,read(prior('live/cases.json')));
async function rollout(folder){
 const base=readArm(folder),actual=[],index=new Map(base.map(r=>[r.key,r]));
 const histories=chats.map(c=>structuredClone(c.history));
 for(let j=0;j<Math.max(...chats.map(c=>c.turns.length));j++){
   const tasks=[];
   for(const [i,c] of chats.entries()){
     const q=c.turns[j];if(!q)continue;
     const priorRow=index.get(c.group+'-'+j);
     const h=folder==='matched'?priorRow.supplied:structuredClone(histories[i]);
     const turn=await route(app,q.question,h);
     if(folder==='matched')assert.deepEqual(turn.turn.ids,priorRow.ids);
     tasks.push({i,q,turn,priorRow});
   }
   const raw=await engine.decode('candidate',tasks.map(t=>t.turn.turn));
   for(const [k,{i,q,turn,priorRow}] of tasks.entries()){
     const r=await turn.finish(raw[k]);
     assert(!r.stale&&r.raw.status==='ok');
     if(folder==='matched')assert.deepEqual(raw[k],priorRow.raw);
     else assert.deepEqual(r.supplied,histories[i]);
     const {key,group,side}=priorRow;
     actual.push({tag:'app',key,group,side,kind:q.kind,family:kind(q),...trace(r),repaired:['Instruction repair','Conversation repair'].includes(r.origin),
       error:false,grade:dialogue(q,r)});
     histories[i].push([q.question,r.display]);
   }
 }
 assert.equal(actual.length,220);
 const comparison=compare('live',base,actual);
 const changed=actual.filter(r=>r.display!==index.get(r.key).display);
 jsonl(to(folder+'.jsonl'),actual);
 const diff=report.rollouts[folder]={original:count(base),app:count(actual),comparison,
   changed:changed.map(r=>r.key),draftChanges:actual.filter(r=>r.raw.text!==index.get(r.key).raw.text).map(r=>r.key)};
 console.log(folder,'changed',diff.changed.length,'drafts',diff.draftChanges.length,'farewells',JSON.stringify(diff.app.farewell));
}
async function fixed(){
 const approvals=new Map(lines(prior('legacy/cases.jsonl')).map(t=>[t.id,t.approvals]));
 for(const folder of ['routed','fresh','reserved','held']){
   const baseline=readArm(folder);
   for(const old of baseline){
     const commits=folder==='routed'?approvals.get(old.key.split('/')[1]):[];
     assert(commits);
     const prepared=await route(app,old.question,old.supplied,old.mode,commits);
     assert.deepEqual(prepared.turn.ids,old.ids);
     const now=await prepared.finish(old.raw);
     for(const key of ['raw','display','checked','verified','evidence','origin','status','action','stale']){
       assert.deepEqual(now[key],old[key],old.key+' '+key);
     }
   }
   report.replay[folder]={identical:baseline.length};
   console.log(folder,baseline.length,'identical');
 }
}
try{
 assert.deepEqual(read(to('hardware.json')),read(prior('hardware.json')));
 await rollout('matched');
 await rollout('live');
 json(to('rollouts.json'),report.rollouts);
 await fixed();
 assert.deepEqual(signature,lock());
 report.cache=engine.stats;
 json(to('complete.json'),report);
}finally{engine.close()}
