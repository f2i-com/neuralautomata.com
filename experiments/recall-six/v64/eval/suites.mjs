import assert from 'node:assert/strict';
import {read,lines,json,jsonl,dataHash,norm} from '../../eval/io.mjs';
import {fixtures} from '../../eval/fixtures.mjs';
import {gradeRow,interval} from '../../eval/score.mjs';
import * as frozenReader from '../../core.mjs';
import {sessions,score} from '../../v63/eval/protocol.mjs';
import {route,trace} from './engine.mjs';
import {freshGrade,metrics,paired,blind} from './score.mjs';

function row(tag,key,g,r){
  return {tag,key,group:g.group,side:g.side,family:g.family,kind:g.gold?.item,...trace(r),
          repaired:r.origin==='Instruction repair',error:r.raw.status!=='ok'};
}
function guards(rows){
  const groups=field=>Object.fromEntries(Object.entries(Object.groupBy(rows,field)).map(([k,v])=>[k,v.length]));
  return {outputs:rows.length,origins:groups(r=>r.origin),reasons:groups(r=>r.failure||'none'),
    errors:groups(r=>r.raw.status),stale:rows.filter(r=>r.stale).length,
    parser:groups(r=>r.parser?.mode||'none'),actions:groups(r=>r.action||'none'),overflow:rows.filter(r=>r.overflow).length};
}
function changes(before,after){
  assert.equal(before.length,after.length);
  const fields=['ids','supplied','status','history','evidence','value','verified','checked','origin','action'];
  const counts=Object.fromEntries(fields.map(k=>[k,0]));
  const differences=[];
  for(const [i,b] of before.entries()){
    const a=after[i];
    assert.equal(b.key,a.key);
    const diff=fields.filter(k=>JSON.stringify(b[k])!==JSON.stringify(a[k]));
    for(const k of diff)counts[k]++;
    if(diff.length)differences.push({key:a.key,diff});
  }
  return {counts,differences};
}
function append(store,tag,record,grade){
  (store[tag]??=[]).push({...record,grade});
}
const asGrade=rows=>rows.map(r=>({group:r.group,side:r.side,family:r.family,kind:r.kind,verified:r.verified,stale:r.stale,
  repaired:r.repaired,error:r.error,...r.grade}));
const ids=(r)=>({key:r.key,ids:r.ids});
function save(cfg,folder,store,base,current){
  const report={arms:{}};
  for(const [tag,rows] of Object.entries(store)){
    const grades=asGrade(rows);
    report.arms[tag]={...guards(rows),scores:metrics(grades)};
    jsonl(cfg.to(folder+'/'+tag+'.jsonl'),rows);
    const sameBase=store[base].filter(r=>rows.some(x=>x.key===r.key));
    report.arms[tag].vsControl=paired(asGrade(sameBase),grades);
    if(tag.endsWith('Off')){
      const ref=store[current].filter(r=>rows.some(x=>x.key===r.key));
      report.arms[tag].vsCombined=paired(asGrade(ref),grades);
    }
  }
  const diff=changes(store[base],store[current]);
  jsonl(cfg.to(folder+'/changes.jsonl'),diff.differences);
  report.changed=diff.counts;
  json(cfg.to(folder+'/summary.json'),report);
  return report;
}

export async function legacy(cfg){
  const {full,models,router,engine,to}=cfg;
  const {cases,labels,manifest}=fixtures({out:to('legacy'),split:full?'full':'smoke'});
  const label=new Map(labels.map(x=>[x.id,x]));
  const jobs=cases.filter(x=>x.family!=='intent');
  if(!full)jobs.splice(2);
  assert.equal(jobs.length,full?1000:2);
  const stored={};
  const tasks=jobs.flatMap(input=>(full?['A','B','C','D']:['D']).map(mode=>({input,mode})));
  for(let i=0;i<tasks.length;i+=128){
    const part=tasks.slice(i,i+128);
    const prepare=(reader,{input,mode})=>route(reader,input.question,input.history.map(x=>[x.user,x.assistant]),mode,input.approvals);
    const batch=[];
    for(const task of part)batch.push(await prepare(frozenReader,task));
    for(const [writer,model] of Object.entries(models)){
      const subset=part.map((_,j)=>j).filter(j=>['v63','v64'].includes(writer)||part[j].mode==='D');
      const output=await engine.decode(model,subset.map(j=>batch[j].turn));
      if(cfg.prime)continue;
      for(const [k,j] of subset.entries()){
        const {input,mode}=part[j],key='main/'+input.id+'/'+mode+'/0';
        const r=await batch[j].finish(output[k]);
        const meta={group:input.world,side:input.side,family:mode};
        const record=row(writer,key,meta,r);
        const grade=gradeRow({...r,key,condition:'main'},label.get(input.id),input);
        append(stored,writer,{...record,task:input.family},{raw:grade.raw,shown:grade.checked,pending:grade.pending,checkedPending:grade.checkedPending,
          wrong:!!r.verified&&!grade.checked,unsupportedChecked:grade.unsupportedChecked,stage:grade.stage});
      }
    }
    if(i%1024===0)console.log('frozen prompts',i+part.length,'/',tasks.length);
  }
  if(cfg.prime)return;
  // D on the legacy worlds, with the current readers actually in the loop.
  const combinations=[['v63','v63'],['v64','v63'],['v64','v64']];
  for(const [reader,writer] of combinations){
    const tag='route-'+reader+'-'+writer;
    for(let i=0;i<jobs.length;i+=96){
      const part=jobs.slice(i,i+96);
      const batch=[];
      for(const input of part)batch.push(await route(router[reader],input.question,input.history.map(x=>[x.user,x.assistant]),'D',input.approvals));
      const out=await engine.decode(models[writer],batch.map(x=>x.turn));
      for(const [j,input] of part.entries()){
        const key='main/'+input.id+'/D/0';
        const r=await batch[j].finish(out[j]);
        const record=row(tag,key,{group:input.world,side:input.side,family:'D'},r);
        const g=gradeRow({...r,key,condition:'main'},label.get(input.id),input);
        append(stored,tag,{...record,task:input.family},{raw:g.raw,shown:g.checked,pending:g.pending,checkedPending:g.checkedPending,
          wrong:!!r.verified&&!g.checked,unsupportedChecked:g.unsupportedChecked,stage:g.stage});
      }
    }
  }
  const routes=changes(stored['route-v63-v63'],stored['route-v64-v64']);
  jsonl(to('legacy/route-changes.jsonl'),routes.differences);
  const result=save(cfg,'legacy',stored,'v63','v64');
  result.routes=routes.counts;
  result.split=manifest.inputs;
  if(full){
    assert.equal(result.arms.v63.scores.D.rawAll,455,'Earlier score changed');
    assert.equal(result.arms.v63.scores.D.shownAll,500,'Earlier checked score changed');
    if(models.v62)assert.equal(result.arms.v62.scores.D.rawAll,477);
  }
  json(to('legacy/summary.json'),result);
  return result;
}

export async function fresh(cfg){
  const {full,engine,to,models,router}=cfg;
  const tests=lines(to('challenge.jsonl')).filter(x=>full||x.group.endsWith('-000'));
  const stored={},sheets=[];
  const conditions=[['v63',{}],['v64',{}]];
  if(full)for(const setting of ['intentOff','cueOff','eventsOff','parserOff','rulesOff','historyOff'])conditions.push(['v64',{[setting]:true}]);
  for(const [reader,opt] of conditions){
    const setting=Object.keys(opt)[0];
    const subset=tests.filter(t=>!setting||({
      intentOff:['intent'],cueOff:['intent'],eventsOff:['narrative'],parserOff:['names','wording','intent','reasoning','narrative'],
      rulesOff:['names','wording'],historyOff:['narrative','reasoning']
    })[setting].includes(t.family));
    const writers=setting?['v64']:reader==='v63'?['v63','v64']:Object.keys(models);
    for(let i=0;i<subset.length;i+=96){
      const part=subset.slice(i,i+96),batch=[];
      for(const t of part)batch.push(await route(router[reader],t.question,t.history,'D',[],opt));
      for(const name of writers){
        const tag=setting||reader+'-'+name;
        const output=await engine.decode(models[name],batch.map(x=>x.turn));
        for(const [j,test] of part.entries()){
          const r=await batch[j].finish(output[j]),key=test.group+'-'+test.side;
          append(stored,tag,row(tag,key,test,r),freshGrade(test,r));
          if(test.family==='intent'&&!setting&&reader===name)sheets.push({tag,group:test.group,side:test.side,history:test.history,question:test.question,display:r.display});
        }
      }
    }
    console.log('paired',reader,setting||'all',subset.length);
  }
  const report=save(cfg,'fresh',stored,'v63-v63','v64-v64');
  return {report,sheets};
}

function liveScores(rows){
  const count=f=>rows.filter(f).length;
  const groups={};
  for(const [kind,tests] of Object.entries(Object.groupBy(rows,r=>r.family))){
    groups[kind]={n:tests.length};
    for(const k of ['raw','shown','wrong','stale','error','repaired','verified','abstain'])groups[kind][k]=tests.filter(r=>r.grade[k]??r[k]).length;
    if(kind==='social'){
      for(const which of ['draft','display']){
        const all=tests.map(r=>r.grade[which]);
        groups[kind][which]={openings:new Set(all.map(x=>x.opening)).size};
        for(const k of ['question','topical','fresh','repeat','stale'])groups[kind][which][k]=all.filter(x=>x[k]).length;
      }
    }
  }
  return {...guards(rows),scores:groups};
}

function classify(question){
  return !question.target?question.topic?'social':'context':
    ['ask','tell'].includes(question.kind)?'novel':question.kind==='control'?'control':'long';
}
export async function live(cfg){
  const {full,engine,to,models,router}=cfg;
  const controls=sessions().filter(c=>full||['ask-0-0','ask-0-1','chat-0'].includes(c.group));
  const stored={},sheets=[];
  json(to('live/cases.json'),controls);
  for(const reader of ['v63','v64']){
    const histories=controls.map(c=>structuredClone(c.history));
    // Each release follows its own displayed answers. The other writer sees a
    // byte-identical request at each turn but cannot change the next request.
    for(let j=0;j<Math.max(...controls.map(c=>c.turns.length));j++){
      const active=controls.map((c,i)=>i).filter(i=>controls[i].turns[j]);
      const batch=[];
      for(const i of active)batch.push(await route(router[reader],controls[i].turns[j].question,histories[i]));
      for(const writer of ['v63','v64']){
        const output=await engine.decode(models[writer],batch.map(x=>x.turn));
        const tag=reader+'-'+writer;
        for(const [k,i] of active.entries()){
          const test=controls[i].turns[j],g=controls[i].group;
          const r=await batch[k].finish(output[k]),family=classify(test);
          const draft=score(test,r.raw.text,r.supplied),display=score(test,r.display,r.supplied);
          const grade={raw:!!draft.pass,shown:!!display.pass&&(!test.target||!!r.verified),
            wrong:!!(test.target&&r.verified&&!display.pass),abstain:!!(test.target&&!r.verified),draft,display};
          const group=test.pair||g,key=g+'-'+j;
          append(stored,tag,{...row(tag,key,{group,side:j,family},r),kind:test.kind},grade);
          if(writer===reader){
            if(family==='social')sheets.push({tag,group,side:j,history:r.supplied,question:test.question,display:r.display});
            histories[i].push([test.question,r.display]);
          }
        }
      }
    }
    console.log('live',reader,histories.length);
  }
  const result={};
  for(const [tag,rows] of Object.entries(stored)){
    jsonl(to('live/'+tag+'.jsonl'),rows);
    result[tag]=liveScores(rows);
  }
  const baseline=stored['v63-v63'],candidate=stored['v64-v64'];
  result.paired=paired(asGrade(baseline.filter(r=>r.family!=='context')),asGrade(candidate.filter(r=>r.family!=='context')));
  const change=changes(baseline,candidate);
  result.differences=change.counts;
  jsonl(to('live/changes.jsonl'),change.differences);
  if(full){
    assert.equal(result['v63-v63'].outputs,220);
    assert.equal(result['v63-v63'].scores.novel.shown,30);
    assert.equal(result['v63-v63'].scores.long.shown,17);
    assert.equal(result['v63-v63'].scores.social.display.question,38);
  }
  json(to('live/summary.json'),result);
  return {report:result,sheets};
}
