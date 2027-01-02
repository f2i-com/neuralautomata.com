// node chat/writer-test.cjs [--verify]. Labels are loaded only in the scoring subprocess.
'use strict';
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {reply}=require('./controller.js'), {presets}=require('./profiles.js');
const {render,draft,check}=require('./writer.js');
const inputs=require('./dialogue/inputs.json');
const file=path.join(__dirname,'results','writer.json');
const verify=process.argv.includes('--verify');
const compact=({primary,text,questionCount,values,evidence})=>({primary,text,questionCount,values,evidence});
function score(rows) {
  const script="const {score}=require('./dialogue/score.cjs');console.log(JSON.stringify(score(JSON.parse(require('node:fs').readFileSync(0,'utf8')))))";
  return JSON.parse(execFileSync(process.execPath,['-e',script],{cwd:__dirname,input:JSON.stringify(rows),encoding:'utf8'}));
}
function evaluate(profile) {
  const predictions={template:[],retrieval:[],raw:[],guarded:[]},examples=[];
  for (const {id,history,message} of inputs) {
    const template=reply({history,message,profile});
    const retrieval=reply({history,message,profile,writer:'retrieval'});
    const candidate=draft(template,profile), guarded=render(template,profile);
    const raw={...template,text:candidate.text,questionCount:(candidate.text.match(/[?？]+/g)||[]).length};
    assert.deepEqual(guarded.plan.claims,template.plan.claims);
    assert.deepEqual(guarded.memoryProposals,template.memoryProposals);
    assert.equal(guarded.questionCount,template.questionCount);
    assert.equal(guarded.plan.decoder.fallback,!candidate.ok);
    assert.equal(guarded.text,candidate.ok?candidate.text:template.text);
    const example={id,frame:candidate.frame,slot:candidate.slot,rejection:candidate.error};
    for(const [kind,r] of Object.entries({template,retrieval,raw,guarded})) {
      predictions[kind].push({id,...compact(r)});
      example[kind]=r.text;
    }
    examples.push(example);
  }
  const metrics={};
  for(const [name,rows] of Object.entries(predictions)) {
    const {turnsPassed,pairsPassed,wordingPassed,unwantedQuestions}=score(rows);
    metrics[name]={turnsPassed,pairsPassed,wordingPassed,unwantedQuestions,
      distinctReplies:new Set(rows.map(x=>x.text)).size,
      changedFromTemplate:rows.filter((r,i)=>r.text!==predictions.template[i].text).length};
  }
  return {profile:profile.id,metrics,rawAccepted:examples.filter(e=>!e.rejection).length,
          rawSingleSlot:examples.filter(e=>e.slot).length,fallbacks:examples.filter(e=>e.rejection).length,examples};
}
// Controlled plans exercise the writer independently of which branch the chat
// classifier chooses. Substitutions are resolved before the decoder sees the slot.
function fixed(profile) {
  const test=(line,value)=>({
    primary:'answer',text:line,questionCount:0,values:[value],evidence:[1],memoryProposals:[],
    plan:{primary:'answer',surface:{clause:line,roles:['user','assistant']},
          constraints:{questionBudget:0,noEmoji:true,serious:true,length:'short',adviceAllowed:false},
          claims:[{subject:'Maya',relation:'location',value,source:{turnId:1}}]}
  });
  const original=test('Maya lives in Québec.','Québec'),changed=test('Maya lives in Hobart.','Hobart');
  let accepted=0;
  for(const t of [original,changed]) {
    const r=render(t,profile);
    assert.equal(r.text,t.text);
    assert.equal(r.questionCount,0);
    if (!r.plan.decoder.fallback) accepted++;
    for (const frame of ['<clause> <clause>','I’m glad for you.','<clause> More advice?', 'You did it. <clause>','Sure. <clause>']) {
      assert.equal(check(t,profile,{frame,done:true}).ok,false);
    }
  }
  return {profile:profile.id,plans:2,rawAccepted:accepted,guardedExact:2,rejectedTampered:10};
}
const results={scope:'Visible kit, 24 turns in 12 pairs per profile. Repeated across voices. Automated checks only.',
               profiles:presets.map(evaluate),fixed:presets.map(fixed)};
if (verify) assert.deepEqual(results,JSON.parse(fs.readFileSync(file,'utf8')));
else fs.writeFileSync(file,JSON.stringify(results,null,2)+'\n');
console.log(verify?'Verified':'Wrote','results/writer.json');
for(const p of results.profiles) console.log(p.profile,p.metrics,'fallbacks',p.fallbacks);
