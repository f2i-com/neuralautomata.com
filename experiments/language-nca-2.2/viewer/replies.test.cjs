/* These are synthetic unit fixtures for the renderer. They bypass inference. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {render}=require('./replies.js');
const R=require('./reader.js');

function fixture(text,paths){
  const doc=R.read(text);
  const groups=paths.map(path=>path.map(i=>{
    const f=doc.facts[Math.abs(i)-1];
    assert(f,'Missing fixture fact '+i);
    return {id:f.id,subject:f.subjectName,relation:f.relation,value:f.value,source:f.source,inverse:i<0};
  }));
  const start=groups[0][0],last=groups[0].at(-1);
  const a={
    action:'ANSWER',reason:'supported',
    route:{start:start.inverse?start.value:start.subject,steps:groups[0].map(h=>({inverse:h.inverse,relation:h.relation}))},
    paths:groups,evidence:[...new Set(groups.flat().map(h=>h.id))],relation:last.relation,
    values:[...new Set(groups.map(p=>p.at(-1)).map(h=>h.inverse?h.subject:h.value))]
  };
  return {doc,a};
}
const sample='Finn trusts Luca. Mina trusts Luca. Luca trusts Nell. Nell lives in Lyon.';
test('active wording preserves the source direction during reverse traversal',()=>{
  const {doc,a}=fixture(sample,[[-1],[-2]]);
  const answer=render(doc,a);
  assert.equal(answer,a);
  assert.equal(a.text,'Finn and Mina both trust Luca.');
  assert.equal(a.validated,a.raw);
  assert.equal(a.quote,'Finn trusts Luca. Mina trusts Luca.');
  assert.deepEqual(a.evidence,['f1','f2']);
});
test('nested conversation explains both links and retains a short template and exact source',()=>{
  const {doc,a}=fixture(sample,[[1,3]]);
  render(doc,a);
  assert.equal(a.raw,'Nell. Finn trusts Luca, and Luca trusts Nell.');
  assert.equal(a.template,'Luca trusts Nell.');
  assert.equal(a.quote,'Finn trusts Luca. Luca trusts Nell.');
  assert.equal(render(doc,a,'quote').text,a.quote);
  assert.equal(render(doc,a,'template').text,a.template);
});
test('paths sharing the same start keep their subject and object pairs distinct',()=>{
  const {doc,a}=fixture('Hugo trusts Lise. Zoë trusts Lise. Hugo lives in Lisbon. Zoë lives in London.',[[-1,3],[-2,4]]);
  render(doc,a);
  assert.equal(a.template,'Hugo lives in Lisbon, and Zoë lives in London.');
  assert.match(a.text,/Hugo and Zoë both trust Lise/);
  assert.doesNotMatch(a.text,/Hugo lives in London/);
});
test('multiple paths to the same endpoint are retained',()=>{
  const {doc,a}=fixture('Ari helps Mo. Ari helps Nic. Mo trusts Pia. Nic trusts Pia.',[[1,3],[2,4]]);
  render(doc,a);
  assert.equal(a.text,'Mo and Nic both trust Pia. Ari helps Mo and Nic.');
  assert.deepEqual(a.values,['Pia']);
  assert.equal(a.quote,doc.text);
});
test('prior-turn evidence is cited without becoming a new answer',()=>{
  const {doc,a}=fixture(sample,[[4]]);
  a.evidence.push('f3','f3');
  render(doc,a);
  assert.equal(a.text,'Nell lives in Lyon.');
  assert.equal(a.quote,'Luca trusts Nell. Nell lives in Lyon.');
});
test('exact source quote retains Unicode code points',()=>{
  const {doc,a}=fixture('🦊 Éva helps Luke. Luke trusts Léa.',[[2]]);
  assert.equal(render(doc,a,'quote').text,'Luke trusts Léa.');
});
test('possession, status and temporary stays retain their actual meaning',()=>{
  const {doc,a}=fixture('Midnight stayed in Maitland.',[[1]]);
  assert.equal(render(doc,a).text,'Midnight stayed in Maitland.');
  const p=fixture('Luca might move to Pisa.',[[1]]);
  assert.equal(render(p.doc,p.a).text,'Luca might move to Pisa.');
});
test('unverified outputs are blocked even in quote mode',()=>{
  for(const mutate of [
    a=>a.values=['Luca'],
    a=>a.paths[0][1].subject='Finn',
    a=>a.evidence=[],
    a=>a.paths[0][1].source={span:[1,2]},
    (a,d)=>d.facts[2].negation=true,
    (a,d)=>d.facts[2].supersededBy='f4',
    (a,d)=>d.text=d.text.replace('Luca trusts Nell','Luca trusts Fern'),
    a=>a.revision=99,
    a=>a.documentId='other'
  ]){
    const {doc,a}=fixture(sample,[[1,3]]);
    mutate(a,doc);
    render(doc,a,'quote');
    assert.equal(a.fallback,'unverified_path');
    assert.equal(a.quote,'');
    assert.doesNotMatch(a.text,/Nell|Finn|Luca/);
  }
});
test('unknown and clarification never become unsupported claims',()=>{
  const doc=R.read(sample);
  const a={action:'UNKNOWN',route:{start:'Mina',steps:[{relation:'helps',inverse:true}]},evidence:[]};
  assert.equal(render(doc,a).text,'The passage doesn’t say who helps Mina.');
  const c={action:'CLARIFY',candidates:['Mina','Nell'],evidence:[]};
  assert.equal(render(doc,c,'quote').text,'Did you mean Mina or Nell?');
  const p={action:'UNKNOWN',reason:'relation_disagreement',text:'Misleading',evidence:[]};
  assert.doesNotMatch(render(doc,p,'template').text,/Misleading/);
});
test('older verified answers keep their original wording',()=>{
  const doc=R.read('Orla trusts Vera.');
  const a={action:'ANSWER',text:'Orla trusts Vera.',evidence:['f1']};
  assert.equal(render(doc,a).text,'Orla trusts Vera.');
});
