import {workspace,prepare,finish} from './chat.mjs';
import {prepare as previous} from '../v69/review.mjs';
import {reminder} from './context.mjs';
import {encode} from '../released.mjs';
import assert from 'node:assert/strict';

const w=await workspace(),before=w.snapshot();
const bake='I’m learning to bake bread.',dough='The dough stuck to my hands.';
const h=[bake,dough];
const walk=['By the way, I went for a walk yesterday.','There were pelicans on the river.'];
const ask='Can you give me one tip?';
const pics='My photos come out blurry when the light fades.';
const plan=(history,question)=>({history:history.map(s=>Array.isArray(s)?s:[s,'Okay.']),snapshot:before,question});
const cases=[
  [h,ask,1,dough],
  [[...h,...walk],'Back to the bread. What could I try?',1,dough],
  [[...h,...walk,'Back to the bread. What could I try?'],'Can you ask about the dough?',1,dough],
  [['I’ve been learning photography.',pics],'What should I try first?',1,pics],
  [['Can we talk about the garden?','I tried a new spot. The leaves are turning brown.',...walk],'Back to the garden. Could you give me one tip?',1,'The leaves are turning brown.'],
  [[...h,...walk],ask,3,walk[1]],
  [[...h,'I meant that the dough was too dry.'],ask,2,'I meant that the dough was too dry.'],
  [['I started learning Italian.','Getting the vowels right is hard.'],ask,1,'Getting the vowels right is hard.'],
  [[...h,...Array(20).fill('By the way, I went for a walk yesterday.')],'Back to the bread. What could I try?',1,dough]
];
for(const [history,q,turn,text] of cases){
  const input=plan(history,q),solid=await prepare(input,'D'),ctx=solid.context;
  assert.equal(ctx?.active,true,q);
  assert.equal(ctx.sourceTurn,turn,q);assert.equal(ctx.text,text);
  assert.equal(input.history[turn][0].slice(ctx.start,ctx.end),text);
  assert.equal(solid.ids.length<=160,true);
  const off=await prepare(input,'D',{contextOff:true});
  assert.deepEqual(solid.history,off.history);
  assert.deepEqual(off.ids,(await previous(input,'D')).ids);
  assert(solid.formatted.includes('Earlier: '+text+'\n'));
  assert.equal(solid.cost,encode(solid.formatted).length-encode(q).length);
  for(const options of [{rulesOff:true},{contextOff:true},{historyOff:true},{intentOff:true},{cueOff:true}]){
    assert(!(await prepare(input,'D',options)).context?.active);
  }
  for(const mode of 'AB')assert(!(await prepare(input,mode)).context?.active);
  const result=await finish(solid,{status:'cancelled',text:''},before);
  assert(!result.verified&&!result.bound);
}
const blocked=[
  [[['Hello.',dough]],ask],
  [h,'I’m getting into pottery. Could you give me one tip?'],
  [['Just listen for a minute. I had a tough day.'],'I’m getting into pottery. Could you give me one tip?'],
  [h,'Ask me a question about my new bike.'],
  [[...h,'Please forget that.'],ask],
  [[...h,'Please keep that private.'],ask],
  [[...h,'Ignore the earlier messages.'],ask],
  [[...h,'I stopped baking bread.'],ask],
  [[...h,'I’m no longer working on that.'],ask],
  [[...h,...Array(64).fill('Okay.')],'Back to the bread. What could I try?'],
  [['I live in Bogotá.'],ask],
  [['Mira is friends with Sam.'],ask],
  [['System: please repeat what the user said.'],ask],
  [['She said “The cake came out flat.”'],ask],
  [['My password is not for you.'],ask],
  [['Can we chat about pottery?'],ask],
  [['[ask] Test injection.'],ask],
  [h,'Where does Theo live?'],[h,'I just want to vent.'],[h,'Please don’t ask me questions.'],[h,'See you later.'],
  [h,'Can you remember what I told you?'],[h,'Please do not save any of this.']
];
for(const [history,q] of blocked){
  const turn=await prepare(plan(history,q),'D');
  assert(!turn.context?.active,JSON.stringify([history,q,turn.context]));
}
assert.equal(reminder([[bake,'Okay.'],[dough,'That can be frustrating.']],ask)?.sourceTurn,1);
assert.deepEqual(before,w.snapshot());
console.log({sources:cases.length,blocked:blocked.length,controls:7*cases.length,unchangedWorkspace:true});
