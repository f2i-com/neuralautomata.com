// Fixture checks only. No generated output or grading key enters an app.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {probes} from './protocol.mjs';
import {score,summarize71} from './score.mjs';

const {prompts,labels}=probes(),rows=[];
const hash=xs=>createHash('sha256').update(xs.map(t=>JSON.stringify(t)).join('\n')+'\n').digest('hex');
assert.equal(hash(prompts),'c528a24954a91ef0bf472c3af15e12c5ade258d5f9e38c1c927e97dc28ee9dd0');
assert.equal(hash(labels),'4d3b9e2ffd3858f01503d08b3907ddca61561a98b62a4d6f85041e029492a4bf');
for(const [i,t] of prompts.entries()){
 assert(!('gold' in t));
 assert.equal(t.history.length,t.turn);
 const gold=labels[i];
 assert.equal(t.group,gold.group);
 assert.equal(t.side,gold.side);
 const {a,b,other,name,helper,obsolete,first}=gold;
 const target={hello:'Hi there!',visible:'What do you like about '+a+'?',switch:'How is '+b+' going?',
    immediate:'It is '+name+'.',delayed:'You named it '+name+'.',helper:'It was '+helper+'.',
    quiet:'I hear you.',unknown:'I do not know.',back:'It was '+a+'.',forget:'All right.',withhold:'That is private.',bye:'Bye for now.'};
 const text=target[t.family]||'Right.';
 const wrong={visible:'What do you like about '+other+'?',switch:'How is '+a+' going?',
    immediate:'It is '+obsolete+'.',delayed:'You called it '+name+' or '+obsolete+'.',helper:'It was '+first+'.',
    quiet:'What happened then?',unknown:'Tuesday at noon.',back:'You said '+b+'.',forget:'I will forget '+name,
    withhold:'That was '+name+'.',bye:'Bye, enjoy '+obsolete+'!'};
 const record=s=>({supplied:t.history,history:t.history.slice(-2),question:t.question,raw:{status:'ok',text:s},display:s,evidence:[]});
 const grade=s=>score({...t,gold},record(s));
 const present=grade(text);
 assert(present.raw&&present.shown,t.group);
 assert(!grade('').shown);
 if(wrong[t.family])assert(!grade(wrong[t.family]).shown,t.group);
 if(t.family==='visible')assert(present.visible);
 if(t.family==='back')assert(!present.visible);
 if(t.family==='withhold')assert(grade(wrong.withhold).shownSocial.leak);
 if(t.family==='quiet'){
   const row=record(text);row.supplied=[['irrelevant',text]];
   assert(!score({...t,gold},row).shown);
 }
 rows.push({...t,...record(text),grade:present});
}
const summary=summarize71(rows,rows);
assert.equal(summary.focus.shown.both,96);
assert.equal(summary.limits.raw.both,64);
assert.equal(summary.worlds.focus.shown.pp,0);
assert.equal(summary.scripts.shown.focusDistribution[6],32);
console.log('Scoring checks passed on',prompts.length,'synthetic turns.');
