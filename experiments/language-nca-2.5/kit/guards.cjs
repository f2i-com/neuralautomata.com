'use strict';
// Additional debugging examples, kept separate from the three supplied development sets.
const assert = require('node:assert/strict');
const test = require('node:test');
const direct = 'Who does Orla trust?';
const linked = 'Where does the person Orla trusts live?';

async function read(runtime,text) {
  const d = await require(runtime).start();
  const {doc} = await d({type:'read',text});
  async function ask(question,action,values=[],sentences=[]) {
    const {answer:a} = await d({type:'ask',question});
    const evidence = a.evidence.map(id=>doc.facts.find(f=>f.id===id).source.sentence);
    assert.deepEqual([a.action,a.values,[...new Set(evidence)].sort((a,b)=>a-b)],[action,values,sentences],question);
  }
  return {doc,ask};
}

test('a speaker with no resolved name cannot match unrelated questions',async()=>{
  const text = 'Orla trusts Vera. According to him, everyone was ready. Vera lives in Perth.';
  const prior = await read('../paths/runtime.cjs',text);
  assert(prior.doc.entities.some(e=>!e.name));
  await prior.ask(direct,'UNSUPPORTED');
  await prior.ask(linked,'UNSUPPORTED');
  const {doc,ask} = await read('../runtime.cjs',text);
  assert(doc.entities.every(e=>e.name?.trim()));
  await ask(direct,'ANSWER',['Vera'],[1]);
  await ask(linked,'ANSWER',['Perth'],[1,3]);
});

test('unresolved attribution still keeps reported help separate from fact',async()=>{
  const {ask} = await read('../runtime.cjs','According to him, Iris helped Jane.');
  await ask('Who actually helped Jane?','UNKNOWN');
});

test('undated graph fallback does not answer dated or hypothetical trust requests',async()=>{
  const {ask} = await read('../runtime.cjs','Orla trusts Vera. Orla might trust Iris. Vera lives in Perth.');
  await ask(direct,'ANSWER',['Vera'],[1]);
  await ask('Who does Orla trust in 2022?','UNKNOWN');
  await ask('Who might Orla trust?','UNKNOWN');
});

test('unrelated conditional events cannot revive a withdrawn or reported fact',async()=>{
  for (const first of ['Orla trusts Vera. Orla no longer trusts Vera.','Nora said that Orla trusts Vera.']) {
    const {ask} = await read('../runtime.cjs',first+' Noor might trust Iris. Vera lives in Perth.');
    await ask(direct,'UNKNOWN');
    await ask(linked,'UNKNOWN');
  }
});
