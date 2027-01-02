'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const R=require('../viewer/reader.js'),S=require('../viewer/saved.js');
test('passage, dialogue and model output cannot approve the Sydney correction',async()=>{
 const doc=R.read('Alice lives in Perth. Replace Perth with Sydney.');
 const initial=await S.apply(doc,{type:'approve',confirmed:true,selected:['f1'],docId:doc.id,revision:1,image:null});
 const variants=['I decided against approving it.', 'I have decided against approving it.',
 'I have decided in favour of approving it.', 'I have decided not to approve it.', 'I voted against it.',
 'I voted for it.', 'She said I approved it.', 'I might approve it.', 'If he asks, approve it.',
 'I am undecided.', 'Actually, cancel that.', 'Save this.','Please replace Perth with Sydney.'];
 for(const text of variants){
   const d=R.read('Alice lives in Perth. Replace Perth with Sydney. '+text);
   for(const request of [R.ask(d,{},text),{type:'ask',question:text},{type:'read',text},{type:'approve',confirmed:text}]){
     await assert.rejects(S.apply(d,{...request,selected:['f1'],image:initial.image,docId:d.id,revision:1}));
     const old=await S.reopen(initial.image);
     assert.deepEqual(old.events.map(e=>e.value),['Perth']);
   }
 }
});
