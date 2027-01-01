import assert from 'node:assert/strict';
import {workspace,prepare} from './chat.mjs';
const w=await workspace();
const facts='I live in Verona.';
const direct='Which city is home to me';
for(const input of [direct, direct+'?', 'Which town is home to me', 'Hey, which town is home to me', 'Which place is home to me', 'What town is home to me']){
  for(const opts of [{},{parserOff:true},{rulesOff:true}]){
    const p=w.preview(input,'user',opts);
    assert.equal(p.items.length,0,JSON.stringify(p.items));
    assert.deepEqual(w.snapshot().pendingKeys,[]);
  }
  for(const mode of ['C','D']){
    const t=await prepare({question:input,history:[[facts,'Okay.']],snapshot:w.snapshot()},mode);
    assert.equal(t.value,'Verona',input+' '+mode+' '+t.status);
  }
}
assert.equal(w.preview('Derby is home to me.').items[0].value,'Derby');
assert.equal(w.entries().length,0);
console.log('Question/claim guard, visible retrieval and affirmative inverse statement passed.');
