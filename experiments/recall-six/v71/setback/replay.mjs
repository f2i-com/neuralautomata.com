// Post-study diagnostic. The only intervention is a writer prefix. No new rollouts.
import {resolve} from 'node:path';
import {existsSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {digest,read,lines,json,jsonl,norm} from '../../eval/io.mjs';
import {lab,route,packed} from '../../v64/eval/engine.mjs';
import {inference} from '../../v66/eval/inference.mjs';
import {prompt} from '../../released.mjs';
import * as frozen from '../chat.mjs';

const [root,device='cuda:0']=process.argv.slice(2);
assert(root,'Pass directory containing eval/release');
const source=f=>resolve(root,'eval/release',f),to=f=>resolve(root,'setback',f);
assert(!existsSync(to('')),'Choose a new output directory');
const study=read(source('study.json')),model=packed(resolve(lab,'v71'));
assert.equal(study.models.candidate.sha256,model.sha256);
for(const f of ['v71/chat.mjs','v71/context.mjs','v70/eval/score.mjs','v68/eval/score.mjs','v67/eval/score.mjs']){
  assert.equal(digest(resolve(lab,f)),study.source[f]);
}

const groups=['thread','sustained'],arms=['absent','sad'],inputs=[],jobs=[];
const original={};
for(const group of groups){
  const file=source(group+'/app.jsonl'),all=lines(file);
  original[group]=digest(file);
  const rows=all.filter(r=>r.family==='setback');
  assert.equal(rows.length,32);
  for(const row of rows){
    const {key,side,world,turn,question,supplied,history,action}=row;
    assert.equal(action,'acknowledge');
    assert.equal(turn,9);assert.equal(supplied.length,turn);
    assert.deepEqual(history,supplied.slice(-history.length));
    if(group==='thread'){
      const previous=all.filter(r=>r.world===world&&r.side===side&&r.turn<turn);
      assert.deepEqual(supplied,previous.map(r=>[r.question,r.display]));
    }
    const job=await route(frozen,question,supplied);
    assert.deepEqual(job.turn.ids,row.ids);
    assert.deepEqual(job.turn.history,history);
    assert.equal(job.turn.action,action);
    assert.equal(job.turn.formatted,row.formatted);
    assert(['','[sad]'].includes(row.cue));
    const actual=row.cue?'sad':'absent';
    for(const arm of arms){
      const formatted=(arm==='sad'?'[sad]\n':'')+question;
      const {tokens:ids,omitted}=prompt(formatted,history);
      assert(!omitted&&ids.length<=160);
      if(arm===actual){
        assert.equal(row.formatted,formatted);
        assert.deepEqual(ids,row.ids);
      }else assert.notDeepEqual(ids,row.ids);
      inputs.push({group,key,side,world,turn,arm,actual,action,question,supplied,history,formatted,ids});
      jobs.push({job,row});
    }
  }
}
assert.equal(inputs.length,128);
const batch=16;
mkdirSync(to(''),{recursive:true});
jsonl(to('inputs.jsonl'),inputs);
const meta={exploratory:true,writer:model.sha256,batch,device,original,study:digest(source('study.json')),
  inputs:digest(to('inputs.jsonl')),script:digest(new URL(import.meta.url)),
  scorer:study.source['v70/eval/score.mjs'],targets:study.manifests.v70.sha256,
  design:'Two fixed user messages across 16 paired worlds, turn 10 only. Fixed anchors and own histories. Hold reader, action, exact retained history and checker constant. Toggle only the [sad] line sent to the writer. No future turns simulated.'};
json(to('study.json'),meta);
const engine=await inference({device,batch,to,models:{v71:model}});
let drafts;
try{drafts=await engine.decode('v71',inputs.map(({ids})=>({ids})))}
finally{engine.close()}
assert.equal(drafts.length,128);

const file=source('v70/reserved.jsonl');
assert.equal(digest(file),meta.targets);
const targets=lines(file);
const {gradeThread}=await import('../../v70/eval/score.mjs');
const records=[];
for(const [i,input] of inputs.entries()){
  const {job,row}=jobs[i],raw=drafts[i];
  const target=targets.find(t=>t.group===row.group&&t.side===row.side);
  assert.equal(target.question,input.question);
  if(input.group==='sustained')assert.deepEqual(target.history,input.supplied);
  const response=await job.finish(raw);
  const {display,origin}=response;
  assert.equal(response.action,row.action);
  assert(!response.stale&&!response.verified);
  assert.deepEqual(response.raw,raw);
  const grade=gradeThread(target,response);
  if(input.arm===input.actual){
    assert.deepEqual(raw,row.raw);
    assert.equal(display,row.display);
    assert.equal(origin,row.origin);
    assert.deepEqual(grade,row.grade);
  }
  const matches=text=>({
    literal:input.supplied.some(([,a])=>a===text),
    retained:input.history.some(([,a])=>norm(a)===norm(text)),
    earlier:input.supplied.flatMap(([,a],j)=>norm(a)===norm(text)?[j]:[])
  });
  const {key,side,world,arm,actual,group,question}=input;
  const rawRepeat=matches(raw.text),shownRepeat=matches(display);
  assert.equal(grade.rawSocial.repeat,rawRepeat.earlier.length>0);
  assert.equal(grade.shownSocial.repeat,shownRepeat.earlier.length>0);
  records.push({group,key,side,world,question,arm,actual,raw,display,origin,grade,rawRepeat,shownRepeat});
}
jsonl(to('results.jsonl'),records);
function summarize(rows){
  function part(stage){
    const text=r=>stage==='raw'?r.raw.text:r.display;
    const count=pred=>rows.filter(r=>pred(r.grade[stage+'Social'],r[stage+'Repeat'],r.grade[stage])).length;
    return {
      passes:count((s,h,pass)=>pass),
      noQuestionAck:count((s,h,pass)=>pass&&!s.questions),
      questions:count(s=>s.questions>0),
      repeats:count(s=>s.repeat),
      literal:count((s,h)=>h.literal),
      retainedRepeat:count((s,h)=>h.retained),
      distinct:new Set(rows.map(r=>norm(text(r)))).size,
      frequencies:Object.entries(Object.groupBy(rows,text)).map(([line,x])=>[line,x.length]).sort((a,b)=>b[1]-a[1])
    };
  }
  return {n:rows.length,raw:part('raw'),shown:part('shown'),edits:rows.filter(r=>r.raw.text!==r.display).length,
    errors:rows.filter(r=>r.raw.status!=='ok').length};
}
const stats={};
for(const group of groups){
  const runs=records.filter(r=>r.group===group);
  const table=stats[group]={};
  for(const arm of ['actual',...arms]){
    const rows=runs.filter(r=>r.arm===(arm==='actual'?r.actual:arm));
    assert.equal(rows.length,32);
    const totals=summarize(rows);
    const byOriginal=Object.fromEntries(arms.map(a=>[a,summarize(rows.filter(t=>t.actual===a))]));
    table[arm]={...totals,byOriginal};
    const {frequencies,...counts}=totals.raw;
    console.log(group,arm,counts,'edits',totals.edits);
  }
  const pairs=Object.values(Object.groupBy(runs,r=>r.key));
  assert.equal(pairs.length,32);
  for(const [a,b] of pairs)assert(a.arm==='absent'&&b.arm==='sad');
  table.change={
    draft:pairs.filter(([a,b])=>a.raw.text!==b.raw.text).length,
    display:pairs.filter(([a,b])=>a.display!==b.display).length,
    gains:pairs.filter(([a,b])=>!a.grade.shown&&b.grade.shown).length,
    losses:pairs.filter(([a,b])=>a.grade.shown&&!b.grade.shown).length
  };
}
json(to('scores.json'),stats);
