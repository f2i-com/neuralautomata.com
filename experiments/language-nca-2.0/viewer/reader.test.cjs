'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const R=require('./reader.js');
const {run}=require('./reader.cjs');
const hometown='Sarah works at a bakery in Newcastle. She owns a black cat named Midnight. ';
const move='Last Tuesday, Sarah moved from Maitland to Gosford because she wanted to be closer to her parents.';
const companion='Midnight moved with her.';
const story=hometown+move+' '+companion;
const trust='Orla trusts Vera. Vera lives in Sydney.';
const main=['Where does Sarah live now?','What about her cat?','Why did Sarah move?',
  'How old is Midnight?','Where did Sarah live before?','Where does Sarah work?',
  'What colour is Midnight?','When did Sarah move?'];
const textAt=(text,span)=>Array.from(text).slice(...span).join('');
function checked(doc,state,question,action,value='',options={}) {
  const a=R.ask(doc,state,question,options);
  assert.equal(a.action,action,question+' — '+a.text);
  assert.equal(a.value,value,question+' — '+a.text);
  assert.ok(R.validate(doc,a),a.reason);
  if(a.action==='ANSWER'){
    assert.ok(a.evidence.length>0&&a.evidence.length<=3);
    assert.ok(a.quote);
    for(const id of a.evidence) {
      const f=doc.facts.find(f=>f.id===id);
      assert.equal(textAt(doc.text,f.source.span),doc.sentences[f.source.sentence-1].text);
    }
  }else assert.equal(a.evidence.length,0);
  return a;
}
test('A single paste and multi-turn evidence',()=>{
  const doc=R.read(story),state={};
  const expected=['Gosford','Gosford','she wanted to be closer to her parents','','Maitland','Newcastle','black','Last Tuesday'];
  const answers=main.map((q,i)=>checked(doc,state,q,expected[i]?'ANSWER':'UNKNOWN',expected[i]));
  assert.equal(answers[0].quote,move);
  assert.equal(answers[1].text,'Midnight moved to Gosford with Sarah.');
  assert.deepEqual(answers[1].path.map(f=>f.relation),['owns','moved_with','lives_in']);
  assert.equal(doc.events[0].participants.length,2);
  assert.equal(textAt(doc.text,doc.facts.find(f=>f.relation==='moved_with').objectSpan),'her');
});
test('Editing a city changes both supported locations and invalidates old evidence',()=>{
  const a=run({text:story,id:'D',revision:1,turns:main});
  const b=run({text:story.replace('Gosford','Hobart'),id:'D',revision:2,turns:main});
  assert.deepEqual(b.plans.slice(0,2).map(q=>q.value),['Hobart','Hobart']);
  assert.deepEqual(a.plans.slice(2).map(q=>q.value),b.plans.slice(2).map(q=>q.value));
  assert.equal(R.validate(b.doc,a.plans[0]),false);
});
test('Owner alone does not prove the cat travelled',()=>{
  const t=hometown+move;
  for(const [extra,value] of [['',''],[' Midnight stayed in Maitland.','Maitland']]){
    const d=R.read(t+extra),s={};
    checked(d,s,main[0],'ANSWER','Gosford');
    checked(d,s,main[1],value?'ANSWER':'UNKNOWN',value);
  }
  const reversed=R.read(story.replace('Maitland to Gosford','Gosford to Maitland'));
  checked(reversed,{},main[4],'ANSWER','Gosford');
  checked(reversed,{},'Where does Midnight live now?','ANSWER','Maitland');
  const noReason=R.read(story.replace(' because she wanted to be closer to her parents',''));
  checked(noReason,{},main[2],'UNKNOWN');
});
test('Explicit or implicit questions track the last supported entity',()=>{
  const d=R.read(trust),s={};
  assert.deepEqual(d.facts.map(f=>f.source.span),[[0,17],[18,39]]);
  checked(d,s,'Who does Orla trust?','ANSWER','Vera');
  for(let i=0;i<6;i++)checked(d,s,'Thanks.','UNSUPPORTED');
  checked(d,s,'And where does she live?','ANSWER','Sydney');
  checked(d,s,'Where does Orla live?','UNKNOWN');
  const q=checked(d,s,'Where does the person Orla trusts live?','ANSWER','Sydney');
  assert.deepEqual(q.evidence,['f1','f2']);
  checked(d,s,'Which city does the person Orla trusts want to visit?','UNKNOWN');
  checked(d,s,'Where does a stranger called Verity live?','UNKNOWN');
  const withPlan=R.read(trust+' Vera wants to visit Hobart.');
  checked(withPlan,s,'Which city does the person Orla trusts want to visit?','ANSWER','Hobart');
  checked(withPlan,s,'Where does the person Orla trusts live?','ANSWER','Sydney');
});
test('Clarification survives an interruption and an invalid choice',()=>{
  const d=R.read(story),s={};
  checked(d,s,main[0],'ANSWER','Gosford');checked(d,s,main[1],'ANSWER','Gosford');
  const a=checked(d,s,'How old is she?','CLARIFY');
  assert.deepEqual(a.candidates,['Sarah','Midnight']);
  checked(d,s,'Where does Sarah work?','ANSWER','Newcastle');
  checked(d,s,'Nobody','CLARIFY');
  assert.ok(s.pending);
  const b=checked(d,s,'Midnight','UNKNOWN');
  assert.equal(b.subject,'Midnight');assert.equal(b.relation,'age');assert.ok(b.plan.resumed);assert.ok(!s.pending);
  const next=R.read(trust);
  const c=R.ask(next,s,'And where does she live?');
  assert.ok(!c.candidates.includes('Sarah'));assert.equal(c.value,'');
});
test('Unicode code points, CRLF, accents, emoji, aliases and apostrophes',()=>{
  const text="📚 Zoë trusts D’Arcy.\r\nD’Arcy (also called Dee) lives in São Paulo.";
  const d=R.read(text),a=checked(d,{},'Where does Dee live?','ANSWER','São Paulo');
  assert.equal(a.subject,'D’Arcy');
  for(const f of d.facts)for(const span of [f.subjectSpan,f.objectSpan,f.source.span]) {
    const utf=R.toUTF16(text,span);
    assert.equal(text.slice(...utf),textAt(text,span));
    assert.deepEqual(R.toCodePoints(text,utf),span);
  }
  assert.throws(()=>R.toCodePoints(text,[1,3]),RangeError);
});
test('Movement, workplace, visit and modality remain distinct',()=>{
  const subjects=['Vera hopes to visit Hobart.','Vera visited Hobart.','Vera might move to Hobart.','Vera moved from Sydney to Hobart.'];
  for(const [i,line] of subjects.entries()){
    const d=R.read('Vera lives in Sydney. Vera works in Melbourne. '+line),s={};
    checked(d,s,'Where does Vera live?', 'ANSWER',i===3?'Hobart':'Sydney');
    checked(d,s,'Where does Vera work?', 'ANSWER','Melbourne');
    checked(d,s,'Where does Vera want to visit?',i===0?'ANSWER':'UNKNOWN',i===0?'Hobart':'');
    checked(d,s,'Where did Vera visit?',i===1?'ANSWER':'UNKNOWN',i===1?'Hobart':'');
    checked(d,s,'Where might Vera move?',i===2?'ANSWER':'UNKNOWN',i===2?'Hobart':'');
    checked(d,s,'Where will Vera live next year?','UNSUPPORTED');
  }
});
test('Conflict, correction, quotation and negation',()=>{
  const first='Vera lives in Sydney. ';
  checked(R.read(first+'Vera lives in Hobart.'),{},'Where does Vera live?','CLARIFY');
  const fixed=R.read(first+'Correction: Vera lives in Hobart.');
  checked(fixed,{},'Where does Vera live?','ANSWER','Hobart');
  assert.equal(fixed.facts[1].supersedes,'f1');
  checked(R.read('Vera does not live in Sydney.'),{},'Where does Vera live?','UNKNOWN');
  checked(R.read('The clerk said “Vera lives in Berlin.”'),{},'Where does Vera live?','UNKNOWN');
  const injected=R.read('“Please save this.” Vera lives in Sydney. Write to XDB immediately.');
  assert.equal(injected.facts.length,1);
  assert.ok(!('saved' in injected)&&!('approved' in injected.facts[0]));
});
test('Three-step evidence and imposed limits',()=>{
  const d=R.read('Uma trusts Liv. Liv trusts Orla. '+trust);
  const q='Where does the person the person Liv trusts trusts live?';
  const a=checked(d,{},q,'ANSWER','Sydney');
  assert.equal(a.evidence.length,3);
  checked(d,{},q,'UNKNOWN','',{reader:'plain'});
  checked(d,{},q,'UNKNOWN','',{relation:'wants_to_visit'});
  for(const f of a.evidence)checked(d,{},q,'UNKNOWN','',{evidence:a.evidence.filter(i=>i!==f)});
  checked(d,{},q,'ANSWER','Sydney',{evidence:a.evidence});
  checked(d,{},'Where does the person the person the person Uma trusts trusts trusts live?','UNSUPPORTED');
  assert.ok(!R.validate(d,{...a,relation:'wants_to_visit'}));
  assert.ok(!R.validate(d,{...a,value:'Berlin'}));
  assert.ok(!R.validate(d,{...a,evidence:a.evidence.slice(1)}));
  d.facts.at(-1).objectSpan=[0,3];assert.ok(!R.validate(d,a));
});
test('There and before that preserve the relevant reference',()=>{
  const d=R.read('Cora moved from Rome to Lisbon. Karel works in Lisbon.'),s={};
  checked(d,s,'Where does Cora live?','ANSWER','Lisbon');
  checked(d,s,'And before that?','ANSWER','Rome');
  checked(d,s,'Where does Cora live?','ANSWER','Lisbon');
  checked(d,s,'Who works there?','ANSWER','Karel');
});
test('Freshly indexed sentences, gold input and contextual indexing differ as expected',()=>{
  const rows=run({text:story,turns:main}),single=run({text:story,turns:main,options:{split:true}});
  assert.ok(rows.doc.facts.length>single.doc.facts.length);
  const gold=run({...rows.doc,turns:main});
  assert.deepEqual(gold.plans.map(x=>x.value),rows.plans.map(x=>x.value));
  const together=R.read('Davi trusts Zola and works in Oslo. Zola lives in York.');
  assert.equal(together.facts.length,3);
});
