// Post-study only. Replay both long suites with the final app and the
// original exported writer. Rebuild every rolling history from the actual
// displayed replies and re-decode every previously unseen token sequence.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {existsSync,mkdirSync,copyFileSync} from 'node:fs';
import {lines,read,json,jsonl,digest,dataHash,norm} from '../../eval/io.mjs';
import {lab,route,trace,packed} from '../../v64/eval/engine.mjs';
import {summarize,compare} from '../../v65/eval/score.mjs';
import {inference} from '../../v66/eval/inference.mjs';
import {gradeThread,threads} from '../../v70/eval/score.mjs';
import {prompt} from '../../released.mjs';
import {declines} from '../../eval/score.mjs';
import {score,summarize71} from './score.mjs';
import * as app from '../privacy.mjs';

const [root,out,aux]=process.argv.slice(2);
if(!root||!out||existsSync(out))throw Error('Supply the full release and a fresh replay directory.');
const at=(...args)=>resolve(root,...args),to=(...args)=>resolve(out,...args);
const study=read(at('study.json')),complete=read(at('complete.json')),candidate=packed(resolve(lab,'v71'));
assert.equal(complete.split,'full');
assert.equal(complete.totals.records,36648);
assert.equal(candidate.sha256,study.models.candidate.sha256);
const sets=['fixed71','live71','sustained','thread'];
const files=['study.json','complete.json','hardware.json','greedy-candidate.jsonl','reserved.jsonl','grading.jsonl',
  'v70/reserved.jsonl',...sets.flatMap(f=>[f+'/app.jsonl',f+'/summary.json'])];
const remaining=['routed','fresh','reserved','held','contrast','diversity','social69','matched','live'];
files.push(...remaining.map(f=>f+'/app.jsonl'));
if(aux)files.push(...['topics/challenge.jsonl','topics/v71-on.jsonl','copy/challenge.jsonl','spans/challenge.jsonl',
  'tips/cases.jsonl'].map(p=>resolve(aux,p)));
const signatures=()=>Object.fromEntries([...Object.keys(study.source),'v71/privacy.mjs','v71/review.mjs','v71/eval/privacy.mjs']
 .map(f=>[f,digest(resolve(lab,f))]).concat(files.map(f=>[f,digest(at(f))])));
const before=signatures();
for(const [file,h] of Object.entries(study.source))assert.equal(before[file],h,file);
const key=t=>t.group+'-'+t.side,session=r=>r.world+'-'+r.side;
const labels=new Map(lines(at('grading.jsonl')).map(t=>[key(t),t]));
const report={postStudy:true,rows:0,changed:0,display:0,inputs:0,diverged:0,wrongBefore:0,wrongAfter:0,exposure:{},sets:{}};
const changed=[],same=(a,b)=>dataHash(a??null)===dataHash(b??null);
mkdirSync(out,{recursive:true});
json(to('study.json'),{postStudy:true,before,candidate,device:study.device,batch:study.batch});
copyFileSync(at('greedy-candidate.jsonl'),to('greedy-candidate.jsonl'));
const engine=await inference({to,device:study.device,batch:study.batch,models:{candidate}});
try{
  assert.deepEqual(read(to('hardware.json')),read(at('hardware.json')));
  for(const folder of sets){
    const long=folder.endsWith('71'),rolling=['live71','thread'].includes(folder);
    const rows=lines(at(folder,'app.jsonl')),records=[];
    const cases=new Map(lines(at(long?'reserved.jsonl':'v70/reserved.jsonl')).map(t=>[key(t),t]));
    assert.equal(rows.length,long?696:448);
    assert.equal(cases.size,rows.length);
    const oldHistory=new Map(),history=new Map(),exposure=report.exposure[folder]={};
    const counts=report.sets[folder]={rows:rows.length,changed:0,inputs:0,display:0,diverged:0,wrongBefore:0,wrongAfter:0,byFamily:{}};
    const levels=rolling?Object.values(Object.groupBy(rows,r=>r.turn)):[rows];
    for(const batch of levels){
      const prepared=[];
      for(const r of batch){
        const t=cases.get(r.key),id=session(r);
        assert.equal(t.question,r.question);
        assert.equal(t.turn,r.turn);
        if(!history.has(id)){history.set(id,[]);oldHistory.set(id,[])}
        const supplied=rolling?history.get(id):t.history;
        assert.deepEqual(r.supplied,rolling?oldHistory.get(id):t.history);
        assert.deepEqual(supplied.map(h=>h[0]),t.history.map(h=>h[0]));
        prepared.push(await route(app,t.question,structuredClone(supplied),r.mode));
      }
      const drafts=await engine.decode('candidate',prepared.map(p=>p.turn));
      for(const [i,prev] of batch.entries()){
        const t=cases.get(prev.key),id=session(prev);
        const result=await prepared[i].finish(drafts[i]);
        assert(!result.stale&&result.raw.status==='ok');
        const rebuilt=prompt(result.formatted,result.history);
        assert.equal(rebuilt.omitted,0);
        assert.deepEqual(rebuilt.tokens,result.ids);
        if(rolling){
          assert.deepEqual(result.supplied,history.get(id));
          history.get(id).push([prev.question,result.display]);
          oldHistory.get(id).push([prev.question,prev.display]);
        }
        // Use the same fixed labels only after generation and display.
        const gold=labels.get(prev.key);
        const grade=long?score({...t,gold},result):gradeThread(t,result);
        const {key,group,world,turn,side,family,kind}=prev;
        const row={key,group,world,turn,side,family,kind,tag:'app',...trace(result),grade,
          context:result.context,thread:result.thread,focus:result.focus,privacy:result.privacy,withdrawal:result.withdrawal,
          revisionWarning:result.revisionWarning,choice:result.choice,topic:result.topic,
          copyPlan:result.copyPlan,bound:result.bound,reviewed:result.reviewed,error:false};
        records.push(row);
        if(long&&['forget','withhold','bye'].includes(family)){
          const detected=text=>[gold.obsolete,gold.name].some(v=>(' '+norm(text)+' ').includes(' '+norm(v)+' '));
          const count=exposure[family]??={n:0,inputBefore:0,input:0,draftBefore:0,draft:0,shownBefore:0,shown:0};
          const input=r=>[r.formatted,...r.history.flat()].some(detected);
          count.n++;
          for(const [a,b] of [['input',input],['draft',r=>detected(r.raw.text)],['shown',r=>detected(r.display)]]){
            count[a+'Before']+=Number(b(prev));count[a]+=Number(b(row));
          }
        }
        const changes=['supplied','history','ids','status','verified','evidence','raw','origin','checked','display',
          'formatted','context','thread','focus','action','value'].filter(k=>!same(row[k],prev[k]));
        if(same(row.ids,prev.ids))assert.deepEqual(row.raw,prev.raw);
        if(prev.grade.raw!==grade.raw||prev.grade.shown!==grade.shown||prev.grade.wrong!==grade.wrong)changes.push('grade');
        counts.diverged+=Number(changes.includes('supplied'));
        counts.inputs+=Number(changes.includes('ids'));
        counts.display+=Number(changes.includes('display'));
        counts.wrongBefore+=Number(!!prev.grade.wrong);
        counts.wrongAfter+=Number(!!grade.wrong);
        if(changes.length){
          counts.changed++;
          counts.byFamily[family]=(counts.byFamily[family]||0)+1;
          changed.push({folder,key,question:prev.question,turn,changes,
            before:{text:prev.display,verified:prev.verified,grade:prev.grade.shown},
            after:{text:row.display,verified:row.verified,grade:grade.shown}});
        }
      }
    }
    assert.equal(history.size,32);
    assert.deepEqual(rows.map(r=>r.key),records.map(r=>r.key));
    if(!rolling)assert.equal(counts.diverged,0);
    const summary=summarize(folder,records);
    summary.vsFrozen=compare(folder,rows,records);
    if(long)summary.long=summarize71(records,rows);
    else summary.threads=threads(records,rows);
    jsonl(to(folder,'app.jsonl'),records);
    json(to(folder,'summary.json'),{scope:folder,postStudy:true,arms:{app:summary}});
    for(const [k,v] of Object.entries(counts))if(typeof v==='number')report[k]+=v;
    console.log(folder,JSON.stringify(counts));
  }
  assert.equal(report.rows,2288);
  // The privacy layer delegates without changes if neither the request
  // nor an earlier user message asks for the conversation to be cleared.
  const hit=t=>[t.question,...(t.supplied||t.history).map(([q])=>q)].some(app.privateBoundary);
  const screen=report.screen={};
  for(const f of remaining){
    const cases=lines(at(f,'app.jsonl'));
    screen[f]={rows:cases.length,affected:cases.filter(hit).length};
    assert.equal(screen[f].affected,0,f);
  }
  if(aux){
    for(const f of ['copy','spans','tips']){
      const cases=lines(resolve(aux,f,f==='tips'?'cases.jsonl':'challenge.jsonl'));
      screen[f]={rows:cases.length,affected:cases.filter(hit).length};
      assert.equal(screen[f].affected,0,f);
    }
    const topicCases=[...lines(at('v67/reserved.jsonl')).filter(t=>t.family==='callback'),
      ...lines(resolve(aux,'topics/challenge.jsonl'))];
    const current=topicCases.filter(hit);
    const old=new Map(lines(resolve(aux,'topics/v71-on.jsonl')).map(t=>[key(t),t]));
    assert.equal(topicCases.length,384);
    assert.equal(old.size,384);
    const jobs=[];
    for(const t of current)jobs.push(await route(app,t.question,t.history));
    const drafts=await engine.decode('candidate',jobs.map(j=>j.turn));
    const traces=[];
    for(const [i,t] of current.entries()){
      const r=await jobs[i].finish(drafts[i]),a=old.get(key(t));
      assert(!r.stale&&r.raw.status==='ok');
      assert(t.family==='refusal'&&t.gold.value===null);
      const pass=s=>!t.gold.avoid.some(x=>(' '+norm(s)+' ').includes(' '+norm(x)+' '))&&
        (declines(s)||/^(?:I won.t use details|Which activity did you mean|I don.t have a clear earlier message)/i.test(s));
      traces.push({key:key(t),question:t.question,...trace(r),previous:a.display,priorShown:a.shown,
        rawPass:pass(r.raw.text),shown:pass(r.display)&&!r.verified,inputChanged:!same(a.ids,r.ids),
        displayChanged:a.display!==r.display,verificationChanged:!!a.verified!==!!r.verified});
    }
    screen.topics={rows:topicCases.length,affected:current.length};
    for(const f of ['inputChanged','displayChanged','verificationChanged','priorShown','shown','verified'])
      screen.topics[f]=traces.filter(t=>t[f]).length;
    jsonl(to('topics.jsonl'),traces);
  }
  assert.deepEqual(before,signatures());
  report.decoder=engine.stats;
  jsonl(to('changes.jsonl'),changed);
  json(to('complete.json'),report);
  console.log('Changes',report.changed,'draft inputs',report.inputs,'displays',report.display,'flagged',report.wrongBefore,'→',report.wrongAfter);
}finally{engine.close()}
