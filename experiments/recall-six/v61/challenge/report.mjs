import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
export function summarize({cases,pairs,grade,at,json,save,lines,sha}){
  const answer=[],keys=[],scores=[],summary={},seen=new Map();
  for(const arm of ['base','trained']){
    const rows=readFileSync(at(arm+'.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
    assert.equal(rows.length,cases.length);
    const model=JSON.parse(readFileSync(at(arm+'.contract.json'),'utf8')).model;
    const data=rows.map((r,i)=>{
      const c=cases[i];
      assert.equal(c.id,r.id);
      assert.equal(c.question,r.question);
      assert.equal(r.mode,'D');
      assert.equal(r.model,model);
      if(c.kind!=='live')assert.deepEqual(c.history.slice(r.dropped),r.history);
      const g=grade(c,r);
      scores.push({arm,...g});
      const key=sha('surface-review-v1|'+arm+'|'+r.id).slice(0,12);
      keys.push({key,id:r.id,arm});
      answer.push({key,previous:r.history,request:c.question,reply:r.raw.text,naturalness:null,fit:null,grounding:null,status:'pending'});
      return g;
    });
    const get=c=>data.find(x=>x.id===c.id);
    const group=(items,props)=>Object.fromEntries([['n',items.length],...props.map(k=>[k,items.filter(x=>x[k]).length])]);
    const soc=['greet','thank','bye','wellbeing'];
    const count=items=>group(items,['success','socialMarker','socialRoute','repeated']);
    const both=(which,metric)=>which.filter(pair=>pair.every(c=>get(c)[metric])).length;
    const totals=which=>({n:which.length,raw:both(which,'rawStrict'),checked:both(which,'checkedStrict'),
      verifiedValue:both(which,'verifiedValue'),rawWord:both(which,'rawWord')});
    const split=kind=>data.filter(g=>g.kind===kind);
    summary[arm]={model,total:group(data,['success','repeated']),
      social:count(data.filter(g=>soc.includes(g.kind))),
      ...Object.fromEntries(soc.map(k=>[k,count(split(k))])),
      live:group(split('live'),['success','repeated']),
      facts:group(split('fact'),['success','rawStrict','rawWord','checkedStrict','verifiedValue','verifiedWriter','repeated']),
      pairs:totals(pairs),byFamily:Object.fromEntries([...new Set(pairs.map(([a])=>a.type))].map(type=>[type,totals(pairs.filter(([a])=>a.type===type))])),
      unknown:group(split('unknown'),['success','rawCaution','checkedBlocked','unsupportedVerification']),
      errors:rows.filter(x=>x.raw.status!=='ok').map(r=>[r.id,r.raw.status]),
      alteredStaticPrompts:0};
    for(const r of rows){
      if(r.id.startsWith('chat-'))continue;
      const value=JSON.stringify(r.ids);
      if(arm==='base')seen.set(r.id,value);
      else if(seen.get(r.id)!==value)summary[arm].alteredStaticPrompts++;
    }
  }
  assert.notEqual(summary.base.model,summary.trained.model);
  json('results.json',summary);
  save('grades.jsonl',lines(scores));
  save('private-key.jsonl',lines(keys));
  save('blind.jsonl',lines(answer.sort((a,b)=>a.key.localeCompare(b.key))));
  console.log(JSON.stringify(summary,null,2));
}
