// Replay the 36 locked drafts through the follow-up display guard.
// A clarification on a supported question still counts as a miss.
import {strict as assert} from 'node:assert';
import {resolve} from 'node:path';
import {digest,lines,locked} from '../../eval/io.mjs';
import {route} from '../../v64/eval/engine.mjs';
import {freeze} from './freeze.mjs';
import {reply} from './score.mjs';
import * as study from '../chat.mjs';
import * as final from '../review.mjs';

const [d]=process.argv.slice(2);
const {cases}=freeze(d);
const src=resolve(d,'release/v71.jsonl');
const rows=lines(src);
assert.equal(rows.length,cases.length);
const before={},after={},output=[];
for(const [i,t] of cases.entries()){
  const r=rows[i];
  assert.equal(r.id,t.id);
  const options=[t.question,t.history,'D'];
  const a=await route(study,...options), b=await route(final,...options);
  for(const j of [a,b])assert.deepEqual(j.turn.ids,r.ids);
  const base=await a.finish(r.raw),updated=await b.finish(r.raw);
  assert.equal(r.display,base.display);
  assert.equal(!!base.verified,r.verified);
  assert.deepEqual(base.raw,updated.raw);
  assert.deepEqual(r.grade,reply(t,r.reader,base));
  const change=updated.display!==r.display;
  if(change){
    assert(updated.revisionWarning&&base.verified&&!updated.verified);
    assert.equal(updated.status,'clarify');
    assert.deepEqual(updated.evidence,[]);
    assert(updated.display.endsWith('?'));
  }
  const grade=reply(t,r.reader,updated);
  for(const k in r.grade){
    before[k]=(before[k]||0)+Number(r.grade[k]);
    after[k]=(after[k]||0)+Number(grade[k]);
  }
  output.push({id:t.id,change,prior:r.display,display:updated.display,warning:updated.revisionWarning,grade});
}
const result={drafts:digest(src),guard:digest(new URL('../review.mjs',import.meta.url)),
  code:digest(new URL(import.meta.url)),before,after,changed:output.filter(x=>x.change).map(x=>x.id),output};
locked(resolve(d,'review.json'),result);
console.log('Before',before,'After',after,'Changes',result.changed);
