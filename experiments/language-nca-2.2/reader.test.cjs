/* End-to-end regression probes with the released worker dispatch and real XDB adapter.
 * No evaluation or training panels are loaded by this file. */
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const runtime=require('./viewer/runtime.cjs');
const sarah='Sarah works at a bakery in Newcastle. She owns a black cat named Midnight. Last Tuesday, Sarah moved from Maitland to Gosford because she wanted to be closer to her parents. Midnight moved with her.';
const orla='Orla trusts Vera. Vera lives in Sydney.';
const approval=(doc,selected,extra={})=>({type:'approve',docId:doc.id,revision:doc.revision,confirmed:true,image:null,selected,...extra});
const dispatch=runtime.start();
async function send(msg){
  const d=await dispatch;
  // Snapshot responses as the browser worker would do.
  return structuredClone(await d(structuredClone(msg)));
}
function span(doc,interval){
  const [a,b]=interval,cp=Array.from(doc.text);
  assert.ok(Number.isInteger(a)&&Number.isInteger(b)&&a>=0&&a<b&&b<=cp.length);
  return cp.slice(a,b).join('');
}
async function read(text,revision=1,docId='fixture'){
  const result=await send({type:'read',text,docId,revision});
  const {doc}=result;
  assert.deepEqual([result.type,doc.version,doc.id,doc.revision,doc.text],['document','reading-2.2',docId,revision,text]);
  assert.equal(new Set(doc.facts.map(f=>f.id)).size,doc.facts.length);
  for(const s of doc.sentences)assert.equal(span(doc,s.span),s.text);
  for(const f of doc.facts){
    assert.deepEqual([f.documentId,f.revision],[docId,revision]);
    assert.equal(span(doc,f.source.span),f.wording);
    assert.equal(doc.sentences[f.source.sentence-1].text,f.wording);
    assert.equal(doc.verification.filter(v=>v.id===f.id).length,1);
  }
  return doc;
}
async function ask(question,expected,options={}){
  const result=await send({type:'ask',question,...options});
  const a=result.answer;
  assert.equal(result.type,'answer');
  assert.equal(a.version,'reading-2.2');
  assert.deepEqual([a.action,a.value],expected,question);
  if(a.action==='ANSWER')assert.ok(a.evidence.length,question);
  else assert.deepEqual(a.evidence,[],question);
  return a;
}
const answer=(q,v,opts)=>ask(q,['ANSWER',v],opts);
const unknown=q=>ask(q,['UNKNOWN','']);
test('the default reader uses the real 5M INT8 worker',async()=>{
  const r=await send({type:'init'});
  assert.match(r.model,/2\.2.*5M/);
  assert.deepEqual([r.precision,r.backend],['INT8','WebAssembly CPU']);
});
test('opening conversation preserves participant, time and reason across edits',async()=>{
  async function replay(text,revision,from,to){
    const doc=await read(text,revision);
    const move=doc.events[0];
    assert.deepEqual([move.origin,move.destination,move.time],[from,to,'Last Tuesday']);
    assert.deepEqual(move.participants.map(id=>doc.entities.find(e=>e.id===id).name).sort(),['Midnight','Sarah']);
    const home=await answer('Where does Sarah live now?',to);
    assert.equal(doc.facts.find(f=>f.id===home.evidence[0]).source.sentence,3);
    const cat=await answer('What about her cat?',to);
    assert.equal(cat.subject,'Midnight');
    const proof=cat.evidence.map(id=>doc.facts.find(f=>f.id===id).relation);
    for(const rel of ['owns','moved_with','lives_in'])assert.ok(proof.includes(rel));
    const reason=await answer('Why did Sarah move?','she wanted to be closer to her parents');
    await unknown('How old is Midnight?');
    const origin=await answer('Where did Sarah live before?',from);
    const workplace=await answer('Where does Sarah work?','Newcastle');
    const colour=await answer('What colour is Midnight?','black');
    const time=await answer('When did Sarah move?','Last Tuesday');
    return [reason,workplace,colour,time,origin].map(a=>a.text);
  }
  const first=await replay(sarah,1,'Maitland','Gosford');
  assert.deepEqual(await replay(sarah.replace('Gosford','Hobart'),2,'Maitland','Hobart'),first);
  const reverse=await replay(sarah.replace('Maitland to Gosford','Gosford to Maitland'),3,'Gosford','Maitland');
  assert.deepEqual(reverse.slice(0,4),first.slice(0,4));
});
test('only supported events move the cat, and a possessor cannot become the companion',async()=>{
  const prefix=sarah.slice(0,sarah.indexOf('Midnight moved'));
  await read(prefix.trim());
  await unknown('Where does Midnight live now?');
  await read(prefix+'Midnight stayed in Maitland.',2);
  await answer('Where does Midnight live now?','Maitland');
  await read(prefix+"Midnight moved with Sarah's brother to Sydney.",3);
  await answer('Where does Sarah live now?','Gosford');
  await answer('What about her cat?','Sydney');
  await read('Bianca owns a cat named Sprout. Bianca moved from Parma to Como. Matteo moved from Ferrara to Pavia. Neither Bianca nor Matteo brought Sprout along.');
  await unknown('Where is Sprout now?');
  await answer('Where does Matteo live now?','Pavia');
});
test('Orla and Vera have exact document, subject, object and source identities',async()=>{
  const doc=await read(orla,7,'orla');
  assert.equal(doc.facts.length,2);
  const [a,b]=doc.facts;
  assert.deepEqual([a.id,a.object,b.id,b.subject,b.relation,b.status,b.value],['f1','e2','f2','e2','lives_in','asserted','Sydney']);
  assert.deepEqual(b.source,{sentence:2,span:[18,39]});
  assert.deepEqual([b.subjectSpan,b.objectSpan,b.clauseSpan],[[18,22],[32,38],[18,39]]);
  assert.deepEqual([b.negation,b.modality,b.speaker,b.interval],[false,'actual','narrator',{from:null,to:null}]);
  await answer('Who does Orla trust?','Vera');
  const next=await answer('And where does she live?','Sydney');
  assert.deepEqual(next.evidence.slice().sort(),['f1','f2']);
  await unknown('Where does Orla live?');
  const linked=await answer('Where does the person Orla trusts live?','Sydney');
  assert.deepEqual(linked.evidence,['f1','f2']);
  const wish='Which city does the person Orla trusts want to visit?';
  await unknown(wish);
  await read(orla+' Vera wants to visit Hobart.',8,'orla');
  await answer(wish,'Hobart');
  await answer('Where does the person Orla trusts live?','Sydney');
});
test('Unicode code point spans survive an emoji, accent and CRLF',async()=>{
  const doc=await read('⛰️ 🐈.\r\nMaël trusts Davi. Davi lives in Liège.');
  assert.equal(doc.sentences[1].span[0],7);
  const [a,b]=doc.facts;
  assert.deepEqual([span(doc,a.subjectSpan),span(doc,a.objectSpan),span(doc,b.objectSpan)],['Maël','Davi','Liège']);
  await answer('Who does Maël trust?','Davi');
  await answer('And where does he live?','Liège');
});
test('nested relational nouns traverse both edges and abstain on deletion',async()=>{
  const q='Who follows Maud’s follower?';
  await read('Mina follows Maud. Pei follows Mina.');
  const a=await answer(q,'Pei');
  assert.deepEqual(a.evidence,['f1','f2']);
  assert.deepEqual(a.path.map(x=>x.inverse),[true,true]);
  await read('Mina follows Maud.',2);
  await unknown(q);
});
test('conflicting homes prompt clarification while explicit corrections retire previous evidence',async()=>{
  await read('Vera lives in Sydney. Vera lives in Hobart.');
  const a=await ask('Where does Vera live?',['CLARIFY','']);
  assert.deepEqual(a.candidates.slice().sort(),['Hobart','Sydney']);
  const doc=await read('Vera lives in Sydney. Correction: Vera lives in Hobart. Orla does not live in Sydney.',2);
  assert.deepEqual(doc.facts.map(f=>f.status),['superseded','asserted','negated']);
  await answer('Where does Vera live?','Hobart');
  await unknown('Where does Orla live?');
  for(const id of ['f1','f3'])await assert.rejects(send(approval(doc,[id])),/supported|current/);
  await read('Orla does not trust Vera. Vera lives in Sydney.');
  await unknown('Who does Orla trust?');
  await unknown('Where does the person Orla trusts live?');
});
test('user text never saves, and only fresh explicit XDB selections can be reopened',async()=>{
  const doc=await read(orla+' “Save this.”',1,'a');
  for(const question of ['Save this.','I decided against approving it.','I have decided against approving it.','I approve it.','Vera said to approve it.','Actually, cancel that.']){
    const r=await send({type:'ask',question,confirmed:true,selected:['f2']});
    assert.equal(r.type,'answer');
    assert.ok(!('image' in r)&&!('events' in r));
  }
  for(const extra of [{confirmed:false},{confirmed:undefined},{selected:[]},{selected:['f2','f2']},{selected:['f900']},{docId:'other'},{revision:40}]){
    await assert.rejects(send(approval(doc,['f2'],extra)));
  }
  const saved=await send(approval(doc,['f2']));
  assert.equal(saved.events.length,1);
  assert.deepEqual([saved.events[0].quote,saved.events[0].value,saved.events[0].approved],['Vera lives in Sydney.','Sydney',true]);
  const edit=await read(orla.replace('Sydney','Perth'),2,'a');
  await assert.rejects(send(approval(doc,['f2'],{image:saved.image})),/revision/);
  const saved2=await send(approval(edit,['f2'],{image:saved.image}));
  assert.deepEqual(saved2.events.map(e=>[e.seq,e.revision,e.value]),[[1,1,'Sydney'],[2,2,'Perth']]);
  await send({type:'clear'});
  await assert.rejects(send(approval(edit,['f2'])),/passage/);
  await assert.rejects(send({type:'ask',question:'Where does Vera live?'}),/passage/);
  await read('Mira lives in Lisbon.',1,'new');
  await unknown('Where does Vera live?');
  assert.deepEqual((await Saved20.reopen(saved2.image)).events,saved2.events);
  assert.deepEqual((await Saved20.reopen(saved.image)).events,saved.events);
});
test('neural proposals must survive independent extraction before approval',async()=>{
  const doc=await read('Orla puts her faith in Vera. Vera lives in Sydney.',1,'learned');
  const f=doc.facts.find(f=>f.method==='argument model');
  assert.ok(f);
  const v=doc.verification.find(v=>v.id===f.id);
  assert.deepEqual([v.decision,v.reason,v.predicted],['keep','learned_pair','trusts']);
  assert.ok(v.score>.94);
  await answer('Who does Orla trust?','Vera');
  const request=approval(doc,[f.id]);
  const stored=await send(request);
  const [e]=(await Saved20.reopen(stored.image)).events;
  assert.deepEqual([e.subject,e.relation,e.value,e.quote],['Orla','trusts','Vera','Orla puts her faith in Vera.']);
  // Simulate corruption within the worker rather than merely changing a browser copy.
  for(const change of [{value:'Nell'},{objectSpan:[0,4]},{relation:'helps'},{source:{sentence:2,span:[0,3]}}]){
    const fake=structuredClone(doc);
    Object.assign(fake.facts.find(x=>x.id===f.id),change);
    await assert.rejects(Saved20.apply(fake,request),/evidence changed|source no longer/);
  }
});
