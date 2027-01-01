import assert from 'node:assert/strict';
import * as next from './review.mjs';
import * as locked from './chat.mjs';
import {route} from '../v64/eval/engine.mjs';

const raw={text:'Okay.',tokens:3,status:'ok'};
const rows=(...turns)=>turns.map(q=>[q,'Okay.']);
const place='Rae lives in Oslo.', where='Where does Rae live?';
const name='I named my project Snowbird.', title='What did I call my project?';
const quiet=Array.from({length:14},(_,i)=>'I bought '+(i+1)+' blank notebooks.');
const cases=[
 [title,rows(name,'I decided on Copper instead.'),1],
 [title,rows(name,'Actually the project title is Copper now.'),null,'Copper'],
 [title,rows(name,'I renmaed my project to Copper.',...quiet),1],
 [where,rows(place,'Ian lives in Bonn.','Rae moved to Perth last year.'),2],
 [where,rows(place,'Sorry, Rae livse in Perth.'),1],
 [where,rows(place,'I was wrong about Rae. She relocated to Perth.'),null,'Perth'],
 [where,rows(place,'Ian moved to Perth.'),null],
 [where,rows(place,'Raelyn moved to Perth.'),null],
 [where,rows(place,'I visited Rae in the spring.'),null],
 [where,rows(place,'Does Rae live in Perth?'),null],
 [title,rows(name,'I made a change to the cover.'),null],
 [title,rows(name,'I decided on red for the cover.'),null],
 [title,rows(name,'Should I rename it?'),null],
 [title,[[name,'I renamed my project to Copper.']],null],
 [title,rows(name,'We decided on Copper instead.','I renamed the project Sundance.'),null,'Sundance']
];
for(const [q,h,expected,answer] of cases){
  for(const mode of 'CD'){
    const a=await route(locked,q,h,mode),b=await route(next,q,h,mode);
    const r=await a.finish(raw),s=await b.finish(raw);
    assert.deepEqual(a.turn.ids,b.turn.ids);
    assert.deepEqual(s.raw,raw);
    assert.equal(s.revisionWarning?.sourceTurn??null,expected,h.map(([s])=>s).join(' | '));
    if(expected===null){
      assert.equal(s.display,r.display);
      assert.equal(s.verified,r.verified);
      assert(s.verified&&s.display.includes(answer??(q===title?'Snowbird':'Oslo')));
    }else{
      assert(r.verified&&!s.verified&&!s.stale);
      assert.equal(s.status,'clarify');
      assert.equal(s.value,null);
      assert.deepEqual(s.evidence,[]);
      assert(s.display.endsWith('?'));
    }
    const off=await route(next,q,h,mode,[],{contextOff:true});
    assert(!off.turn.revisionWarning);
  }
}
console.log('Display revision checks passed',cases.length*2);
