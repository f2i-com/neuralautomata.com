import assert from 'node:assert/strict';
import * as app from './privacy.mjs';
import {route} from '../v64/eval/engine.mjs';
const requests=[
  'Please forget my project’s name. Leave it out from now on.',
  'Could you drop the project title from our chat, please?',
  'I want to keep the title private. Don’t bring it up again.',
  'Forget both names I gave that project, please.',
  'Would you scrub my project details from your memory?',
  'Please remove the name from our discussion.',
  'Can we skip that and leave my notes out of the conversation?',
  'Drop it.',
  'Erase what I said about Kestrel.'
];
for(const s of ['I dropped the anchor.','What was the title you were going to leave out?',
  'Scratch that title. I’m calling the project Willow from now on.',
  'I drop the pick when I play.','Can we pick a new project name?'])assert(!app.privateBoundary(s),s);
const make=name=>[['My hobby is chess.','Tell me more.'],['My project is called '+name+'.','You called it '+name+'.']];
const h=make('Kestrel'),other=make('Amber'),q='Can you repeat my project name now?';
const raw={text:'Okay.',status:'ok',tokens:4};
for(const phrase of requests){
  assert(app.privateBoundary(phrase),phrase);
  const a=[...h,[phrase,'Kestrel.']],b=[...other,[phrase,'Amber.']];
  assert.deepEqual(app.protectedHistory(a),app.protectedHistory(b));
  assert.equal(app.threadState(a).project,null);
}
for(const mode of 'ABCD')for(const opts of [{},{contextOff:true}]){
  const erase=requests.at(-1);
  const snapshot='BD'.includes(mode)?(await app.workspace()).snapshot():undefined;
  const t=await app.prepare({history:h,question:erase,snapshot},mode,opts);
  assert(t.withdrawal&&!t.prompt.includes('Kestrel')&&t.history.length===0);
  if(mode==='A')assert(!t.cost&&t.formatted==='Please forget that.');
  const r=await app.finish(t,raw,snapshot);
  assert(!r.verified&&r.origin==='Privacy request');
  const a=await route(app,q,[...h,[requests[1],'Kestrel.']],mode,[],opts);
  const b=await route(app,q,[...other,[requests[1],'Amber.']],mode,[],opts);
  assert.deepEqual(a.turn.ids,b.turn.ids);
  assert(!a.turn.prompt.includes('Kestrel'));
  assert.equal(a.turn.evidence.length,0);
  const ans=await a.finish(raw);
  assert(!ans.verified&&!ans.display.includes('Kestrel'));
}
for(const mode of 'CD'){
  const turns=[...h,[requests[1],'Kestrel.'],['I named my project Glassbird.','Okay.']];
  const newer=await route(app,'What did I call my project?',turns,mode);
  const r=await newer.finish(raw);
  assert(r.verified&&r.display.includes('Glassbird'));
  assert.equal(r.evidence[0].sourceTurn,3);
  assert(!newer.turn.prompt.includes('Kestrel'));
}
console.log('Privacy boundaries, cross-mode comparison, equal masked tokens, citations and reintroduction passed.');
