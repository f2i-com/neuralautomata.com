// Development checks. The assertions on routing and source attribution use
// explicit diagnostic drafts. The optional final section uses real ZIPP SIMD.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {workspace,prepare,finish,sentence,TURN_LIMIT} from './chat.mjs';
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
assert.equal(saved.schema,'recall-six-three/1');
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
assert.equal((await request('What is my name?',[profile,...Array(14).fill('One more thing.')],'C')).value,'Mia');
// The extra dialogue is only temporary. A keeps the plain writer path,
// B can use a subject but not a value, and the other two can retrieve
// the earliest in-range user statement without adding extra writer IDs.
const empty=await workspace(),fresh=empty.snapshot();
assert.equal(TURN_LIMIT,64);
const filler=Array.from({length:TURN_LIMIT-1},(_,i)=>[
  'I had another go at it on day '+i+'.','Nora lives in Sydney. My name is June.']);
const first='I’m based in Perth. Nora calls Cairns home.';
const large=[first,...filler];
const returning='Back to Nora, where’s home for her?';
for(const mode of 'ABCD'){
  const t=await request(returning,large,mode,fresh);
  assert.equal(t.readTurns,mode==='A'?0:64);
  assert.equal(t.dropped,large.length-t.history.length);
  assert(t.dropped>0);
  if('AB'.includes(mode)){assert.equal(t.value,null);continue}
  assert.equal(t.value,'Cairns');
  assert.equal(t.evidence[0].sourceTurn,0);
  assert.equal(t.evidence[0].span,'Nora calls Cairns home.');
  assert.equal(t.formatted,'Nora lives in Cairns.\n'+returning);
  assert.deepEqual((await finish(t,draft('Nora lives in Sydney.'),fresh)).checked,'Nora lives in Cairns.');
}
assert.equal((await request(returning,[...large,'Another detour.'],'D',fresh)).value,null);
assert.equal((await request(returning,large,'D',fresh,{historyOff:true})).value,null);
assert.equal((await request('What’s my name?',large,'D',fresh)).value,null);
const distant=await request(returning,['Earlier message.',...large],'C');
assert.equal(distant.evidence[0].sourceTurn,1);
assert.equal((await request('And me?',[first,'Which city is Nora in?',...filler.slice(0,22)],'C')).value,'Perth');
assert.equal((await request('After all that, where do I live?',large,'C')).value,'Perth');
const changed=[first,...filler.slice(0,20),'Nora moved to Darwin.',...filler.slice(20,40)];
assert.equal((await request(returning,changed,'D',fresh)).value,'Darwin');
assert.equal((await request('Where did Nora use to live?',changed,'C')).value,'Cairns');
assert.equal((await request(returning,[...changed,'Nora no longer lives in Darwin.'],'C')).value,null);
assert.equal((await request(returning,[...changed,'Nora lives in Albany.'],'C')).status,'clarify');
assert.equal((await request(returning,[...changed,'Actually, Nora calls Albany home.'],'C')).value,'Albany');
assert.equal((await request('What do I enjoy?',['I love reading.',...filler.slice(0,19),'Actually, I enjoy cycling.'],'C')).value,'cycling');
assert.deepEqual(empty.snapshot(),fresh);

// Role, paraphrase and named-person bindings. The reviewer sees exactly
// the original source, including curly quotes, not the canonical rendering.
const wording=[
  ['People call me Ren.','What name do I go by?','Ren'],
  ['I’ve relocated to Adelaide.','What city did I say I was based in?','Adelaide'],
  ['In my spare time, I enjoy archery.','What do I get up to in my spare time?','archery'],
  ['I earn a living as a nurse.','What’s my line of work?','nurse'],
  ['I keep a rabbit.','Which animal belongs to me?','rabbit'],
  ['I practise the cello.','What instrument do I practise?','cello'],
  ['I have a friend called Owen.','Who is a friend of mine?','Owen'],
  ['Owen is employed as a teacher.','How does Owen earn a living?','teacher'],
  ['Carmen has settled in Oslo.','Where has Carmen settled?','Oslo'],
  ['Nadia is friends with Owen.','What is the name of Nadia’s friend?','Owen']
];
for(const [span,q,v] of wording){
  const t=await request(q,[span],'C');
  assert.equal(t.value,v,span);
  const proposal=empty.preview(span);
  assert.equal(proposal.items.length,1,span);
  assert.equal(proposal.items[0].span,span);
  assert.equal(proposal.items[0].value,v,span);
  empty.reject();
}
for(const s of [
  'Never store this. People call me Em.','Nora calls Cairns home?', 'Would Nora call Hobart home?',
  'If I relocated to Adelaide.', 'I’m visiting Leeds.', 'I’m from Rome.', 'I don’t keep a rabbit.',
  'I might get a dog.', 'I’m hoping to relocate to Paris.', 'I look after a cat.', 'I’m learning the piano.'
]){
  assert.equal(empty.preview(s).items.length,0,s);
  empty.reject();
}
assert.deepEqual(empty.snapshot(),fresh);
await proposal(empty,wording.map(([s])=>s).join(' '));
for(const [,q,v] of wording){
  assert.equal((await request(q,[],'B',empty.snapshot())).value,v,q);
  assert.equal((await request(q,[],'C')).value,null,q);
}
const chain='What does Nadia’s friend do for a living?';
assert.equal((await request(chain,[],'B',empty.snapshot())).value,null);
assert.deepEqual((await request(chain,[],'D',empty.snapshot())).evidence.map(e=>e.value),['Owen','teacher']);

// Recaps distinguish an earlier interest from the latest topic and never
// convert the assistant's output into a fact about the user.
const start='I’ve been getting into photography.',end='Can we switch to music?';
const past=[start,...filler.slice(0,20),end,['OK.','We were talking about cooking.']];
for(const [q,value,span] of [
  ['What was that first topic?','photography',start],
  ['What did I mention before that?','photography',start],
  ['What were we talking about?','music',end]
]){
  const t=await request(q,past,'C');
  assert.equal(t.formatted,span+'\n'+q);
  assert.equal(t.value,value);
  assert.equal((await finish(t,draft('We were talking about '+value+'.'))).origin,'Verified writer');
  assert.equal((await finish(t,draft('We were talking about cooking.'))).checked,'You mentioned '+value+'.');
  assert.equal((await request(q,past,'B')).value,null);
  assert.equal((await request(q,[],'C')).value,null);
}
assert.equal((await request('I listen to music on the bus.',past,'C')).status,'creative');
assert.equal((await request('What were we talking about?',[['Okay.','I like sailing.']],'D',fresh)).status,'unknown');
console.log('64-turn limit, original spans, topic switch, corrections, consent and ten wording pairs passed.');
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
console.log('6.3 profiles, two-person continuity, pronouns, denial, isolation, approvals, failed saves, erased cells and stale answers passed.');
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
