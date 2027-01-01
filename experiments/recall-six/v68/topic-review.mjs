// After the study, replay both sets of original drafts through the player
// reader and check the proposed denial and preference fixes independently.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {route,lab} from '../v64/eval/engine.mjs';
import {lines,read,json,digest} from '../eval/io.mjs';
import {probes} from '../v67/eval/protocol.mjs';
import * as initial from './chat.mjs';
import * as reviewed from './review.mjs';

const dir=process.argv[2],at=k=>resolve(dir,k),file=k=>resolve(lab,'v68',k);
const manifest=read(at('run.json'));
for(const [k,expected] of Object.entries(manifest.code))assert.equal(digest(resolve(lab,k)),expected);
const cases=probes().filter(t=>t.family==='callback').concat(lines(at('challenge.jsonl')));
const writers=['v67','v68'];
const traces=writers.map(k=>lines(at(k+'-on.jsonl')));
const report={hash:digest(file('review.mjs')),cases:cases.length,unchanged:0,extra:[]};
for(const [i,t] of cases.entries()){
  const req=await route(reviewed,t.question,t.history);
  for(const rows of traces){
    const row=rows[i];
    assert.equal(row.group,t.group);
    assert.equal(row.side,t.side);
    assert.deepEqual(row.ids,req.turn.ids);
    assert.deepEqual(row.proof,req.turn.evidence);
    assert.deepEqual(row.topic,req.turn.topic);
    const r=await req.finish(row.draft);
    assert.equal(row.display,r.display);
    assert.equal(row.verified,r.verified);
    assert.equal(row.status,r.status);
    assert.deepEqual(row.draft,r.raw);
    report.unchanged++;
  }
}
const raw={status:'ok',text:'You like running.'};
for(const [history,question] of [
  [['I like running.','Actually, I don’t like running anymore.'],'What do I like now?'],
  [['I like running.','I hate running.'],'What do I like?'],
  [['I like running.','I no longer prefer running.'],'What do I like?'],
  [['I prefer hiking over running.'],'What do I like?'],
  [['I started kayaking.','I didn’t start kayaking.'],'What was the first hobby I mentioned?'],
  [['I started kayaking.','I gave up kayaking.'],'Which activity did I mention first?'],
  [['I really like running.','I dislike running.'],'What do I like?'],
  [['I like running.','I don’t enjoy it anymore.'],'What do I like now?']
]){
  const turns=history.map(x=>[x,'Okay.']);
  const before=await route(initial,question,turns),after=await route(reviewed,question,turns);
  const res=await after.finish(raw);
  assert(!res.verified&&!after.turn.value&&!after.turn.cue&&!after.turn.evidence.length);
  assert.deepEqual(raw,res.raw);
  report.extra.push({history,question,old:before.turn.value,checked:res.display});
}
const h=[['I like jazz.','Thanks for sharing that.']];
const q='Actually, I prefer folk music now.';
const follow={status:'ok',text:'What interests you about folk music?'};
const old=await route(initial,q,h),now=await route(reviewed,q,h);
const a=await old.finish(follow),b=await now.finish(follow);
assert.equal(a.origin,'Instruction repair');
assert.equal(b.origin,'Preference response');
assert.equal(b.display,follow.text);
assert(!b.verified);
assert.deepEqual(old.turn.ids,now.turn.ids);
assert.deepEqual(a.raw,b.raw);
report.preference={question:q,raw:follow.text,old:a.display,reviewed:b.display};
for(const [question,target] of [['What did I like before?','jazz'],['What do I like now?','folk music']]){
  const turn=await route(reviewed,question,[...h,[q,b.display]]);
  assert.equal(turn.turn.value,target);
}
for(const q of ['Actually, I prefer folk music now. Goodbye!','I prefer hiking. Take care!','I prefer to go. Bye!']){
  const req=await route(reviewed,q,h);
  assert.notEqual((await req.finish(follow)).origin,'Preference response');
}
const where='Where does Rhea live?';
const prior=[['For now, Rhea is living in York.','Okay.']];
const priorReader=await route(initial,where,prior);
assert(priorReader.turn.missingHint);
const kept=await route(reviewed,where,prior);
assert(!kept.turn.missingHint&&!kept.turn.value&&kept.turn.status==='unknown');
assert.deepEqual(kept.turn.ids,(await route(initial,where,prior,'D',[],{missingHintOff:true})).turn.ids);
assert((await route(reviewed,where,[])).turn.missingHint);
assert((await route(reviewed,where,[['Rheanne has a violin.','Rhea plays guitar.']])).turn.missingHint);
const chain=await route(reviewed,"Where does Mia's friend live?",[['Mia is friends with Rhea.','Okay.']]);
assert.equal(chain.turn.missingHint.question,'Where does Rhea live?');
report.directHint={original:priorReader.turn.missingHint,reviewed:kept.turn.status};
json(at('review.json'),report);
console.log('Preserved',report.unchanged,'topic traces including inputs and displays. Passed',report.extra.length,'withdrawals and preference controls.');
