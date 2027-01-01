// Optional preflight. Build the set of requests before seeing candidate outputs.
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {lab,route} from '../../v64/eval/engine.mjs';
import {lines,jsonl,json,digest,dataHash} from '../../eval/io.mjs';
import {prompt} from '../../released.mjs';
import * as reader from '../../v70/review.mjs';

const [archive,out,flag]=process.argv.slice(2);
if(flag&&flag!=='--reader')throw Error('Expected optional --reader flag.');
const requests=[];
for(const suite of ['legacy','routed','fresh','reserved','held','contrast','diversity','social69','matched','live','sustained','thread']){
 const file=suite==='legacy'?resolve(archive,'release',suite,'candidate.jsonl'):resolve(archive,'review',suite+'.jsonl');
 for(const {key,family,ids,question,supplied} of lines(file))requests.push({suite,key,family,ids,question,supplied});
}
for(const t of lines(resolve(out,'reserved.jsonl'))){
 const {ids}=(await route(reader,t.question,t.history)).turn;
 requests.push({suite:'fixed71',key:t.group+'-'+t.side,family:t.family,ids,question:t.question,supplied:t.history});
}
assert.equal(requests.length,9312);
if(flag==='--reader'){
 // Prepare the new inputs on the same public transcripts without loading
 // either writer. Independent histories are checked during the full run.
 const modules=['chat.mjs','context.mjs','state.mjs','gate.mjs','gate-weights.mjs'];
 const sign=()=>Object.fromEntries(modules.map(k=>[k,digest(resolve(lab,'v71',k))]));
 const signature=sign(),current=await import('../chat.mjs'),report={};
 const approvals=new Map(lines(resolve(archive,'release/legacy/cases.jsonl')).map(t=>[t.id,t.approvals]));
 const controls=Object.groupBy(requests,r=>r.suite);
 for(const [suite,rows] of Object.entries(controls)){
   if(suite==='legacy')continue;
   for(const gate of suite==='fixed71'?['learned','heuristic','always','never']:['learned']){
     const stat=report[suite+'/'+gate]={rows:rows.length,changed:0,reminders:0,spans:0,focus:0};
     for(const r of rows){
       const auth=suite==='routed'?approvals.get(r.key.split('/')[1]):[];
       const options=gate==='learned'?{}:{gate};
       const t=(await route(current,r.question,r.supplied,'D',auth,options)).turn;
       const c=t.context,g=c?.gate;
       if(g){
         assert(['send','withhold'].includes(g.decision));
         if(g.source!=='policy'){
           assert.equal(g.source,gate);
           if(gate==='learned')assert(Number.isFinite(g.score)&&g.score>=0&&g.score<=1);
           if(gate==='always')assert.equal(g.decision,'send');
           if(gate==='never')assert.equal(g.decision,'withhold');
         }
       }
       if(c?.active){
         stat.reminders++;
         assert.equal(r.supplied[c.sourceTurn][0].slice(c.start,c.end),c.text,r.key);
         assert(t.formatted.includes(c.cue)&&c.cue.includes(c.text),r.key);
         if(!t.focus){
           assert.equal(t.status,'creative',r.key);
           assert.equal(t.evidence.length,0,r.key);
         }
       }
       for(const key of ['first','current','previous','project','detail']){
         const s=t.thread?.[key];
         if(!s)continue;
         assert.equal(r.supplied[s.sourceTurn][0].slice(s.start,s.end),s.text,r.key);
         stat.spans++;
       }
       if(t.focus&&t.evidence.length){
         stat.focus++;
         const e=t.evidence[0],u=r.supplied[e.sourceTurn][0];
         assert.equal(e.source,'visible',r.key);
         assert.equal(u.slice(e.start,e.end),e.span,r.key);
         assert.equal(u.slice(e.valueSpan.start,e.valueSpan.end),e.valueSpan.text,r.key);
       }
       if(['sustained','thread','fixed71'].includes(suite)){
         const input=prompt(t.formatted,t.history);
         assert.deepEqual(input.tokens,t.ids,r.key);
         assert.equal(input.omitted,0,r.key);
       }
       stat.changed+=Number(dataHash(r.ids)!==dataHash(t.ids));
       requests.push({...r,ids:t.ids,gate});
     }
     console.log(suite,gate,stat);
   }
 }
 assert.equal(requests.length,16712);
 assert.deepEqual(sign(),signature);
 json(resolve(out,'reader-audit.json'),{signature,report});
}
jsonl(resolve(out,'preflight.jsonl'),requests);
