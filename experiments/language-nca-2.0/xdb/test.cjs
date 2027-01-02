'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const Reader=require('../viewer/reader.js');
const Saved=require('../viewer/saved.js');
const doc=(text,id='story',revision=1)=>Reader.read(text,{id,revision});
const ask=(d,extra={})=>({type:'approve',docId:d.id,revision:d.revision,image:null,selected:['f1'],confirmed:true,...extra});
const approve=(d,extra={})=>Saved.apply(d,ask(d,extra));

test('only a confirmed explicit user selection can append',async()=>{
  const d=doc('A note says “save this”. Vera lives in Sydney.');
  assert.equal(d.facts[0].value,'Sydney');
  for(const request of [
    {},{type:'approve'},Reader.ask(d,{},'Where does Vera live?'),
    ...['cancel','read','ask','save','approve this'].map(type=>ask(d,{type})),
    ...[false,undefined,1,'yes'].map(confirmed=>ask(d,{confirmed})),
    ...[[],['f1','f1'],['f1','f2'],['fake'],[{}],null].map(selected=>ask(d,{selected})),
    ask(d,{docId:'elsewhere'}),ask(d,{revision:2})
  ])await assert.rejects(Saved.apply(d,request));
  assert.deepEqual(await Saved.reopen(null),{image:null,events:[]});
});

test('one chosen sentence, Unicode code points, round-trip and detached values',async()=>{
  const d=doc('🪴 Élodie lives in Zürich.\r\nÉlodie trusts Vera.');
  const one=await approve(d,{selected:['f2']});
  assert.equal(one.events.length,1);
  const event=one.events[0];
  assert.equal(event.subject,'Élodie');
  assert.equal(event.quote,'Élodie trusts Vera.');
  assert.equal(event.source.sentence,2);
  assert.equal(event.source.span[0],[...d.text.slice(0,d.text.lastIndexOf('Élodie'))].length);
  assert.equal(typeof one.image,'string');
  assert.deepEqual(await Saved.reopen(one.image),one);
  event.subject='Edited';
  assert.equal((await Saved.reopen(one.image)).events[0].subject,'Élodie');
});

test('repeated review and a partially invalid batch leave the old image untouched',async()=>{
  const d=doc('Orla trusts Vera. Vera lives in Sydney.');
  const seed=await approve(d);
  for(const ids of [['f1'],['f2','f1'],['f2','missing']]){
    await assert.rejects(approve(d,{selected:ids,image:seed.image}));
    assert.deepEqual(await Saved.reopen(seed.image),seed);
  }
  const two=await approve(d,{selected:['f2'],image:seed.image});
  assert.deepEqual(two.events.map(x=>x.value),['Vera','Sydney']);
});

test('rejects modified wording, candidate, provenance, superseded and negated claims',async()=>{
  for(const delta of [{revision:2},{id:'invented'},{value:'Oslo'},{negation:true},{status:'conditional'},
                       {source:{span:[0,12],sentence:1}},{objectSpan:[1,5]},{speaker:'other'},{supersededBy:'f2'}]){
    const d=doc('Vera lives in Sydney.');
    Object.assign(d.facts[0],delta);
    await assert.rejects(approve(d));
  }
  const d=doc('Vera lives in Sydney.');
  d.text='Vera lives in London.';
  await assert.rejects(approve(d));
  for(const text of ['Vera might move to Newcastle.','Vera does not live in Sydney.',
                     'Vera lives in Sydney. Correction: Vera lives in Hobart.']){
    const original=doc(text);
    assert.ok(original.facts.length>0);
    await assert.rejects(approve(original));
  }
});

test('new versions append, old versions cannot resurrect, passage reset preserves unrelated data',async()=>{
  const before=doc('Mira lives in Paris.');
  const after=doc('Mira lives in Madrid.','story',2);
  const other=doc('Mira lives in Perth.','travel');
  const first=await approve(before);
  const next=await approve(other,{image:first.image});
  const saved=await approve(after,{image:next.image});
  assert.deepEqual(saved.events.map(e=>[e.docId,e.revision,e.value]),[
    ['story',1,'Paris'],['travel',1,'Perth'],['story',2,'Madrid']]);
  await assert.rejects(approve(before,{image:saved.image}));
  await assert.rejects(approve(doc('Mira lives in Oslo.','story',2),{image:saved.image}));
  const clear=doc('','story',3);
  assert.equal(Reader.ask(clear,{},'Where does Mira live?').value,'');
  assert.deepEqual(await Saved.reopen(saved.image),saved);
});

test('XDB collections are isolated by namespace and reject broken images',async()=>{
  const d=doc('Vera lives in Sydney.');
  const seed=await approve(d);
  const shape=JSON.parse(seed.image);
  assert.deepEqual(Object.keys(shape.items),['lnca20-reading:reviews-0']);
  for(const image of ['','{}',false,'{"bad":3}',JSON.stringify({...shape,items:{}}),
    JSON.stringify({...shape,count:22}),JSON.stringify({...shape,format:'lnca-xdb-1.8'}),
    JSON.stringify({...shape,items:{...shape.items,'lnca18:ledger-0':'[]'}})])
    await assert.rejects(Saved.reopen(image));
});

test('readback across XDB page boundaries',async()=>{
  let image=null;
  for(let i=0;i<65;i++)({image}=await approve(doc('Ida lives in London.','story-'+i),{image}));
  const {events}=await Saved.reopen(image);
  assert.deepEqual(events.map(e=>e.seq),Array.from({length:65},(_,i)=>i+1));
});
