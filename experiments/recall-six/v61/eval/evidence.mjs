// Post-hoc diagnostic. The writer and labels are unavailable to the copy
// baseline. The strict grader sees the labels only after choosing its text.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {lines,json,norm,digest} from '../../eval/io.mjs';
import {render} from '../../language.mjs';
import {grade,pairSummary} from '../../eval/score.mjs';

const [baseline,trained]=process.argv.slice(2);
if(!trained)throw Error('Pass baseline and trained output directories.');
assert.equal(digest(resolve(baseline,'main-requests.jsonl')),digest(resolve(trained,'main-requests.jsonl')));
function measure(folder){
  const at=f=>lines(resolve(folder,f+'.jsonl'));
  const labels=new Map(at('labels').map(l=>[l.id,l]));
  const notes=[];
  const rows=at('main').filter(r=>r.mode==='D'&&r.family!=='intent').map(r=>{
    const prefix=r.formatted.slice(0,-r.question.length).trimEnd();
    assert.ok(prefix.length>0&&!r.overflow);
    const last=prefix.split(/(?<=[.!?]) +/u).at(-1);
    assert.equal(last,render(r.evidence.at(-1)));
    const text=r.raw.text;
    const label=labels.get(r.id);
    const mark=grade(text,label),naive=grade(last,label);
    if(mark!=='pass')notes.push({key:r.key,mark,raw:text,checked:r.checked,copy:last});
    return {world:r.world,side:r.side,seed:r.seed,family:r.family,depth:r.evidence.length,
      raw:mark==='pass',verbatim:text===last,folded:norm(text)===norm(last),literal:norm(text)===norm(r.value),
      copy:naive==='pass',verified:r.origin==='Verified writer'};
  });
  const groups={...Object.groupBy(rows,r=>r.family),multi:rows.filter(r=>r.family==='reset'&&r.depth>1),overall:rows};
  const summary={};
  for(const [name,xs] of Object.entries(groups)){
    const col=summary[name]={sides:xs.length,worlds:xs.length/2};
    for(const field of ['raw','verbatim','folded','literal','copy','verified']){
      col[field]={sides:xs.filter(x=>x[field]).length,
        pairs:pairSummary(xs.map(x=>({...x,raw:x[field]}))).raw};
    }
  }
  return {summary,notes};
}
const result={test:'Exploratory. Copy the final complete sentence from the formatted prefix in combined mode. No model, labels or user history used to choose the copied text.',
  original:measure(baseline),trained:measure(trained)};
json(resolve(trained,'evidence-copy.json'),result);
console.log(result.trained.summary);
