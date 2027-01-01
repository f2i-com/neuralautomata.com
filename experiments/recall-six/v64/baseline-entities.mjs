// The 6.3 failure is an explicit comparison fixture, never an expected 6.4 result.
import assert from 'node:assert/strict';
import {workspace,prepare,finish} from '../v63/chat.mjs';
import {claims,personName} from '../v63/memory.mjs';
import {extract} from '../../recall-conversation/prose/read.mjs';
const rows=[
  ['Will lives in Hobart.', 'Will',null,'6.3 inadmissible, 6.2 personName and prose forbidden'],
  ['Will Smith lives in Hobart.','Will Smith',null,'6.3 inadmissible, 6.2 personName and prose forbidden'],
  ['May lives in Perth.','May',null,'prose forbidden'],
  ['Bill lives in Darwin.','Bill','Darwin','accepted']
];
for(const [span,name,want,reason] of rows) {
  const preview=(await workspace()).preview(span);
  console.log(JSON.stringify({span,reason,personName:personName(name),prose:extract(span).proposals.map(p=>p.value),claims:claims(span).map(p=>p.value),preview:preview.items.map(p=>p.value)}));
  assert.equal(preview.items[0]?.value??null,want);
}
assert.equal((await workspace()).preview('My name is Will.').items.length,0);
for(const text of ['Will lives in Hobart. Bill lives in Darwin.','Bill lives in Darwin. Will lives in Hobart.','May lives in Perth.','Will Smith lives in Hobart.']){
  for(const mode of 'CD')for(const name of text.includes('Bill')?['Will','Bill']:[text.split(' lives')[0]]){
    const w=await workspace(),question='Where does '+name+' live?';
    const t=await prepare({history:[[text,'Okay.']],question,snapshot:w.snapshot()},mode);
    const a=await finish(t,{status:'ok',tokens:[],text:'Will lives in Hobart.'},w.snapshot());
    console.log(JSON.stringify({text,question,mode,anchor:t.plan.anchor,status:t.status,reason:t.reason,checkedDiagnostic:a.checked}));
    assert.equal(t.value,name==='Bill'?'Darwin':null);
    if(text.includes('Bill')){
      const follow='And '+name+'?';
      const prior=[[text,'Okay.'],['Where does Bill live?','Okay.']];
      const s=await prepare({history:prior,question:follow,snapshot:w.snapshot()},mode);
      console.log(JSON.stringify({text,question:follow,mode,anchor:s.plan.anchor,status:s.status,reason:s.reason}));
      assert.equal(s.plan.anchor,name);
      assert.equal(s.value,name==='Bill'?'Darwin':null);
    }
  }
}
