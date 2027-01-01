// Carry forward the 6.8 exact-match convention and viewer schema. Add a
// separate Unicode-exact study with --spans. Drafts are always unconditional
// writer outputs. Constrained candidates and their pointers live in traces.
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {json,jsonl,lines,digest,dataHash} from '../eval/io.mjs';
import {packed,lab} from '../v64/eval/engine.mjs';
import {inference} from '../v66/eval/inference.mjs';
import * as old from '../v70/review.mjs';
import * as current from './chat.mjs';
import {renderSpans} from '../v69/spans.mjs';
import {freeze} from '../v69/span-challenge.mjs';

const fresh=process.argv.includes('--spans');
const [out,candidate,device='cpu']=process.argv.slice(2).filter(a=>a!=='--spans');
if(!out)throw Error('Usage: node copy.mjs [--spans] <output> [writer-dir] [device]');
const to=k=>resolve(out,k);
if(fresh)freeze(out);
const hash=digest(to('challenge.jsonl'));
assert.equal(hash,fresh?'c7b9493480673921012431633fbbca9caf1276d96734bf32e2fd4f0cce9343f7':
  'd9b2ff31759e15592fb9fa2580d88a1170aeaa1c9c914007bdf445ba6c0276ba');
const tests=lines(to('challenge.jsonl'));
const requests=[],inputs=[];
const w=await current.workspace(),state=w.snapshot();
for(const test of tests){
  const {question,history,group,side,family}=test;
  for(const [version,api] of [['old',old],['new',current]]){
    const t=await api.prepare({question,history,snapshot:state},'D');
    const key=group+'-'+side+'-'+version;
    if(version==='new'){
      const base=requests.at(-1).t;
      for(const k of ['ids','question','evidence','history','status','value'])assert.deepEqual(t[k],base[k]);
    }
    inputs.push({key,group,side,family,version,ids:t.ids,question,supplied:history,formatted:t.formatted,status:t.status,hint:t.missingHint||null});
    requests.push({t,test,version,key,api,candidate:t.copyPlan?renderSpans(t.copyPlan):null});
  }
}
if(existsSync(to('inputs.jsonl')))assert.deepEqual(lines(to('inputs.jsonl')),JSON.parse(JSON.stringify(inputs)));
else jsonl(to('inputs.jsonl'),inputs);
console.log('Turns per reader',tests.length,'prepared bindings',requests.filter(r=>r.t.copyPlan).length);
if(!candidate)process.exit(0);
if(existsSync(to('run.json')))throw Error('Choose a new comparison folder.');
const models={v70:packed(resolve(lab,'v70')),v71:packed(candidate)};
assert.notEqual(models.v70.sha256,models.v71.sha256);
const batch=device.startsWith('cuda')?32:8;
const source=['v71/copy.mjs','v71/chat.mjs','v71/context.mjs','v71/state.mjs','v71/gate.mjs','v71/gate-weights.mjs','v70/context.mjs','v69/review.mjs','v69/chat.mjs','v70/review.mjs','v69/span-challenge.mjs','v69/spans.mjs','v70/chat.mjs','v69/choice.mjs','v69/policy.mjs',
  'v68/review.mjs','v68/chat.mjs','v68/missing.mjs','v68/topics.mjs','v67/chat.mjs','v67/display.mjs',
  'v65/reader.mjs','v65/entities.mjs','v66/eval/inference.mjs'];
const writers=Object.fromEntries(Object.entries(models).map(([k,m])=>[k,m.sha256]));
json(to('run.json'),{hash,inputs:digest(to('inputs.jsonl')),writers,device,batch,
  source:Object.fromEntries(source.map(k=>[k,digest(resolve(lab,k))]))});
const engine=await inference({device,batch,to,models});
const scores={},binding={};
const exact=s=>s.trim().normalize('NFC').replaceAll("’","'").replace(/[.?!]$/,'');
const match=(a,b)=>a!=null&&b!=null&&(fresh?a===b:exact(a)===exact(b));
const normalized=(a,b)=>a!=null&&b!=null&&exact(a)===exact(b);
function inspect(r,task){
  const {test,t}=task,{history}=test;
  if(!r.bound)return false;
  const {slots,proof}=r.bound;
  assert.equal(r.bound.text,task.candidate);
  assert.equal(proof.length,t.evidence.length);
  assert.deepEqual(slots,t.copyPlan.slots);
  for(const p of [...slots,...proof.flatMap(e=>[e.subject,e.value])]){
    assert.equal(p.source,'visible');
    assert.equal(history[p.sourceTurn][0].slice(p.start,p.end),p.text);
  }
  const g=test.gold||test;
  return slots[0].text===g.person&&(!fresh||slots[0].sourceTurn===g.source)&&
    (test.family.startsWith('missing')?slots.length===1:slots.length===2&&slots[1].text===g.city);
}
try{
  for(const arm of Object.keys(models)){
    const drafts=await engine.decode(arm,inputs.map(({ids})=>({ids})));
    const records=[],traces=[];
    for(const [i,task] of requests.entries()){
      const {t,test,key,version,api}=task;
      const {group,family,side}=test,g=test.gold||test,{expected,person,city}=g;
      const r=await api.finish(t,drafts[i],w.snapshot());
      const shown=r.checked&&r.checked!=='Unavailable'?r.checked:r.raw.text;
      assert(!r.stale&&r.raw.status==='ok');
      assert.deepEqual(r.raw,drafts[i]);
      if(version==='new')assert.deepEqual(drafts[i],drafts[i-1]);
      const missing=family.startsWith('missing'),negative=expected===null;
      const wrong=r.verified&&(negative||missing||!normalized(t.value,city));
      const attributed=missing?!r.verified:r.verified&&normalized(t.value,city);
      const supported=inspect(r,task);
      const abstain=negative&&!r.verified&&!t.copyPlan&&!r.bound&&
        ['unknown','clarify'].includes(t.status)&&!/\blives in\b/i.test(shown);
      records.push({arm,key,version,group,family,side,input:dataHash(t.ids),raw:r.raw.text,shown,expected,
        rawExact:match(r.raw.text,expected),shownExact:negative?abstain:attributed&&match(shown,expected),
        verified:r.verified,wrong,origin:r.origin,status:t.status,
        person:r.raw.text.normalize('NFC').includes(person.normalize('NFC')),
        city:r.raw.text.normalize('NFC').includes(city.normalize('NFC'))});
      traces.push({key,version,group,family,side,expected,raw:r.raw,shown,verified:r.verified,evidence:r.evidence,
        candidate:task.candidate,bound:r.bound||null,supported,exactBound:supported&&match(r.bound.text,expected),
        changed:!!r.bound&&r.bound.text!==r.bound.priorChecked,replacedDraft:!!r.bound&&r.bound.text!==r.raw.text,
        normalized:attributed&&normalized(shown,expected),rawClaim:/\blives in\b/i.test(r.raw.text),
        asked:!r.verified&&shown.endsWith('?'),abstain});
    }
    jsonl(to(arm+'.jsonl'),records);
    jsonl(to('trace-'+arm+'.jsonl'),traces);
    for(const version of ['old','new']){
      const tag=arm+'-'+version;
      const set=records.filter(r=>r.version===version);
      const extra=binding[tag]={};
      scores[tag]=Object.fromEntries(Object.entries(Object.groupBy(set,t=>t.family)).map(([family,list])=>{
        const pairs=Object.values(Object.groupBy(list,t=>t.group));
        assert.equal(pairs.length,fresh?16:32);assert(pairs.every(p=>p.length===2&&p[0].side!==p[1].side));
        const count=k=>list.filter(t=>t[k]).length;
        const rows=traces.filter(t=>t.version===version&&t.family===family);
        const keys=['candidate','bound','supported','exactBound','changed','replacedDraft','normalized','rawClaim','asked','abstain'];
        extra[family]=Object.fromEntries(keys.map(k=>[k,rows.filter(t=>t[k]).length]));
        return [family,{raw:pairs.filter(p=>p.every(t=>t.rawExact)).length,shown:pairs.filter(p=>p.every(t=>t.shownExact)).length,
          rawSides:count('rawExact'),shownSides:count('shownExact'),name:count('person'),place:count('city'),wrong:count('wrong'),verified:count('verified')}];
      }));
    }
  }
}finally{engine.close()}
assert.deepEqual(w.snapshot(),state);
json(to('binding.json'),binding);
json(to('scores.json'),{hash,inputs:digest(to('inputs.jsonl')),writers,device,batch,scores,code:digest(resolve(lab,'v71/copy.mjs'))});
for(const [arm,result] of Object.entries(scores))console.log(arm,Object.entries(result).map(([k,t])=>k+' '+t.raw+'/'+t.shown+' wrong '+t.wrong).join(' | '));
