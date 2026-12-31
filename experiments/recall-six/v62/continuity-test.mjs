// Development checks. The assertions on routing and source attribution use
// explicit diagnostic drafts. The optional final section uses real ZIPP SIMD.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {workspace,prepare,finish,sentence} from './chat.mjs';
import {generate} from '../core.mjs';
import {clone,key,fingerprint} from '../memory.mjs';
import {prompt} from '../released.mjs';

let writes=0,saved=null,refused=false;
const persist={async save(s){if(refused)throw Error('Quota');saved=clone(s);++writes},async clear(){saved=null}};
const profile='My name is Mia. I live in Perth. I like painting.';
const people='Nora lives in Cairns. Owen lives in Darwin.';
const proposal=async (w,passage,turn=1)=>{
  const p=w.preview(passage,turn);
  await w.commit(p.items.map((row,i)=>i),p.revision);
  return p;
};
let w=await workspace(persist);
const request=async(question,users=[],mode='D',s=w.snapshot(),opt={})=>{
  const history=users.map(u=>typeof u==='string'?[u,'Okay.']:u);
  const input={history,question};
  if(mode==='D'||mode==='B')input.snapshot=s;
  else Object.defineProperty(input,'snapshot',{get(){throw Error('Unlicensed read')}});
  const t=await prepare(input,mode,opt);
  assert.equal(t.mode,mode);
  assert(t.ids.length<=160&&t.cost<=48&&t.history.length<=12);
  assert.deepEqual(t.ids,prompt(t.formatted,t.history).tokens);
  return t;
};
const questions=[
  ['What’s my name?','name','Mia','Your name is Mia.'],
  ['Where do I live?','city','Perth','You live in Perth.'],
  ['What do I like?','hobby','painting','You like painting.']
];
const draft=text=>({status:'ok',text,tokens:[]});
const raw=draft('Mia lives in Tokyo.');
for(const [q,r,v,expected] of questions){
  for(const m of 'ABCD'){
    const t=await request(q,[profile],m);
    if('AB'.includes(m)){assert.equal(t.value,null);continue}
    assert.equal(t.value,v);
    assert.equal(t.evidence[0].subject,'You');
    assert.equal(t.evidence[0].relation,r);
    assert.equal(t.evidence[0].source,'visible');
    assert.equal(t.formatted,expected+'\n'+q);
    const a=await finish(t,raw,w.snapshot());
    assert.equal(a.checked,expected);
    assert.equal(a.origin,'Checked from evidence');
    assert.equal((await finish(t,draft(expected),w.snapshot())).origin,'Verified writer');
    assert.equal((await finish(t,draft(expected.replace('.','?')),w.snapshot())).origin,'Checked from evidence');
  }
}
assert.equal(writes,0);
assert.deepEqual(w.entries(),[]);
for(const q of ['My name is Mia?','Don’t save this. My name is Mia.',"I'm tired.",'If I live in Paris.', 'I might live in Oslo.',
  'I used to live in Kyoto.', 'I never lived in Bergen.', 'I don’t like painting.', '“I live in Auckland.”','You live in Tokyo.']){
  assert.equal(w.preview(q).items.length,0,q);
  w.reject();
}
const old=w.preview(profile);
const p=w.preview(profile,2);
assert.equal(p.items.length,3);
assert(p.items.every(i=>i.subject==='You'&&profile.includes(i.span)&&i.approved===false));
assert.equal((await request('What is my name?')).status,'clarify');
await assert.rejects(w.commit([0],old.revision),/Stale/);
await w.commit([0,1,2],p.revision);
await w.commit([0,1,2],p.revision);
assert.equal(writes,1);
assert.equal(saved.schema,'recall-six-two/1');
assert(!JSON.stringify(saved.meta).includes('Mia'));
assert(saved.grid.labels.some(([s,r])=>s==='You'&&r==='name'));
const tampered=clone(saved);
tampered.grid.records[0][3]='forged';
await assert.rejects(workspace({initial:tampered}));
await assert.rejects(workspace({initial:{...saved,schema:'recall-six/1'}}));
w=await workspace({...persist,initial:saved});
for(const [q,rel,v] of questions){
  for(const m of 'ABCD'){
    const t=await request(q,[],m);
    if('AC'.includes(m)){assert.equal(t.value,null);continue}
    assert.equal(t.value,v);
    assert.equal(t.evidence[0].source,'cell');
    assert.equal(t.evidence[0].relation,rel);
    assert.equal(t.evidence[0].revision,1);
    assert(t.evidence[0].rank>0);
    assert.equal((await request(q,[],m,w.snapshot(),{missing:true})).value,null);
  }
}
assert.equal((await request('Where do I live?',['Actually I live in Rome.'])).status,'clarify');
assert.equal((await request('Where do I live?',["I don't live in Perth."])).status,'clarify');
const oldCity=await request('Where do I live?');
const correction=w.preview('Actually, I live in Hobart.');
assert.equal(correction.items[0].kind,'correction');
assert.equal(correction.items[0].current,'Perth');
refused=true;
await assert.rejects(w.commit([0],correction.revision),/Quota/);
assert.equal((await finish(oldCity,raw,w.snapshot())).stale,true);
assert(!JSON.stringify(saved).includes('Hobart'));
refused=false;
await w.commit([0],correction.revision);
assert(!JSON.stringify(saved).includes('Perth'));
assert.equal((await request('Where do I live?')).value,'Hobart');
assert.equal((await finish(oldCity,raw,w.snapshot())).stale,true);
await proposal(w,people,3);
await proposal(w,'I am friends with Nora. I have a dog. I work as a cook. I play the piano.',4);
for(const [q,value] of [['Who is my friend?','Nora'],['Which animal do I own?','dog'],['What do I do for work?','cook'],['Which instrument do I play?','piano']]){
  assert.equal((await request(q)).value,value,q);
}
assert.equal((await request('Where does my friend live?',[],'B')).value,null);
assert.deepEqual((await request('Where does my friend live?')).evidence.map(r=>r.value),['Nora','Cairns']);
const follow=['Where does Nora live?','What about Owen?'];
for(const m of 'BD'){
  assert.equal((await request(follow[1],[follow[0]],m)).value,'Darwin');
  assert.equal((await request('And me?',follow,m)).value,'Hobart');
  assert.equal((await request('Where do they live?',follow,m)).value,'Darwin');
  assert.equal((await request('Where do they live?',[],m)).status,'clarify');
}
for(const hist of [[people],['Nora lives in Cairns.','Owen lives in Darwin.']]){
  assert.equal((await request('Where do they live?',hist)).status,'clarify');
  assert.equal((await request('Nora',[...hist,'Where do they live?'])).value,'Cairns');
}
assert.equal((await request('Where do they live?',[people,...follow])).value,'Darwin');
assert.equal((await request('Who borrowed the key?',['Ari lent Bea the key.'])).value,'Bea');
assert.equal((await request('What is the day now?',['It is not Friday but Monday.'])).value,'Monday');
assert.equal((await request('Where does Nora live?',['Gina heard that Nora lives in York.'])).status,'clarify');
assert.equal((await request('What do I like?',['I like rock climbing.'],'C')).value,'rock climbing');
assert.equal((await request('What is my name?',[['Hi','My name is Elise.']],'C')).value,null);
assert.equal((await request('What is my name?',[profile,...Array(14).fill('One more thing.')],'C')).value,null);
for(const q of ['hey','g’day mate','thanks for listening','How are you?']){
  const t=await request(q,[profile]);
  assert.equal(t.status,'creative',q);
  assert.equal(t.cost,0);
  assert.equal(t.formatted,q);
}
const state=w.snapshot(),initial=JSON.stringify(state);
// Destroy every copy but keep the directory and metadata. Recalculate the
// integrity fingerprint so the test exercises lookup, not corruption rejection.
const {pendingKeys,check,...damaged}=clone(state);
const n=damaged.meta.findIndex(r=>r.id===key('You','name'));
damaged.grid.records=damaged.grid.records.filter(([index,m])=>{
  if(m!==n)return true;
  damaged.grid.holes.push(index);return false;
});
const hurt=await workspace({initial:{...damaged,check:fingerprint(damaged)}});
await hurt.sleep();
assert.equal((await request('What is my name?',[],'D',hurt.snapshot())).value,null);
assert.equal(JSON.stringify(w.snapshot()),initial);
console.log('6.2 profiles, two-person continuity, pronouns, denial, isolation, approvals, failed saves, erased cells and stale answers passed.');
if(existsSync(new URL('recall.bin',import.meta.url))){
  const {native}=await import('./native.mjs');
  const model=await native();
  for(const [q,hist] of [['hey',[]],['What is my name?',[]],['Where do I live?',[]],['What do I like?',[]],
    [follow[1],[follow[0]]],['And me?',follow],['Where do they live?',[people]]]){
    const t=await request(q,hist),a=await finish(t,await generate(t,model),w.snapshot());
    assert.equal(a.raw.status,'ok');
    if(t.status==='verified'){
      assert(a.verified);
      assert([sentence(t.evidence.at(-1)),t.value].some(x=>a.checked.toLowerCase().startsWith(x.toLowerCase().replace(/\.$/,''))));
    }
    if(t.status==='clarify')assert.equal(a.verified,false);
    console.log(q,'→',a.raw.text,'|',a.origin,'|',a.checked);
  }
  assert.equal(JSON.stringify(w.snapshot()),initial);
}
await w.forget(key('You','name'));
await w.sleep();
w=await workspace({...persist,initial:saved});
assert.equal((await request('What is my name?')).value,null);
assert.equal((await request('Where do I live?')).value,'Hobart');
await w.clear();
assert.equal(saved,null);
assert.equal(w.entries().length,0);
console.log('Selective forgetting, reload and clear passed.');
