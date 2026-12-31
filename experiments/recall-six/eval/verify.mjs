// Post-run integrity checks and read-only exports for external reviewers.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {cli,digest,here,dataHash,json,read,lines,jsonl,write} from './io.mjs';
import {prompt} from '../released.mjs';
import {interval} from './score.mjs';
import {schedule} from './runner.mjs';
const {out,split,args}=cli(),p=f=>resolve(out,f);
const original=args.includes('--original')?args[args.indexOf('--original')+1]:null;
const manifest=read(p('manifest.json')),data=read(p('split.json')),result=read(p('results.json'));
const cases=lines(p('cases.jsonl')),labels=lines(p('labels.jsonl')),probes=lines(p('stress.jsonl'));
assert.equal(manifest.split,dataHash(data));
assert.equal(data.inputs,dataHash(cases));
assert.equal(data.labels,dataHash(labels));
assert.equal(data.stress,dataHash(probes));
for(const [path,hash] of Object.entries(manifest.source)){
  const frozen=original&&['../core.mjs','../memory.mjs','../language.mjs','../resolve.mjs'].includes(path);
  const file=frozen?resolve(original,path.slice(3)):resolve(here,path);
  assert.equal(digest(file),hash,path);
}
const byInput=new Map(cases.map(x=>[x.id,x]));
const byLabel=new Map(labels.map(x=>[x.id,x]));
const phases=schedule(cases,data,probes);
const rows=[];
for(const [key,plan] of Object.entries(phases)){
  const phase=key==='stress'?'stress-results':key;
  if(!plan.length)continue;
  for(const suffix of ['','-requests']){
    const file=p(phase+suffix+'.jsonl');
    assert.equal(digest(file),read(file+'.lock.json').hash);
  }
  const rs=lines(p(phase+'.jsonl')),req=lines(p(phase+'-requests.jsonl')),res=lines(p(phase+'-responses.jsonl'));
  assert.equal(rs.length,plan.length);
  assert.equal(req.length,plan.length);
  assert.equal(res.length,plan.length);
  for(const [i,r] of rs.entries()){
    const label=byLabel.get(r.id);
    assert.equal(r.key,plan[i].key);
    assert.equal(r.manifest,dataHash(manifest));
    assert.equal(r.raw.id,r.key);
    assert.deepEqual(r.raw,res[i]);
    assert.deepEqual(req[i].ids,r.ids);
    assert.deepEqual(prompt(r.formatted,r.history).tokens,r.ids);
    assert.equal(r.formatted.endsWith(r.question),true);
    assert.ok(r.raw.tokens.every(t=>t===3||(t>=5&&t<4096)));
    assert.ok(r.raw.tokens.length<=96);
    if(phase!=='reverse'&&label){
      assert.deepEqual(req[i].candidates,label.answers);
      assert.ok(r.raw.nll.length===2&&r.raw.nll.every(Number.isFinite));
    }
    if(r.mode==='A'||r.mode==='C'){
      assert.equal(r.state,null);
      assert.equal(r.revision,null);
      assert.equal(r.proposals,undefined);
      assert.ok(!r.evidence.some(x=>['cell','kv'].includes(x.source)));
    }
    if(r.mode==='A')assert.equal(r.formatted,r.question);
    if(r.mode==='B')assert.ok(r.evidence.length<=1);
    if(r.condition==='fullWindow'){
      const history=byInput.get(r.id).history.map(t=>[t.user,t.assistant]);
      assert.deepEqual(prompt(r.question,history).tokens,r.ids);
    }
    if(['off','noMemory'].includes(r.condition))assert.deepEqual(r.history,[]);
    if(r.condition==='noMemory')assert.equal(r.revision,0);
    if(r.condition==='missing'||r.condition==='noMemory')assert.equal(r.evidence.length,0);
    if(r.condition==='kv')assert.ok(r.evidence.every(e=>e.source==='kv'));
    if(!r.condition.startsWith('gold'))assert.ok(!r.evidence.some(x=>x.source==='gold'));
    if(r.condition==='main'&&r.family==='reset'&&r.mode==='B'&&label.path.length>1)assert.equal(r.evidence.length,0);
  }
  if(phase==='main'||phase==='controls')rows.push(...rs);
}
assert.equal(result.isolation.errors,0);
assert.equal(result.stale.length,0);
assert.equal(result.scheduled,rows.length);
assert.equal(result.completed,rows.length);
assert.equal(result.limits.ok,true);
const rating=lines(p('ratings.jsonl'));
for(const row of rating){
  assert.equal(row.rating,'pending');
  for(const hidden of ['key','source','origin','condition','mode','family','trial','answers'])assert.ok(!(hidden in row));
}
const sheetSizes={};
const csv=s=>'"'+String(s??'').replaceAll('"','""')+'"';
for(const [task,sheet] of Object.entries(Object.groupBy(rating,r=>r.task))){
  sheetSizes[task]=sheet.length;
  // JSONL is canonical. CSV is convenient for offline manual review.
  const values=sheet.map(r=>[r.id,r.context.map(([u,a])=>'User — '+u+'\nAssistant — '+a).join('\n'),
    r.question,r.response,r.rating,''].map(csv).join(','));
  write(p(task+'-ratings.csv'),['id,context,question,response,rating,notes',...values,''].join('\r\n'));
}
const grades=lines(p('grades.jsonl'));
const support={};
for(const [key,ys] of Object.entries(Object.groupBy(grades.filter(g=>g.condition==='main'&&g.factual),
  g=>[g.mode,g.family,g.access?'available':'absent'].join('/')))){
  support[key]={n:ys.length};
  for(const name of ['raw','answered','checked','rank','planOk','pathOk','unsupported','unsupportedChecked','pending']){
    support[key][name]=ys.filter(y=>y[name]).length;
  }
}
const primarySides=grades.filter(g=>g.condition==='main'&&g.family==='reset'&&g.depth>1);
const worlds=Object.groupBy(primarySides,g=>g.world);
const diff=Object.values(worlds).map(group=>{
  const pass=mode=>Number(group.filter(x=>x.mode===mode&&x.raw).length===2);
  return pass('D')-pass('B');
});
assert.deepEqual(interval(diff),result.primary);
const checks={support,sheetSizes,primary:{Donly:diff.filter(n=>n>0).length,Bonly:diff.filter(n=>n<0).length,
  ties:diff.filter(n=>!n).length},exactInputs:rows.length,verified:true};
if(split==='full'){
  const natural=lines(p('open.jsonl'));
  assert.equal(natural.length,32);
  for(const xs of Object.values(Object.groupBy(natural,x=>x.world+'/'+x.mode))){
    let history=[];
    for(const x of xs){
      assert.deepEqual(x.history,history.slice(history.length-x.history.length));
      history.push([x.question,x.raw.text]);
    }
  }
  checks.natural=natural.length;
}
json(p('audit.json'),checks);
console.log('Verified',rows.length,'scripted trial records. Rating sheets',sheetSizes);
