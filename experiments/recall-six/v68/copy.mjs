// Same source messages, both readers and both writers. All 256 sides count.
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {json,jsonl,lines,digest,dataHash} from '../eval/io.mjs';
import {packed,lab} from '../v64/eval/engine.mjs';
import {inference} from '../v66/eval/inference.mjs';
import * as old from '../v67/chat.mjs';
import {finish as finish67} from '../v67/display.mjs';
import * as current from './chat.mjs';
const [out,candidate,device='cuda:0']=process.argv.slice(2);
const to=k=>resolve(out,k);
const hash=digest(to('challenge.jsonl'));
assert.equal(hash,'d9b2ff31759e15592fb9fa2580d88a1170aeaa1c9c914007bdf445ba6c0276ba');
const tests=lines(to('challenge.jsonl'));
const requests=[],inputs=[];
const w=await current.workspace();
for(const test of tests){
  const {question,history,group,side,family}=test;
  for(const [version,api] of [['old',old],['new',current]]){
    const t=await api.prepare({question,history,snapshot:w.snapshot()},'D');
    const k=group+'-'+side+'-'+version;
    inputs.push({key:k,group,side,family,version,ids:t.ids,question,supplied:history,formatted:t.formatted,status:t.status,hint:t.missingHint||null});
    requests.push({t,test,version,key:k});
  }
}
if(existsSync(to('inputs.jsonl')))assert.deepEqual(lines(to('inputs.jsonl')),JSON.parse(JSON.stringify(inputs)));
else jsonl(to('inputs.jsonl'),inputs);
for(const [family,list] of Object.entries(Object.groupBy(inputs.filter(r=>r.version==='new'),t=>t.family))){
  console.log(family,list.length,'verified',list.filter(t=>t.status==='verified').length,'hinted',list.filter(t=>t.hint).length);
}
if(!candidate)process.exit(0);
if(existsSync(to('scores.json')))throw Error('Completed comparison.');
const models={v67:packed(resolve(lab,'v67')),v68:packed(candidate)};
assert.notEqual(models.v67.sha256,models.v68.sha256);
const batch=device.startsWith('cuda')?48:8;
const engine=await inference({device,batch,to,models});
const scores={};
const exact=s=>s.trim().normalize('NFC').replaceAll("’","'").replace(/[.?!]$/,'');
try{
  for(const [arm,model] of Object.entries(models)){
    const raw=await engine.decode(arm,inputs.map(({ids})=>({ids})));
    assert.equal(raw.length,requests.length);
    const records=[];
    for(const [i,{t,test,key,version}] of requests.entries()){
      const {group,family,side,expected}=test;
      const r=await (version==='old'?finish67:current.finish)(t,raw[i],w.snapshot());
      const shown=r.checked&&r.checked!=='Unavailable'?r.checked:r.raw.text;
      assert(!r.stale&&r.raw.status==='ok');
      const missing=family.startsWith('missing');
      const wrong=r.verified&&(missing||t.value!==test.city);
      const attributed=(missing?!r.verified:r.verified&&t.value===test.city);
      const target=exact(expected);
      records.push({arm,key,version,group,family,side,input:dataHash(t.ids),raw:r.raw.text,shown,expected,
        rawExact:exact(r.raw.text)===target,shownExact:attributed&&exact(shown)===target,
        verified:r.verified,wrong,origin:r.origin,status:t.status,
        person:r.raw.text.normalize('NFC').includes(test.person.normalize('NFC')),
        city:r.raw.text.normalize('NFC').includes(test.city.normalize('NFC'))});
    }
    jsonl(to(arm+'.jsonl'),records);
    for(const version of ['old','new']){
      const set=records.filter(r=>r.version===version);
      scores[arm+'-'+version]=Object.fromEntries(Object.entries(Object.groupBy(set,t=>t.family)).map(([family,list])=>{
        const pairs=Object.values(Object.groupBy(list,t=>t.group));
        assert.equal(pairs.length,32);assert(pairs.every(p=>p.length===2));
        const count=k=>list.filter(t=>t[k]).length;
        return [family,{raw:pairs.filter(p=>p.every(t=>t.rawExact)).length,shown:pairs.filter(p=>p.every(t=>t.shownExact)).length,
          rawSides:count('rawExact'),shownSides:count('shownExact'),name:count('person'),place:count('city'),wrong:count('wrong'),verified:count('verified')}];
      }));
    }
  }
}finally{engine.close()}
json(to('scores.json'),{hash,inputs:digest(to('inputs.jsonl')),writers:Object.fromEntries(Object.entries(models).map(([k,m])=>[k,m.sha256])),
  device,batch,scores,code:digest(resolve(lab,'v68/copy.mjs'))});
for(const [arm,result] of Object.entries(scores))console.log(arm,Object.entries(result).map(([k,t])=>k+' '+t.raw+'/'+t.shown+' wrong '+t.wrong).join(' | '));
