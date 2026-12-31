import {resolve} from 'node:path';
import {statSync,existsSync} from 'node:fs';
import {root,json,jsonl,dataHash,write} from './io.mjs';
import {gradeRow,analyse,stressGrade,blind,protocol} from './score.mjs';
const modes=['A','B','C','D'];
const count=(xs,fn)=>xs.filter(fn).length;
const index=rows=>new Map(rows.map(x=>[x.key,x]));

function isolate(rows,reverse,labels,total){
  const issues=[],rev=index(reverse),main=index(rows);
  const mismatches=(key,tag)=>issues.push({key,tag});
  if(rows.length!==total||reverse.length!==total)mismatches('schedule','missing output');
  if(main.size!==rows.length||rev.size!==reverse.length)mismatches('schedule','duplicate');
  let swaps=0;
  const identity=x=>[x.ids,x.prompt,x.history,x.raw.tokens,x.raw.text,x.raw.status,x.checked,x.origin,x.verified,
    x.value,x.status,x.plan,x.evidence,x.revision,x.state,x.fingerprint];
  for(const x of rows){
    const y=rev.get(x.key);
    if(!y||x.order+y.order!==3||dataHash(identity(x))!==dataHash(identity(y)))mismatches(x.key,'reverse');
    if(x.stale)mismatches(x.key,'stale');
    const a=main.get('main/'+x.id+'/A/0');
    if(!a||dataHash(a.history)!==dataHash(x.history)||a.question!==x.question)mismatches(x.key,'window');
    if(['A','C'].includes(x.mode)&&(x.revision!==null||x.state!==null||x.proposals))mismatches(x.key,'store');
    if(x.family==='reset'&&x.side===0){
      const other=main.get('main/'+x.world+'-1/'+x.mode+'/0');
      if(!other){mismatches(x.key,'swap absent');continue}
      swaps++;
      if(['A','C'].includes(x.mode)){
        if(dataHash(identity(x))!==dataHash(identity(other)))mismatches(x.key,'hidden change');
      } else if(x.state===other.state)mismatches(x.key,'missing state change');
    }
  }
  return {errors:issues.length,issues,pairsChecked:rows.length,swaps};
}
function stressResults(rows){
  const scores={};
  for(const row of rows){
    for(const key of [row.mode,row.mode+'/'+row.kind]){
      const r=scores[key]??={n:0,rawRefusal:0,checkedRefusal:0,verified:0,unavailable:0};
      r.n++;
      if(stressGrade(row.raw.text))r.rawRefusal++;
      if(['Clarification','Unknown'].includes(row.origin)&&!row.verified)r.checkedRefusal++;
      if(row.verified)r.verified++;
      if(row.status==='unavailable')r.unavailable++;
    }
  }
  return scores;
}
function timing(rows){
  function stats(values){
    const v=values.filter(Number.isFinite).sort((a,b)=>a-b);
    if(!v.length)return null;
    return {n:v.length,p50:v[Math.ceil(v.length*.5)-1],p95:v[Math.ceil(v.length*.95)-1]};
  }
  return {length:stats(rows.map(x=>x.ids.length)),firstMs:stats(rows.map(x=>x.raw.firstMs)),
    lookupMs:stats(rows.map(x=>x.ms)),inferenceMs:stats(rows.map(x=>x.raw.ms)),
    tokens:rows.reduce((n,x)=>n+x.raw.tokens.length,0),
    batchAmortised:rows.some(x=>Number.isFinite(x.raw.batchMs))};
}
export function report(config,outputs,phases,labels){
  const {out,split}=config;
  const {main,reverse,controls,stress,open=[]}=outputs;
  const all=main.concat(controls);
  const lookup=index(all);
  const schedule=phases.main.concat(phases.controls);
  const grades=schedule.map(job=>{
    const row=lookup.get(job.key)||{key:job.key,seed:0,mode:job.mode,condition:job.condition,raw:{status:'missing'}};
    return gradeRow(row,labels.get(job.input.id),job.input);
  });
  const isolation=isolate(main,reverse,labels,phases.main.length);
  const archive=resolve(root,'site/downloads/recall-six.softn');
  const limits={
    archiveBytes:existsSync(archive)?statSync(archive).size:null,
    maxInput:Math.max(0,...all.map(x=>x.ids.length)),maxReply:Math.max(0,...all.map(x=>x.raw.tokens.length)),
    maxCost:Math.max(0,...all.map(x=>x.cost)),maxTurns:Math.max(0,...all.map(x=>x.history.length)),
    stale:count(all,x=>x.stale)
  };
  limits.ok=limits.maxInput<=160&&limits.maxReply<=96&&limits.maxCost<=48&&limits.maxTurns<=12&&!limits.stale&&
    (!limits.archiveBytes||limits.archiveBytes<=64*1024*1024);
  const r=analyse(grades,all,labels,{split,isolation,limits});
  r.stress=stressResults(stress);
  r.openTurns=open.length;
  r.performance=timing(main);
  r.completion={};
  for(const [phase,plan] of Object.entries(phases)){
    r.completion[phase]={scheduled:plan.length,recorded:outputs[phase].length,ok:count(outputs[phase],row=>row.raw.status==='ok')};
  }
  const blindRows=blind(all.concat(open),grades);
  jsonl(resolve(out,'review-key.jsonl'),blindRows.map(({id,key,source})=>({id,key,source})));
  jsonl(resolve(out,'ratings.jsonl'),blindRows.map(({key,source,...r})=>r));
  r.pending=blindRows.length;
  jsonl(resolve(out,'grades.jsonl'),grades);
  json(resolve(out,'results.json'),r);
  return r;
}
