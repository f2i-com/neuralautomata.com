// Separate no-cell requests. Run with --baseline to record the historical control.
import assert from 'node:assert/strict';
import {generate} from '../core.mjs';
const lab=process.argv.includes('--baseline')?'../v63/':'./';
const {native}=await import(lab+'native.mjs');
const {prepare,finish,workspace}=await import(lab+'chat.mjs');
const w=await workspace(),model=await native(),errors=[];
for(const [yes,no] of [['Monday','Friday'],['Friday','Monday']]){
  for(const phrase of ['It is '+yes+', not '+no+'.','It is not '+no+' but '+yes+'.']){
    for(const mode of 'ABCD'){
      const t=await prepare({question:'What is the day now?',history:[[phrase,'Okay.']],snapshot:w.snapshot()},mode);
      const raw=await generate(t,model);
      const a=await finish(t,raw,w.snapshot());
      const correct=raw.status==='ok'&&new RegExp('\\b'+yes+'\\b','i').test(raw.text)&&!new RegExp('\\b'+no+'\\b','i').test(raw.text);
      const proof='AB'.includes(mode)||(a.verified&&a.value===yes&&a.evidence.some(e=>e.value===yes));
      const row={mode,phrase,yes,raw:raw.text,correct,proof,checked:a.checked,origin:a.origin};
      console.log(JSON.stringify(row));
      if(!(correct&&proof))errors.push(row);
    }
  }
}
if(lab==='./')assert.deepEqual(errors,[]);
else console.log('6.3 failures',errors.length);
