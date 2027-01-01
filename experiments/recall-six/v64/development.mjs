// Development conversations only, separate from the paired challenge.
import {prepare,finish,workspace,generate} from './chat.mjs';
import {native} from './native.mjs';
import assert from 'node:assert/strict';
const writer=await native(),w=await workspace();
const stories=[
 ['Will lives in Hobart. Bill lives in Darwin.','Where does Will live?','And Bill?', 'Bill will move to Perth in May.','Where does Bill live?'],
 ['That was a rotten day. Just listen.', 'Actually, give me one idea.', 'I finally got the bike running!', 'Let’s talk about music instead.', 'Ask me about my first photo.'],
 ['On Monday, May lent Will a camera for the week.','On Tuesday, Will handed the camera to Bill because Will’s bag had torn.',
 'I watched a ferry crossing the harbour through the old footbridge as a storm blew over from the hills.',
 'Then I tried a recipe from the market for soup with beans, garlic, onions and potatoes.',
 'On Wednesday, Bill gave the camera back to May. Bill hoped to borrow it on Friday.',
 'Who held the camera after Tuesday’s handover?', 'Who had it after Wednesday?', 'Why did Will hand it over?', 'Did the Friday loan happen?']
];
for(const [i,qs] of stories.entries()){
  const history=[];
  for(const [j,question] of qs.entries()){
    const t=await prepare({question,history,snapshot:w.snapshot()},'D');
    const raw=await generate(t,writer);
    const r=await finish(t,raw,w.snapshot());
    console.log(JSON.stringify({i,j,question,action:t.action,cue:t.cue,raw:r.raw.text,shown:r.checked,origin:r.origin,
      proof:t.evidence.map(v=>[v.span,v.sourceTurn]),input:t.ids,output:raw.tokens,omitted:t.overflow,reason:r.failure}));
    assert.equal(raw.status,'ok');
    history.push([question,r.checked||raw.text]);
  }
}
assert(!w.entries().length);
