import assert from 'node:assert/strict';
import {workspace,prepare,finish} from './core.mjs';
import {clone,erased,provider,key} from './memory.mjs';

const question='Where does Mira’s friend live?';
const raw={status:'ok',text:'It is in Perth.'};
const add=async (w,text,sourceTurn=1)=>{
  const p=w.preview(text,sourceTurn);
  await w.commit(p.items.map((r,i)=>i),p.revision);
};
let saved=null,failed=false,writes=0;
const persist={save:async s=>{if(failed)throw Error('Save failed');saved=clone(s);writes++},
  clear:async()=>{if(failed)throw Error('Clear failed');saved=null}};
let w=await workspace(persist);
const passage='Mira is friends with Leo. Leo lives in Perth.';
const review=w.preview(passage);
assert.equal(writes,0);
assert.equal(review.items.length,2);
for(const r of review.items)assert(passage.includes(r.span)&&!r.approved);
assert.equal(w.entries().length,0);
await w.commit([0,1],review.revision);
await w.commit([0,1],review.revision);
assert.equal(writes,1);
assert.equal(w.entries().length,2);
const prior=w.snapshot();
const turn=(mode='D',q=question,snapshot=w.snapshot(),opt={})=>prepare({history:[],question:q,snapshot},mode,opt);
const first=await turn();
assert.equal(first.value,'Perth');
assert(first.evidence.every(e=>Number.isInteger(e.index)&&e.rank>=1&&e.generation>0&&e.revision>0));
for(const text of ['Leo does not live in Darwin.','Does Leo live in Sydney?','If Leo lives in Darwin.', 'Leo might live in Darwin.',
  '“Leo lives in Darwin.”','Leo used to live in Darwin.','Leo lives in Darwin. Don’t save that.']){
  assert.equal(w.preview(text).items.length,0,text);w.reject();
}
const disputed=w.preview('Ari says Leo lives in Darwin.');
assert.equal(disputed.items[0].kind,'conflict');
assert.equal((await turn()).status,'clarify');
assert.equal(disputed.items[0].current,'Perth');
w.reject();assert.deepEqual(w.snapshot(),prior);
const p=w.preview('Actually, Leo lives in Hobart.',2);
assert.equal(p.items[0].kind,'correction');
assert.equal(p.items[0].span,'Actually, Leo lives in Hobart.');
failed=true;
await assert.rejects(w.commit([0],p.revision),/Save failed/);
assert.deepEqual(saved.grid,prior.grid);
assert.equal(w.entries().find(x=>x.relation==='city').value,'Perth');
assert.equal((await turn()).status,'clarify');
failed=false;
const commit=w.commit([0],p.revision);
await assert.rejects(w.commit([0],p.revision),/progress/);
await commit;
assert.equal(writes,2);
assert(!JSON.stringify(saved).includes('Perth'));
assert.equal(saved.grid.records.filter(r=>r[3]==='Hobart').length,2);
assert(!JSON.stringify(saved.meta).includes('Hobart'));
assert.equal((await finish(first,raw,w.snapshot())).stale,true);
const second=await turn();
assert.equal(second.value,'Hobart');
assert.equal((await turn('B','Where does Leo live?')).value,'Hobart');
assert.equal((await turn('C')).value,null);
const before=w.snapshot();
const wrong=w.preview('Correction, Leo lives in Sydney.');
await assert.rejects(w.commit([0],p.revision),/Stale/);
w.reject();
assert.deepEqual(w.snapshot(),before);
assert.equal(wrong.items[0].current,'Hobart');
for(const invalid of [s=>s.grid.records[0][3]='Sydney',s=>s.grid.weights.pop(),s=>s.meta[0].revision++,s=>s.schema='older']){
  const copy=clone(saved);invalid(copy);await assert.rejects(workspace({initial:copy}));
}
const id=key('Leo','city'),damaged=clone(saved);
damaged.grid.records.pop();
await assert.rejects(workspace({initial:damaged}));
const empty=erased(saved,id);
assert.equal(empty.grid.labels.length,2);
assert.equal(empty.meta.length,2);
assert(!JSON.stringify(empty).includes('Hobart'));
const cloneW=await workspace({initial:empty});
await cloneW.sleep();
for(const mode of 'BD'){
  const t=await turn(mode,mode==='B'?'Where does Leo live?':question,cloneW.snapshot());
  assert.equal(t.status,'unknown');assert.equal(t.value,null);
}
assert.equal((await turn()).value,'Hobart');
await add(w,'Joy lives in Adelaide. Actually, Mira is friends with Joy.',3);
const moved=await turn();
assert.equal(moved.value,'Adelaide');
assert(!JSON.stringify(moved.evidence).includes('Hobart'));
const stale=await finish(second,raw,w.snapshot());
assert(stale.stale&&!JSON.stringify(stale).includes('Hobart'));
await w.forget(key('Joy','city'));
assert(!JSON.stringify(saved).includes('Adelaide'));
w=await workspace({...persist,initial:saved});
await w.sleep();
assert.equal((await turn()).value,null);
assert(!JSON.stringify(saved).includes('Adelaide'));
failed=true;await assert.rejects(w.clear(),/Clear failed/);assert.ok(w.entries().length);
failed=false;await w.clear();assert.equal(saved,null);assert.equal(w.entries().length,0);
await w.sleep();
assert.equal((await workspace({initial:saved})).entries().length,0);
assert.equal(await (await provider(w.snapshot()))('Mira','friend'),null);
// 64 unique keys. Exercise the original competitive map and atomic rollback.
const names=Array.from({length:65},(_,i)=>'Tester'+String.fromCharCode(97+Math.floor(i/26),97+i%26));
await add(w,names.slice(0,64).map(n=>n+' lives in Perth.').join(' '));
assert.equal(w.entries().length,64);
const full=clone(saved);
await assert.rejects(add(w,names[64]+' lives in Melbourne.'),/64/);
assert.deepEqual(saved,full);w.reject();
await add(w,'Correction, '+names[0]+' lives in Melbourne.');
assert.equal(w.entries().length,64);
assert.equal((await turn('B','Where does '+names[0]+' live?')).value,'Melbourne');
console.log('State: review, four overwrite guards, interrupted writes, grid capacity, revision invalidation, damage, sleep, reload and deletion passed.');
