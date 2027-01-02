'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {start}=require('../book/runtime.cjs');
test('Three fitted antecedent models agree with held PyTorch logits',()=>{
 const first=AntecedentWeights;
 try{
  for(const seed of [11,23,47]){
   const {checks}=require('../results/fit-'+seed+'.json');
   if(seed!==11)require('../results/antecedent-'+seed+'.js');
   for(const {x,z} of checks){
    const outputs=Characters26.predict(x,AntecedentWeights).logits;
    z.forEach((v,i)=>assert(Math.abs(v-outputs[i])<.0001));
   }
  }
 }finally{globalThis.AntecedentWeights=first}
});
test('Title, nickname and a conversational pronoun do not unite two people with the same surname',async()=>{
 const {dispatch:d}=await start();
 const text='Chapter 1\n\nDr. Mira Vale owns the lighthouse. Her friends call her Pip.\n\nChapter 2\n\nPip trusts Leo Park. Leo Park lives in Hobart.\n\nChapter 3\n\nSam Vale arrived. He lives in Perth.';
 const {bookId,revision}=await d({type:'importBook',text,title:'Lighthouse'});
 const ask=(question,limit=3,session='one')=>d({type:'askBook',question,limit,revision,bookId,session});
 const c=await d({type:'characters',bookId,revision,limit:2});
 assert.deepEqual(c.people.map(p=>p.name),['Mira Vale','Leo Park']);
 assert.deepEqual(c.people[0].aliases,['Pip']);
 assert.deepEqual((await ask('Who is Pip?')).values,['Mira Vale']);
 assert.deepEqual((await ask('Who does Dr. Vale trust?')).values,['Leo Park']);
 assert.deepEqual((await ask('Where does he live?')).values,['Hobart']);
 assert.notEqual((await ask('Where does he live?',3,'two')).action,'ANSWER');
 assert.deepEqual((await ask('Where does the person Pip trusts live?')).values,['Hobart']);
 assert.equal((await ask('Where does Vale live?')).action,'CLARIFY');
 assert.deepEqual((await ask('Who lives in Perth?')).values,['Sam Vale']);
 assert.deepEqual((await ask('Who owns the lighthouse?')).values,['Mira Vale']);
 assert.equal((await ask('Who does Pip trust?',1)).action,'UNKNOWN');
});
