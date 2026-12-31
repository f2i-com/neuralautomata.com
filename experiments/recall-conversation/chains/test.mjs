import assert from 'node:assert/strict';
import {createBoard} from '../story/board.mjs';
import {plan,reason} from './reason.mjs';

const board=await createBoard();
function approve(text){
  const {items,skipped}=board.preview(text);
  assert.deepEqual(skipped,[]);
  board.commit(items.map((_,i)=>i));
}
approve('Mira is friends with Leo. Leo is friends with Joy. Joy is friends with Mira.');
approve('Leo lives in Perth. Leo plays the cello. Leo is a baker. Joy lives in Darwin. Mira has a cat.');
for(const [text,route,values] of [
  ['Where does Mira’s friend live?', ['friend','city'],['Leo','Perth']],
  ['What does Mira’s friend do for work?', ['friend','job'],['Leo','baker']],
  ["What does Mira's friend play?", ['friend','instrument'],['Leo','cello']],
  ['Who is Mira’s friend’s friend?', ['friend','friend'],['Leo','Joy']],
  ['Where does the friend of Mira live?', ['friend','city'],['Leo','Perth']],
  ['Where does the friend of the friend of Mira live?', ['friend','friend','city'],['Leo','Joy','Darwin']],
  ['What pet does Mira’s friend’s friend’s friend have?', ['friend','friend','friend','pet'],['Leo','Joy','Mira','cat']],
  ['Who is Mira’s friend’s friend’s friend’s friend?',Array(4).fill('friend'),['Leo','Joy','Mira','Leo']],
]){
  assert.deepEqual(plan(text),{subject:'Mira',relations:route});
  const out=await reason(board,text);
  assert.equal(out.value,values.at(-1));
  assert.deepEqual(out.steps.map(s=>s.value),values);
  assert.deepEqual(out.steps.map(s=>s.relation),route);
  assert.ok(out.steps.every(s=>Number.isInteger(s.index)&&s.rank>0));
  assert.ok(out.kind==='verified'||out.kind==='literal');
}
for(const text of [null,'',{},'Where does Mira live?','Who is Mira’s friend?',
    'Where does her friend live?', 'Where does Joy’s brother live?',
    'Where does Joy’s friend’s friend’s friend’s friend live?',
    'Where does Joy’s friend live or work?', 'Where does Mira live’s friend?',
    'Where does Leo’s friend live? Where does Mira live?', 'x'.repeat(250)]){
  assert.equal(plan(text),null,text);
  assert.equal(await reason(board,text),null,text);
}
for(const [query,n] of [['Where does Una’s friend live?',1],['What does Mira’s friend’s friend play?',3]]){
  const result=await reason(board,query);
  assert.equal(result.kind,'clarify');
  assert.equal(result.steps.length,n);
  assert.equal(result.steps.at(-1).value,null);
}
const query='Where does Mira’s friend live?';
approve('Actually, Leo now lives in Rome.');
board.load(JSON.parse(JSON.stringify(board.save())));
assert.equal((await reason(board,query)).value,'Rome');
let revised=false;
const changed=await reason(board,query,()=>{
  if(!revised){approve('Mira’s friend is Joy.');revised=true}
});
assert.equal(changed.kind,'clarify');
assert.equal(changed.value,null);
assert.equal((await reason(board,query)).value,'Darwin');
board.dispose();
console.log('Verified two to four reads, loops, missing entries, corrections, reload and a concurrent change.');
