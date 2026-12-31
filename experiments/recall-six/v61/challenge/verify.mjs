import assert from 'node:assert/strict';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {prompt} from '../../released.mjs';
import cases from './cases.mjs';
import {grade,explicit,caution,social} from './grade.mjs';
const here=dirname(fileURLToPath(import.meta.url));
const out=resolve(process.argv[2]||resolve(here,'../../../../../recall61-work/challenge'));
const load=f=>readFileSync(resolve(out,f));
const digest=f=>createHash('sha256').update(load(f)).digest('hex');
const obj=f=>JSON.parse(load(f).toString('utf8'));
const lines=f=>load(f+'.jsonl').toString('utf8').trim().split('\n').map(JSON.parse);
const lock=obj('freeze.json');
assert.deepEqual(lines('cases'),cases);
assert.equal(lock.labels,digest('cases.jsonl'));
assert.equal(lock.cases,digest(resolve(here,'cases.mjs')));
assert.equal(lock.grade,digest(resolve(here,'grade.mjs')));
assert(social(cases[0],'Hello!'));
assert(!social(cases[0],'Often the answer is no.'));
assert(caution("I don’t know."));
assert(!caution("I do know."));
const any=kind=>cases.find(c=>c.type===kind);
assert(explicit(any('boolean'),'YES!'));
assert(!explicit(any('boolean'),'Yes, or maybe no.'));
assert(!explicit(any('visible'),'Not Bendigo.'));
assert(!explicit(any('corrected'),'It is a town near Yamba.'));
assert.equal(cases.filter(c=>c.kind==='fact').length,40);
const pairs=[...new Set(cases.filter(c=>c.group).map(c=>c.group))];
assert.equal(pairs.length,20);
const arms=process.argv.includes('--base-only')?['base']:['base','trained'];
const summaries=arms.length>1?obj('results.json'):null;
const raw=new Map(),expected=[];
for(const arm of arms){
  const contract=obj(arm+'.contract.json');
  assert.equal(contract.labels,lock.labels);
  assert.equal(contract.arm,arm);
  for(const [file,hash] of Object.entries(contract.code)){
    const p=(file==='../chat.mjs'&&process.argv.includes('--original'))?resolve(out,'initial-chat.mjs'):resolve(here,file);
    assert.equal(hash,digest(p));
  }
  const alternate=process.argv.indexOf('--writer');
  const packed=arm==='base'?resolve(here,'../../../recall-chat/recall.bin'):
    alternate>=0?resolve(process.argv[alternate+1],'recall.bin'):resolve(here,'../recall.bin');
  assert.equal(contract.model,digest(packed));
  const all=lines(arm);
  assert.equal(all.length,cases.length);
  let live=[];
  const grades=new Map();
  for(const [i,r] of all.entries()){
    const item=cases[i];
    assert.equal(r.id,item.id);
    assert.equal(r.model,contract.model);
    assert.equal(r.mode,'D');
    assert.equal(r.seed,0);
    assert.equal(r.question,item.question);
    assert.equal(r.raw.status,'ok');
    assert(r.raw.text.trim().length);
    assert(!r.stale);
    assert(r.raw.tokens.length<=96);
    assert(r.ids.length<=160);
    assert.deepEqual(r.ids,prompt(r.formatted,r.history).tokens);
    if(item.turn===0)live=[];
    assert.deepEqual(r.history,(item.kind==='live'?live:item.history).slice(r.dropped));
    if(item.kind==='live')live.push([r.question,r.raw.text]);
    const g=grade(item,r);
    grades.set(r.id,g);
    expected.push({arm,...g});
    raw.set(arm+'/'+r.id,r);
  }
  if(summaries){
    const s=summaries[arm];
    for(const [metric,key] of [['rawStrict','raw'],['checkedStrict','checked'],['rawWord','rawWord'],['verifiedValue','verifiedValue']]){
      const passed=pairs.filter(pair=>[0,1].every(side=>grades.get(pair+'-'+side)[metric]));
      assert.equal(passed.length,s.pairs[key]);
    }
  }
  console.log(arm,all.length,'fresh-store trials, inputs, history and digests passed');
}
if(summaries){
  assert.deepEqual(lines('grades'),expected);
  const keys=lines('private-key');
  const blind=lines('blind');
  assert.equal(keys.length,200);
  assert.equal(blind.length,200);
  assert.equal(new Set(keys.map(k=>k.key)).size,200);
  assert.equal(new Set(blind.map(k=>k.key)).size,200);
  for(const row of blind){
    const k=keys.find(k=>k.key===row.key);
    const r=raw.get(k.arm+'/'+k.id);
    assert.deepEqual(row,{key:k.key,previous:r.history,request:r.question,reply:r.raw.text,naturalness:null,fit:null,grounding:null,status:'pending'});
  }
  console.log('Both-side scores and 200 blind, unrated items verified');
}
