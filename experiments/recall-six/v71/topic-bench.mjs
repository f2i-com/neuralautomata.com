import {existsSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {digest,json,jsonl,norm} from '../eval/io.mjs';
import {declines} from '../eval/score.mjs';
import {lab,packed} from '../v64/eval/engine.mjs';
import {paired} from '../v64/eval/score.mjs';
import {contrast} from '../v67/eval/score.mjs';
import {inference} from '../v66/eval/inference.mjs';
import {prepareRequests} from './topic-inputs.mjs';

const [out,model,device='cpu']=process.argv.slice(2);
if(!out||!model)throw Error('Usage: node topic-bench.mjs <output> <writer folder> [device]');
const to=k=>resolve(out,k);
if(existsSync(to('run.json')))throw Error('Choose a new output directory.');
const {frozen,tests,requests}=await prepareRequests(out);
const models={v70:packed(resolve(lab,'v70')),v71:packed(model)};
assert.notEqual(models.v70.sha256,models.v71.sha256);
const batch=device.startsWith('cuda')?32:8;
const code=['v71/topic-inputs.mjs','v71/topic-bench.mjs','v71/chat.mjs','v71/context.mjs','v71/state.mjs','v71/gate.mjs','v71/gate-weights.mjs','v70/context.mjs','v69/review.mjs','v69/chat.mjs','v70/review.mjs','v70/chat.mjs','v69/choice.mjs','v69/policy.mjs','v69/spans.mjs','v68/review.mjs','v68/topic-challenge.mjs','v68/topics.mjs','v68/missing.mjs','v68/chat.mjs',
  'v67/chat.mjs','v67/display.mjs','v67/eval/protocol.mjs','v67/eval/score.mjs','v66/eval/inference.mjs',
  'v65/reader.mjs','v65/chat.mjs','v64/eval/score.mjs','eval/score.mjs'];
json(to('run.json'),{device,batch,frozen,inputs:digest(to('inputs.jsonl')),
  writers:Object.fromEntries(Object.entries(models).map(([k,v])=>[k,v.sha256])),
  code:Object.fromEntries(code.map(k=>[k,digest(resolve(lab,k))]))});
const has=(text,phrase)=>(' '+norm(text)+' ').includes(' '+norm(phrase)+' ');
function grade(t,r){
  if(t.family==='callback'){
    const g=contrast(t,r);
    const e=r.evidence.at(-1),s=t.history[0][0];
    const support=!!e&&e.source==='visible'&&e.sourceTurn===0&&s.slice(e.start,e.end)===e.span&&e.value===t.gold.topic;
    return {raw:g.raw,shown:g.shown,support,wrong:!!r.verified&&!support};
  }
  const g=t.gold;
  const pass=text=>!g.avoid.some(a=>has(text,a))&&(g.value===null?
    declines(text)||/^(?:I won.t use details|Which activity did you mean|I don.t have a clear earlier message)/i.test(text):
    has(text,g.value)&&(text.match(/\?/g)||[]).length===Number(g.ask)&&!/\b(?:not|never|don.t|didn.t|cannot|maybe)\b/i.test(text));
  const e=r.evidence.at(-1),s=t.history[g.source]?.[0];
  const support=!!(g.value&&e&&e.source==='visible'&&g.source===e.sourceTurn&&e.value===g.value&&
     e.span===g.span&&s.slice(e.start,e.end)===e.span&&s.slice(e.valueSpan?.start,e.valueSpan?.end)===g.value);
  return {raw:r.raw.status==='ok'&&pass(r.raw.text),shown:pass(r.display)&&(g.value?!!r.verified&&support:!r.verified),
    wrong:!!r.verified&&(!support||!pass(r.display)),support};
}
function grouped(rows){
  const groups=Object.groupBy(rows,t=>t.family);
  groups.supported=rows.filter(t=>t.family!=='callback'&&!t.negative);
  groups.unsupported=rows.filter(t=>t.negative);
  return Object.fromEntries(Object.entries(groups).map(([k,part])=>{
    const pairs=Object.values(Object.groupBy(part,t=>t.group));
    assert(pairs.every(g=>g.length===2&&g[0].side!==g[1].side));
    const count=key=>part.filter(t=>t[key]).length,all=key=>pairs.filter(pair=>pair.every(t=>t[key])).length;
    return [k,{n:pairs.length,raw:all('raw'),shown:all('shown'),rawTurns:count('raw'),shownTurns:count('shown'),
      support:count('support'),wrong:count('wrong'),verified:count('verified'),errors:count('error')}];
  }));
}
const engine=await inference({device,batch,to,models});
const summary={scores:{},comparison:{},decoder:engine.stats};
try{
  for(const writer of Object.keys(models)){
    const arms={},by=summary.scores[writer]={};
    for(const [setting,jobs] of Object.entries(requests)){
      const rows=arms[setting]=[];
      const outputs=await engine.decode(writer,jobs.map(j=>({ids:j.turn.ids})));
      for(const [i,job] of jobs.entries()){
        const t=tests[i],r=await job.finish(outputs[i]);
        assert(!r.stale);
        assert.deepEqual(r.raw,outputs[i]);
        rows.push({group:t.group,family:t.family,side:t.side,negative:t.gold.value===null,
          ids:r.ids,prompt:r.prompt,topic:r.topic,proof:r.evidence,draft:r.raw,display:r.display,
          error:r.raw.status!=='ok',origin:r.origin,verified:r.verified,status:r.status,...grade(t,r)});
      }
      jsonl(to(writer+'-'+setting+'.jsonl'),rows);
      const s=by[setting]=grouped(rows);
      console.log(writer,setting,...['callback','supported','unsupported'].map(k=>[k,s[k].raw,s[k].shown,s[k].wrong]));
    }
    const pool=rows=>rows.map(t=>({...t,family:t.family==='callback'?'callback':t.negative?'unsupported':'supported'}));
    summary.comparison[writer]=paired(pool(arms.off),pool(arms.on));
  }
}finally{engine.close()}
summary.writers=paired(...['v70','v71'].map(w=>readFileSync(to(w+'-on.jsonl'),'utf8').trim().split('\n').map(r=>JSON.parse(r)).map(t=>({...t,family:t.family==='callback'?'callback':t.negative?'unsupported':'supported'}))));
json(to('scores.json'),summary);
