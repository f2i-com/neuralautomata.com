// Two readers, each tested with both writers. Strip removes the single
// reminder line from the writer input, keeping the original checker intact.
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {digest,locked,jsonl,lines} from '../../eval/io.mjs';
import {lab,route} from '../../v64/eval/engine.mjs';
import * as old from '../../v70/review.mjs';
import * as next from '../chat.mjs';
import {prompt} from '../../released.mjs';
import {cases} from '../../v70/tips/cases.mjs';
import {validate} from '../../v70/tips/score.mjs';

const labels=['off','strip','on'];

function makeInputs(t,turn,label){
 const {group,side,gap}=t;
 assert.equal(turn.question,t.question);
 assert(!turn.overflow);
 assert.deepEqual(turn.history,t.history.slice(t.history.length-turn.history.length));
 const visible=turn.history.some(([q])=>q===t.gold.issue);
 assert.equal(visible,gap==='near');
 const active=!!turn.context?.active;
 const c=turn.context;
 const exact=active&&c.sourceTurn===1&&c.start===0&&c.end===t.gold.issue.length&&c.text===t.gold.issue;
 let formatted=turn.formatted;
 if(active){
   assert.equal(t.history[c.sourceTurn][0].slice(c.start,c.end),c.text);
   assert.equal(formatted,turn.cue+'\n'+t.question);
   const line='\nEarlier: '+c.text;
   assert(turn.cue.endsWith(line));
   if(label==='strip')formatted=turn.cue.slice(0,-line.length)+'\n'+t.question;
 }
 const {tokens:ids,omitted}=prompt(formatted,turn.history);
 assert.equal(omitted,0);
 if(!active||label!=='strip')assert.deepEqual(ids,turn.ids);
 else assert(ids.length<turn.ids.length);
 const sent=exact&&formatted.includes('\nEarlier: '+t.gold.issue+'\n');
 assert.equal(sent,label!=='strip'&&exact);
 return {group,side,gap,label,visible,active,exact,sent,
   reminder:active?{text:c.text,sourceTurn:c.sourceTurn,start:c.start,end:c.end}:null,
   action:turn.action,readerStatus:turn.status,history:turn.history,formatted,ids};
}

export async function prepare(out){
 const tests=cases();
 validate(tests);
 const io=k=>resolve(out,k);
 function freezeRows(file,data){
   if(existsSync(io(file)))assert.deepEqual(lines(io(file)),data);
   else jsonl(io(file),data);
   return digest(io(file));
 }
 const inputs={off:[],strip:[],on:[]},jobs={off:[],strip:[],on:[]};
 for(const t of tests){
   const prior=await route(old,t.question,t.history);
   const off=await route(next,t.question,t.history,'D',[],{contextOff:true});
   const on=await route(next,t.question,t.history);
   assert.deepEqual(makeInputs(t,prior.turn,'off'),makeInputs(t,off.turn,'off'));
   assert.deepEqual(off.turn.history,on.turn.history);
   jobs.off.push(off);jobs.on.push(on);jobs.strip.push(on);
   for(const label of labels){
     const input=makeInputs(t,jobs[label].at(-1).turn,label);
     inputs[label].push(input);
     // At distance, the only possible difference in writer input between
     // the two sides is the reader-supplied line, when present.
     if(label==='strip'&&t.gap==='far'&&t.side===1)assert.deepEqual(input.ids,inputs[label].at(-2).ids);
   }
   jobs.off.at(-1).control=prior;
 }
 const files=['tips/inputs.mjs','../v70/tips/cases.mjs','../v70/tips/score.mjs','tips/run.mjs',
   '../v70/lessons70.py','lessons71.py','chat.mjs','context.mjs','gate.mjs','gate-weights.mjs','state.mjs','../v70/context.mjs','../v69/review.mjs','../v70/review.mjs','../v70/chat.mjs','../v69/choice.mjs',
   '../v69/policy.mjs','../v64/eval/engine.mjs','../v66/eval/inference.mjs','../eval/io.mjs','../released.mjs'];
 const freeze={count:tests.length,hobbies:24,greedy:true,mode:'D',history:'fixed',seed:0,
   challenge:freezeRows('cases.jsonl',tests),prompts:freezeRows('inputs.jsonl',labels.flatMap(k=>inputs[k])),
   source:Object.fromEntries(files.map(k=>[k,digest(resolve(lab,'v71',k))]))};
 locked(io('freeze.json'),freeze);
 return {tests,jobs,inputs,freeze};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const {freeze,inputs}=await prepare(process.argv[2]);
  console.log('Frozen',freeze.challenge,freeze.prompts);
  for(const gap of ['near','far']){
    const rows=inputs.on.filter(r=>r.gap===gap);
    console.log(gap,rows.length,{visible:rows.filter(r=>r.visible).length,active:rows.filter(r=>r.active).length,
      exact:rows.filter(r=>r.exact).length,misses:rows.filter(r=>!r.exact).map(r=>r.group+'.'+r.side)});
  }
}
