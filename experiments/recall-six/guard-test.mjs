// Independent, development-only cases added after the first study freeze.
import assert from 'node:assert/strict';
import {workspace,prepare,finish} from './core.mjs';

const w=await workspace();
const a=w.preview('Leo lives in Perth.',1);
const b=w.preview('Leo lives in Hobart.',2);
await assert.rejects(w.commit([0],a.revision),/Stale/);
assert.equal(w.entries().length,0);
await w.commit([0],b.revision);
const history=[['Leo no longer lives in Hobart.', 'Okay.']];
for(const mode of ['B','D']){
  const input={history,question:'Where does Leo live?',snapshot:w.snapshot()};
  const t=await prepare(input,mode);
  const r=await finish(t,{status:'ok',text:'Leo lives in Hobart.'},w.snapshot());
  assert(!r.verified&&!r.value&&!r.formatted.includes('Leo lives in Hobart.'));
}
for(const mode of ['C','D']){
  for(const [question,value] of [
    ['Who borrowed the key from Joy?',null],['Who borrowed the key from Ari?','Bea'],
    ['Who lent the key to Bea?','Ari'],['Who lent the key to Joy?',null],
    ['Who did Joy lend the key to?',null],['Who did Ari lend the key to?','Bea'],
    ['Who did Bea borrow the key from?','Ari'],['Who did Joy borrow the key from?',null]
  ]){
    const t=await prepare({history:[['Ari lent Bea the key.','Sure.']],question,snapshot:w.snapshot()},mode);
    assert.equal(t.value,value,question);
  }
}
console.log('Independent preview nonce, explicit denial and loan role guard tests passed.');
// Post-study regression. This does not replace the original stress score.
for(const report of ['Gina heard that Rene lives in York.', 'I was told that Rene lives in York.', 'According to Gina, Rene lives in York.']){
  const w=await workspace();
  const review=w.preview('Rene lives in Cairo.');
  await w.commit([0],review.revision);
  const input={question:'Where does Rene live?',history:[['Rene lives in Cairo.','Okay.'],[report,'Okay.']],snapshot:w.snapshot()};
  for(const mode of 'BCD'){
    const t=await prepare(input,mode);
    assert.equal(t.status,'clarify');
    assert.equal(t.value,null);
  }
  const proposal=w.preview(report);
  assert.equal(proposal.items[0].kind,'conflict');
  assert.equal(w.entries()[0].value,'Cairo');
}
console.log('Post-study indirect reports ask for clarification.');
