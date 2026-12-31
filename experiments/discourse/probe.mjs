// Run from the repository or extracted kit. Use --write to refresh probes.csv.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {parse} from './lexicon.mjs';
import {recall} from './model.mjs';
import {vocab} from './weights.mjs';

// These surface labels never appear in the training vocabulary. The model
// sees local aliases. This probe includes recognition and copying by the UI.
const people={
  familiar:vocab.slice(12,20),
  novel:['Iñaki','Māia Rangi','李妍','Aïcha','Łukasz','Søren Dahl','Νίκη','Hồ An']
};
const things={
  familiar:vocab.slice(20,32),
  novel:['hibiscus tea','wildflower honey','café au lait','saffron buns',
    'moonlit rivers','水彩 絵具','silver fern','smoked paprika','taro dumplings',
    'fresh marjoram','crème brûlée','winter jasmine']
};
assert([...people.novel,...things.novel].every(s=>!vocab.includes(s)));

function permutations(a){
  if(!a.length)return [[]];
  return a.flatMap(i=>permutations(a.filter(j=>j!==i)).map(rest=>[i,...rest]));
}
const assignments=permutations([0,1,2,3]);
const rotate=(items,start,n)=>Array.from({length:n},(_,i)=>items[(start+i)%items.length]);
const questions=['What does she like?','What does he prefer?','What do they like?'];
const updates=['She now likes ','He now prefers ','They prefer '];
const model=await recall();

function episode(){
  model.reset();
  let lex,first=true;
  async function feed(turn){
    const before=turn.ref?model.focus.slice():null;
    for(const id of [first?0:1,...turn.ids])await model.step(id);
    first=false;
    // The demo retains the last explicit mention across pronoun-only turns.
    if(before)model.focus.set(before);
  }
  async function teach(text){
    const parsed=parse(text,lex,vocab);
    lex=parsed.lex;
    for(const turn of parsed.turns){
      assert.equal(turn.kind,'teach',text);
      await feed(turn);
    }
    if(!lex.focus)model.focus.fill(0);
  }
  function refused(text,pattern){
    try{parse(text,lex,vocab)}
    catch(error){
      if(error.constructor!==Error)throw error;
      return Number(pattern.test(error.message));
    }
    return 0;
  }
  async function score(row,metric,text,expected){
    const parsed=parse(text,lex,vocab);
    lex=parsed.lex;
    const [turn]=parsed.turns;
    assert.equal(parsed.turns.length,1);
    assert.equal(turn.kind,'ask',text);
    assert(!turn.ids.some(id=>id>=20&&id<32),'Answer token in question');
    const snapshot=model.snapshot();
    // Replay the same question from the same snapshot, first removing the
    // cells, then (for pronouns) removing only focus. Keep the spelling lists.
    for(const condition of turn.ref?['zero','no_focus','intact']:['zero','intact']){
      if(condition==='zero')model.cells.fill(0);
      if(condition==='no_focus')model.focus.fill(0);
      await feed(turn);
      const id=model.logits.indexOf(Math.max(...model.logits));
      const predicted=id>=20&&id<32?lex.values[id-20]:undefined;
      const field=condition==='no_focus'?'no_focus_read_correct':
        (condition==='zero'?'zero_':'')+metric+'_correct';
      assert(Object.hasOwn(row,field));
      row[field]+=Number(predicted===expected);
      if(condition==='intact')snapshot.focus=Array.from(model.focus);
      model.restore(snapshot);
    }
  }
  return {teach,score,refused};
}

const rows=[];
try{
  for(const names of Object.keys(people))for(const values of Object.keys(things))
  for(const clauses of ['separate','joined'])for(const order of ['forward','reverse']){
    const row={names,values,clauses,order,cases:0,named_correct:0,pronoun_read_correct:0,
      pronoun_write_correct:0,neighbour_correct:0,zero_named_correct:0,zero_pronoun_read_correct:0,
      zero_pronoun_write_correct:0,zero_neighbour_correct:0,ambiguous_cases:0,ambiguous_rejected:0,
      unknown_rejected:0,no_focus_read_correct:0};
    for(const [i,assignment] of assignments.entries())for(let target=0;target<3;target++){
      const {teach,score,refused}=episode();
      const p=rotate(people[names],i,4),v=rotate(things[values],i,4);
      const pronoun=(i+target)%questions.length;
      // Register three people and four spellings in a fixed order. Across
      // all 24 permutations, each person gets each value equally often.
      for(let j=0;j<4;j++)await teach(p[j%3]+' likes '+v[j]+'.');
      const sequence=[(target+2)%3,target,(target+1)%3];
      if(order==='reverse')sequence.reverse();
      const chosen=assignment.map(k=>v[k]);
      const facts=sequence.map(j=>p[j]+' prefers '+chosen[j]);
      await teach(facts.join(clauses==='joined'?' and ':'. ')+'.');
      if(clauses==='joined'){
        row.ambiguous_cases++;
        row.ambiguous_rejected+=refused(questions[pronoun],/pronoun/i);
      }
      row.unknown_rejected+=refused('What does '+p[3]+' like?',/teach/i);
      // Ask about the middle person, never the last one written. A named
      // query changes focus, then both reading and rewriting use pronouns.
      const ask=j=>'What does '+p[j]+' like?';
      await score(row,'named',ask(target),chosen[target]);
      await score(row,'pronoun_read',questions[pronoun],chosen[target]);
      await teach(updates[pronoun]+chosen[3]+'.');
      await score(row,'pronoun_write',ask(target),chosen[3]);
      const last=sequence.at(-1);
      await score(row,'neighbour',ask(last),chosen[last]);
      row.cases++;
    }
    rows.push(row);
  }
}finally{model.dispose()}

const sum=k=>rows.reduce((n,r)=>n+r[k],0);
const cases=sum('cases');
assert.equal(cases,1152);
const fields=Object.keys(rows[0]);
const csv=[fields.join(','),...rows.map(row=>fields.map(k=>row[k]).join(','))].join('\n')+'\n';
const path=new URL('probes.csv',import.meta.url);
if(process.argv.includes('--write'))writeFileSync(path,csv);
else assert.equal(readFileSync(path,'utf8').replaceAll('\r\n','\n'),csv,'Portable results differ from probes.csv');
console.log('Recall 3 portable episodes',cases,Object.fromEntries(fields.slice(5).map(k=>[k,sum(k)])));
