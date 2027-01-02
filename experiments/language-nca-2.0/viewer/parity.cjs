/* Public, unscored regression conversations. The model sees only passage, prior context and question. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const R = require('./reader.js');
require('./logic.js');require('./presentation.js');
require('./net.js');
const story = 'Sarah works at a bakery in Newcastle. She owns a black cat named Midnight. Last Tuesday, Sarah moved from Maitland to Gosford because she wanted to be closer to her parents.';
const cat = ' Midnight moved with her.';
const trust = 'Orla trusts Vera. Vera lives in Sydney.';
const qHome = 'Where does Sarah live now?', qCat = 'What about her cat?', qVera = 'Where does Vera live?';
const trustHome = 'Where does the person Orla trusts live?', trustVisit = 'Which city does the person Orla trusts want to visit?';
const answer = (question, value) => ({question, action: 'ANSWER', value});
const missing = (question, action='UNKNOWN') => ({question, action, value:''});
const main = city => [
  answer(qHome, city), answer(qCat, city), answer('Why did Sarah move?', 'she wanted to be closer to her parents'),
  missing('How old is Midnight?'), answer('Where did Sarah live before?', 'Maitland'),
  answer('Where does Sarah work?', 'Newcastle'), answer('What colour is Midnight?', 'black'),
  answer('When did Sarah move?', 'Last Tuesday')
];
const stories = [
  ['sarah', story+cat, main('Gosford')],
  ['edit', (story+cat).replace('Gosford', 'Hobart'), main('Hobart')],
  ['omitted', story, [answer(qHome,'Gosford'), missing(qCat)]],
  ['stayed', story+' Midnight stayed in Maitland.', [answer(qHome,'Gosford'), answer(qCat,'Maitland')]],
  ['reversed', (story+cat).replace('Maitland to Gosford','Gosford to Maitland'),
    [answer('Where did Sarah live before?', 'Gosford'), answer('Where does Midnight live now?', 'Maitland')]],
  ['interrupted', story+cat, [answer(qHome,'Gosford'), answer(qCat,'Gosford'), missing('How old is she?', 'CLARIFY'),
    answer('Where does Sarah work?', 'Newcastle'), missing('Nobody', 'CLARIFY'), missing('Midnight')]],
  ['orla', trust, [answer('Who does Orla trust?', 'Vera'), answer('And where does she live?', 'Sydney'),
    missing('Where does Orla live?'), answer(trustHome,'Sydney'), missing(trustVisit)]],
  ['plan', trust+' Vera wants to visit Hobart.', [answer(trustVisit,'Hobart'),answer(trustHome,'Sydney')]],
  ['three', 'Uma trusts Liv. Liv trusts Orla. '+trust,
    [answer('Where does the person the person Liv trusts trusts live?', 'Sydney'),
     missing('Where does the person the person the person Uma trusts trusts trusts live?', 'UNSUPPORTED')]],
  ['unicode', '📚 Zoë trusts D’Arcy.\r\nD’Arcy (also called Dee) lives in São Paulo.', [answer('Where does Dee live?', 'São Paulo')]],
  ['conflict', 'Vera lives in Sydney. Vera lives in Hobart.', [missing(qVera,'CLARIFY')]],
  ['correction', 'Vera lives in Sydney. Correction: Vera lives in Hobart.', [answer(qVera,'Hobart')]],
  ['negated', 'Vera does not live in Sydney.', [missing(qVera)]],
  ['reported', 'The clerk said “Vera lives in Berlin.”', [missing(qVera)]],
  ['modal', 'Vera lives in Sydney. Vera works in Melbourne. Vera might move to Hobart.',
    [answer(qVera,'Sydney'),answer('Where does Vera work?', 'Melbourne'),answer('Where might Vera move?', 'Hobart'),
     missing('Where will Vera live next year?', 'UNSUPPORTED')]],
  ['reference', 'Cora moved from Rome to Lisbon. Karel works in Lisbon.',
   [answer('Where does Cora live?', 'Lisbon'), answer('And before that?', 'Rome'), answer('Where does Cora live?', 'Lisbon'),
    answer('Who works there?', 'Karel')]]
];
const read = (id,text) => R.read(text,{id,revision:1});
const key = (...args) => JSON.stringify(args);
const count = x => Buffer.byteLength(JSON.stringify(x));
async function inventory() {
  const requests=new Set();
  for(const [id,text,turns] of stories){
    const doc=read(id,text);
    doc.sentences.forEach((s,i)=>requests.add(key('analyse',s.text,doc.sentences[i-1]?.text||'')));
    for(const f of doc.facts)requests.add(key('proof',doc.sentences[f.source.sentence-1].text,f.relation));
    for(const [i,t] of turns.entries()){
      requests.add(key('query',t.question,''));
      if(i)requests.add(key('query',t.question,turns[i-1].question));
    }
  }
  const doc=read(stories[0][0],stories[0][1]);
  // An isolated in-memory XDB image only. Nothing is saved to disk.
  const saved=await require('./saved.js').apply(doc,{type:'approve',selected:['f1'],confirmed:true,
    docId:doc.id,revision:doc.revision,image:null});
  const sample={passage:Buffer.byteLength(doc.text),document:count(doc),facts:count(doc.facts),
    entities:count(doc.entities),events:count(doc.events),xdb_event:count(saved.events[0]),xdb_image:Buffer.byteLength(saved.image)};
  return {node:process.version,stories,requests:[...requests],sample};
}
async function run(filename) {
  let model,table;
  if(filename==='reference')table=JSON.parse(fs.readFileSync(0,'utf8'));
  else {
    const weights=fs.readFileSync(filename);
    assert.equal(weights.byteLength,weights.buffer.byteLength);
    model=await ReadingNet.load(weights.buffer,fs.readFileSync(path.join(__dirname,'kernels.wasm')));
  }
  const predictions={}, net={cfg:model?.cfg??table.cfg};
  for (const op of ['analyse','proof','query','caption'])net[op]=(...args)=>{
    const k=key(op,...args);
    if(!(k in predictions)){
      if(model)predictions[k]=model[op](...args);
      else {
        assert.ok(Object.hasOwn(table.values,k),'Unknown reference request '+k);
        predictions[k]=table.values[k];
      }
    }
    return predictions[k];
  };
  const output=[],sample={};
  for(const [id,text,turns] of stories){
    const doc=read(id,text),state={},n=Logic20.encodeDoc(net,doc);
    for(const [i,turn] of turns.entries()){
      const a=present20(Logic20.decide(doc,state,turn.question,net,n,{reader:'graph',mode:'decoder'}),'decoder');
      assert.ok(R.validate(doc,a));
      assert.equal(a.text,a.validated);
      const spans=a.evidence.map(f=>{
        const fact=doc.facts.find(row=>row.id===f);
        const {sentence,span}=fact.source;
        assert.equal([...text].slice(...span).join(''),doc.sentences[sentence-1].text);
        return [sentence,span,fact.subjectSpan,fact.objectSpan];
      });
      output.push({id:id+'/'+(i+1),action:a.action,relation:a.relation,value:a.value,
        ids:[a.subjectId,a.answerEntity,a.evidence],candidates:a.candidates,spans,
        frame:a.frame.ids,fallback:a.fallback,validated:a.text,template:a.template});
    }
    if(id==='sarah')Object.assign(sample,{dialogue_state:count(state),document_with_neural:count({...doc,neural:n})});
  }
  return {precision:model?.cfg.precision||'reference',size:net.cfg.size,wasm_bytes:model?.bytes,
    predictions:model?predictions:undefined,output,sample};
}
const operation=process.argv[2];
(operation==='inventory'?inventory():run(operation))
 .then(x=>process.stdout.write(JSON.stringify(x)))
 .catch(e=>{console.error(e);process.exitCode=1;});
