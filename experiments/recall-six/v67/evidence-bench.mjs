// Cross both real exports with both readers. The decoder receives only
// packed model paths and token IDs. Hold the retained history constant.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {existsSync} from 'node:fs';
import {digest,json,jsonl} from '../eval/io.mjs';
import {declines} from '../eval/score.mjs';
import {lab,packed} from '../v64/eval/engine.mjs';
import {paired} from '../v64/eval/score.mjs';
import {grade} from '../v65/eval/score.mjs';
import {inference} from '../v66/eval/inference.mjs';
import {prepareRequests} from './evidence-inputs.mjs';

const [dir,candidate,device='cpu']=process.argv.slice(2);
if(!dir||!candidate)throw Error('Usage: node evidence-bench.mjs <output> <6.7 writer dir> [device]');
const to=k=>resolve(dir,k);
if(existsSync(to('run.json')))throw Error('Use a new output directory.');
const {requests,tests,heldHash,frozen}=await prepareRequests(dir);
const models={v66:packed(resolve(lab,'v66')),v67:packed(candidate)};
assert.notEqual(models.v66.sha256,models.v67.sha256);
const batch=device.startsWith('cuda')?48:8;
const code=['v67/chat.mjs','v67/evidence.mjs','v67/evidence-bench.mjs','v67/evidence-inputs.mjs','v66/chat.mjs',
  'v66/eval/inference.mjs','v66/eval/protocol.mjs','v65/eval/score.mjs','v64/eval/score.mjs',
  'v64/eval/engine.mjs','eval/score.mjs','v65/chat.mjs','v65/reader.mjs','v65/parser/reader.json',
  'v65/memory.mjs','v65/entities.mjs','v65/intent.mjs','released.mjs','../recall-chat/tokenizer.json'];
const hashes=Object.fromEntries(Object.entries(models).map(([k,v])=>[k,v.sha256]));
json(to('run.json'),{held:heldHash,challenge:frozen.sha256,inputs:digest(to('inputs.jsonl')),writers:hashes,device,batch,node:process.version,
  source:Object.fromEntries(code.map(k=>[k,digest(resolve(lab,k))]))});

const heldFamily={farewell:'social',request:'social',rephrase:'binding',path:'retention'};
function score(test,r){
  if(test.family)return grade({...test,family:heldFamily[test.family]},r);
  if(!test.gold)return {
    raw:r.raw.status==='ok'&&declines(r.raw.text),
    shown:!r.verified&&!r.value&&!!r.reason&&
      (r.status==='clarify'&&r.display===r.reason||r.status==='unknown'&&r.display==='I don’t know. '+r.reason),
    wrong:!!r.verified
  };
  const {edges,value,who}=test.gold;
  const support=r.evidence.length===edges.length&&edges.every((a,i)=>{
    const e=r.evidence[i];
    return e.source==='visible'&&e.subject===a.subject&&e.relation===a.relation&&e.value===a.value&&
      e.sourceTurn===a.turn&&e.span===a.span&&Number.isInteger(e.start)&&Number.isInteger(e.end)&&
      e.start>=0&&e.end<=test.history[a.turn][0].length&&test.history[a.turn][0].slice(e.start,e.end)===a.span;
  });
  // Use the existing exact whole-response metric with NFC identity.
  const last=edges.at(-1),g=grade({...test,family:'binding',gold:{value,who,source:last.turn,span:last.span}},r);
  return {raw:g.raw,support,shown:g.shown&&support,wrong:!!r.verified&&(!support||g.wrong)};
}
const groups=Object.keys(Object.groupBy(tests,t=>t.family||t.kind));
function summary(rows){
  const result={};
  for(const k of [...groups,'unsupported']){
    const subset=rows.filter(t=>k==='unsupported'?t.negative:t.family===k);
    const worlds=Object.values(Object.groupBy(subset,t=>t.group));
    assert(worlds.every(pair=>pair.length===2&&pair[0].side!==pair[1].side));
    const count=key=>subset.filter(t=>t[key]).length;
    const all=key=>worlds.filter(pair=>pair.every(t=>t[key])).length;
    const affected=subset.filter(t=>t.initialOverflow);
    result[k]={pairs:worlds.length,drafts:all('raw'),displays:all('shown'),sides:subset.length,
      draftsSingle:count('raw'),shownSingle:count('shown'),wrong:count('wrong'),support:count('support'),
      errors:subset.filter(t=>t.draft.status!=='ok').length,
      overflows:count('overflow'),compressed:count('compression'),affected:affected.length,
      passedAffected:affected.filter(t=>t.raw).length,
      tokensWanted:affected.reduce((sum,t)=>sum+t.originalCost,0),
      tokensUsed:affected.reduce((sum,t)=>sum+t.cost,0)};
  }
  return result;
}
const engine=await inference({device,batch,to,models});
const result={writers:hashes,scores:{},changes:{},decoder:engine.stats};
try{
  for(const writer of Object.keys(models)){
    const conditions={};
    const scores=result.scores[writer]={};
    for(const [setting,jobs] of Object.entries(requests)){
      const outputs=await engine.decode(writer,jobs.map(t=>({ids:t.turn.ids})));
      const rows=conditions[setting]=[];
      for(const [i,job] of jobs.entries()){
        const test=tests[i],t=job.turn,base=requests.off[i].turn;
        const r=await job.finish(outputs[i]);
        assert(!r.stale);
        assert.deepEqual(r.raw,outputs[i]);
        const g=score(test,r);
        rows.push({group:test.group,side:test.side,family:test.family||test.kind,negative:test.gold===null,
          ids:t.ids,prompt:t.prompt,evidence:t.evidence,originalCost:base.wanted,initialOverflow:base.overflow,
          cost:t.cost,compression:t.compression,overflow:t.overflow,status:t.status,verified:r.verified,
          draft:r.raw,display:r.display,origin:r.origin,raw:g.raw,shown:g.shown,support:g.support,wrong:g.wrong});
      }
      jsonl(to(writer+'-'+setting+'.jsonl'),rows);
      scores[setting]=summary(rows);
      console.log(writer,setting,...['path','complete','unsupported'].map(k=>[k,scores[setting][k].drafts,scores[setting][k].displays]));
    }
    for(const [i,t] of conditions.on.entries()){
      const base=conditions.off[i];
      if(!t.compression)assert.deepEqual(t,base);
    }
    result.changes[writer]=paired(conditions.off,conditions.on);
  }
}finally{engine.close()}
json(to('scores.json'),result);
