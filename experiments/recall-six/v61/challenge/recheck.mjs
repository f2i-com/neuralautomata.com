// Recheck UI routing after a local guard change. Same IDs, model, tokenizer,
// seed and fresh caches give the same greedy writer output. Reuse only these.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import cases from './cases.mjs';
import {grade} from './grade.mjs';
import {prepare,finish} from '../chat.mjs';
import {native} from '../native.mjs';
import {workspace,generate} from '../../core.mjs';
const here=dirname(fileURLToPath(import.meta.url));
const out=resolve(process.argv[2]||resolve(here,'../../../../../recall61-work/challenge'));
const load=f=>readFileSync(resolve(out,f));
const digest=f=>createHash('sha256').update(load(f)).digest('hex');
const obj=f=>JSON.parse(load(f).toString('utf8'));
const contract=obj('trained.contract.json');
const rows=load('trained.jsonl').toString('utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows.length,100);
const alternate=process.argv.indexOf('--writer');
const packed=alternate>=0?resolve(process.argv[alternate+1],'recall.bin'):resolve(here,'../recall.bin');
assert.equal(contract.model,digest(packed));
assert.equal(contract.code['../chat.mjs'],digest('initial-chat.mjs'));
for(const [f,h] of Object.entries(contract.code))if(f!=='../chat.mjs')assert.equal(h,digest(resolve(here,f)));
assert.equal(obj('freeze.json').labels,contract.labels);
assert.equal(obj('freeze.json').cases,digest(resolve(here,'cases.mjs')));
assert.equal(obj('freeze.json').grade,digest(resolve(here,'grade.mjs')));
const summary={before:contract.code['../chat.mjs'],after:digest(resolve(here,'../chat.mjs')),
  model:contract.model,total:cases.length,fresh:0,reused:0,changed:[]};
const trace=[];
let live=[],model;
for(const [i,c] of cases.entries()){
  const r=rows[i];
  assert.equal(r.id,c.id);
  assert.equal(r.model,summary.model);
  assert.equal(r.seed,0);
  assert.equal(r.mode,'D');
  if(c.turn===0)live=[];
  const w=await workspace();
  for(const [turn,span] of c.approvals.entries()){
    const p=w.preview(span,turn);
    assert.equal(p.skipped.length,0);
    await w.commit(p.items.map((_,i)=>i),p.revision);
  }
  const snapshot=w.snapshot(),history=c.kind==='live'?live:c.history;
  const t=await prepare({snapshot,question:c.question,history,seed:0},'D');
  const reuse=JSON.stringify(t.ids)===JSON.stringify(r.ids);
  if(!reuse)assert.equal(contract.model,digest(resolve(here,'../recall.bin')),'For new writer IDs, run in a copy with the archived writer installed');
  const raw=reuse?r.raw:await generate(t,model??=await native());
  assert.equal(raw.status,'ok');
  summary[reuse?'reused':'fresh']++;
  const next=await finish(t,raw,w.snapshot());
  assert.deepEqual(w.snapshot(),snapshot);
  assert(!next.stale);
  if(c.kind==='live')live.push([c.question,raw.text]);
  const fields=['ids','prompt','status','value','origin','reason','evidence','verified','checked','failure'];
  const changes=fields.filter(k=>JSON.stringify(r[k])!==JSON.stringify(next[k]));
  if(raw.text!==r.raw.text)changes.push('raw');
  if(changes.length){
    const values=x=>({status:x.status,checked:x.checked,raw:x.raw.text,verified:x.verified});
    const a=grade(c,r),b=grade(c,next);
    summary.changed.push({id:c.id,changes,before:values(r),after:values(next),metrics:Object.keys(a).filter(k=>a[k]!==b[k])});
  }
  trace.push({id:c.id,reusedWriter:reuse,...next});
}
writeFileSync(resolve(out,'recheck.json'),JSON.stringify(summary,null,2)+'\n');
writeFileSync(resolve(out,'recheck.jsonl'),trace.map(r=>JSON.stringify(r)+'\n').join(''));
console.log(JSON.stringify(summary));
