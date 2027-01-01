// Isolate the reader and checker. No writer, no benchmark credit for diagnostic text.
import assert from 'node:assert/strict';
import {workspace,prepare,finish} from './reader.mjs';
import {key} from '../memory.mjs';
const query=async (question,text=[],mode='D',w,opt={})=>{
  w??=await workspace();
  const input={question,history:text.map(x=>[x,'Okay.'])};
  if('BD'.includes(mode))input.snapshot=w.snapshot();
  else Object.defineProperty(input,'snapshot',{get(){throw Error('Unlicensed read')}});
  return prepare(input,mode,opt);
};
const diagnostic={status:'ok',text:'Nobody lives there.',tokens:[]};
for(const names of [['Will','Bill'],['Will Smith','Bill'],['May','Rose'],['Élodie','D’Arcy']]){
  for(const swap of [false,true])for(const reverse of [false,true]){
    const cities=swap?['Hobart','Darwin']:['Darwin','Hobart'];
    const sentences=names.map((s,i)=>s+' lives in '+cities[i]+'.');
    const message=(reverse?[...sentences].reverse():sentences).join(' ');
    const w=await workspace(),preview=(await workspace()).preview(message);
    assert.equal(preview.items.length,2,'Preview rejected '+message+' before planning. Pending review is isolated.');
    for(const mode of 'CD')for(const [i,s] of names.entries()){
      const t=await query('Where does '+s+' live?',[message],mode,w);
      assert.equal(t.value,cities[i],JSON.stringify({message,s,mode,plan:t.plan,reason:t.reason,status:t.status}));
      const r=t.evidence[0];
      assert.equal(r.sourceTurn,0);
      assert.equal(message.slice(r.start,r.end),sentences[i]);
      const a=await finish(t,diagnostic,w.snapshot());
      assert(a.verified&&a.checked.includes(cities[i])&&a.checked.includes(s.replace('’',"'")));
      assert.equal(a.raw.text,diagnostic.text);
    }
  }
}

const pair='Will lives in Hobart. Bill lives in Darwin.';
for(const negation of ["doesn't","doesn’t","didn't","wouldn’t","couldn't","won't","won’t","doesnt","didnt","wont","can't","cannot","may not"]){
  const rejected='Taylor '+negation+' live in Lisbon.';
  const w=await workspace();
  for(const opts of [{},{parserOff:true},{rulesOff:true}]){
    assert.deepEqual(w.preview(rejected,0,opts).items,[],rejected);
    const t=await query('Where does Taylor live?',['Taylor lives in Leeds.',rejected],'C',w,opts);
    assert.notEqual(t.value,'Lisbon',rejected);
  }
}
const story=[pair,'Bill will move to Perth in May.'];
for(const mode of 'CD'){
  for(const [q,h,expected] of [
    ['Where does Bill live?',story,'Darwin'],
    ['Where does Will live?',story,'Hobart'],
    ['And Will?',[pair,'What’s Bill’s city?'],'Hobart'],
    ['And Bill?',['Will Smith lives in Hobart.','Where does Will Smith live?'],null],
    ['Where is Bill based?',['Will lives in Hobart and Bill lives in Darwin.'],'Darwin'],
    ['What’s MAY’s city?',['May lives in Perth. Rose visits in May.'],'Perth'],
    ['Where does Rose live?',['May lives in Perth. Rose visits in May.'],null],
    ['Where does Will live?',['Will will move in May. The price rose.'],null],
    ['Where does Bill live?',[pair,'Will Bill move to Perth? Bill may move.'],'Darwin'],
    ['Where does Bill live?',[pair,'Bill will live in Rome. Bill may live in Milan.'],'Darwin'],
    ['Where does WiLL live?', ['wIlL lives in Athens.'],'Athens'],
    ['Where does José live?', ['🚲 José lives in Oslo.'],'Oslo'],
    ['What is my name?',['My name is Will. Will lives in Darwin.'],'Will'],
    ['Where do I live?',['My name is Will. Will lives in Darwin.'],null],
    ['Where does Will live?',['My name is Will. Will lives in Darwin.'],'Darwin'],
    ['Any chance you remember where I live?',[],null],
    ['Where does Élodie live?',['E\u0301lodie lives in Bergen.'],'Bergen']
  ]){
    const t=await query(q,h,mode);
    assert.equal(t.value,expected,JSON.stringify({q,h,mode,status:t.status,reason:t.reason,plan:t.plan,evidence:t.evidence}));
  }
}
const homonyms='Alex Kim lives in Perth. Alex Anders lives in Bari.';
for(const q of ['Where do they live?','Where does Alex live?']){
  const t=await query(q,[homonyms]);
  assert.equal(t.status,'clarify');
  assert.match(t.reason,/Alex Kim.*Alex Anders/);
  assert.equal((await query('Alex Kim',[homonyms,q])).value,'Perth');
  assert.equal((await query('Alex Anders',[homonyms,q])).value,'Bari');
  assert.equal((await query('Alex Kim',[])).value,null);
}
const w=await workspace();
for(const bad of ['Will will move in May. The price rose.', 'Will Bill move to Perth? Bill may move.',
    'My name is Will. Don’t save it.', 'If Will lives in Rome.', 'Will may live in Paris.',
    'Will will live in Perth.', 'Bill will move to Perth in May.', 'Bill does not live in Malta.',
    'Will says Bill lives in Rome.', 'Will might live in Rome.', 'Will lived in Rome.', '“Will lives in Perth.”']){
  assert.equal(w.preview(bad).items.length,0,bad);
  assert.deepEqual(w.snapshot().pendingKeys,[]);
}
assert.throws(()=>w.preview(pair,'assistant'),/user/);
const noQuote='🌸 Will lives in Hobart. E\u0301lodie lives in Malmö.';
const unicode=w.preview(noQuote);
assert.equal(unicode.items.length,2);
for(const item of unicode.items){
  const {personSpan:p,valueSpan:v}=item;
  assert.equal(noQuote.slice(p.start,p.end),item.displayName);
  assert.equal(noQuote.slice(v.start,v.end),item.value);
}
const first=w.preview(pair);
assert.equal((await query('Where does Will live?',[pair],'D',w)).status,'clarify');
await w.commit([0],first.revision);
await assert.rejects(w.commit([0],first.revision),/Stale/);
for(const mode of 'ABCD'){
  assert.equal((await query('Where does Will live?',[],mode,w)).value,'BD'.includes(mode)?'Hobart':null);
  assert.equal((await query('Where does Bill live?',[],mode,w)).value,null);
}
const store=async source=>{
  const p=w.preview(source);
  assert.equal(p.items.length,1);
  await w.commit([0],p.revision);
};
await store('Bill lives in Darwin.');
await store('Actually, Will lives in Cairns.');
await store('I live in York.');
for(const mode of 'BD'){
  assert.equal((await query('Where does Will live?',[],mode,w)).value,'Cairns');
  assert.equal((await query('Where does Bill live?',[],mode,w)).value,'Darwin');
}
for(const mode of 'ABCD'){
  const t=await query('Any chance you remember where I live?',[],mode,w);
  assert.equal(t.value,'BD'.includes(mode)?'York':null);
  if('BD'.includes(mode))assert.equal(t.parser.via,'learned');
}
await w.forget(key('Will','city'));
const {pendingKeys,...snapshot}=w.snapshot();
const restored=await workspace({initial:snapshot});
assert.equal((await query('Where does Will live?',[],'D',restored)).value,null);
assert.equal((await query('Where does Bill live?',[],'D',restored)).value,'Darwin');
console.log('Entity, source-span, modality, ambiguity, approval, correction, forgetting and profile checks passed.');
await import('./memory-check.mjs');
