'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {respond}=require('../frozen/runtime.cjs');
const dev=require('../kit28/observations/live-2.7.json');
const kit=require('../kit28/condition/inputs.json');
const initial=()=>({history:[],lessons:[],patterns:[],memories:[],profile:ChatProfiles.presets[0]});
function replay(turns){
 const s=initial(),out=[];
 for(const {id,role,text,questionsAllowed} of turns){
  if(role!=='user'||s.history.some(t=>t.id===id)){out.push({ask:false,text:null}); continue}
  const m={message:text,turnId:id,questionsAllowed};
  const original=ChatApp.initialReply(s,m),a=respond(s,m);
  s.history.push({role,text,id},{role:'assistant',...a,id:'a'+id});
  out.push({input:text,initial:original.text,text:a.text,primary:a.primary,by:a.plan.selectedBy,context:a.plan.contextReply,evidence:a.plan.evidence,ask:/which test (?:failed|slipped)/i.test(a.text)});
 }
 return out;
}
const rows=dev.scorePrompts.rows.map(([b,t])=>replay([dev.scorePrompts.setup.replace('{baseline}',b),t].map((text,i)=>({text,role:'user',id:String(i+1)}))));
const lessons=[],kettle=[];
for(const n of [1,2]){
 const [phrase,primary]=dev.kettle['lesson'+n];lessons.push({phrase,primary,id:'l'+n});
 kettle.push(dev.kettle['probes'+n].map(([message])=>{
 const s={...initial(),lessons},adapter=ChatLearning.learn(lessons,message),a=respond(s,{message});
 return {message,adapter,text:a.text,primary:a.primary,used:a.plan.adapter?.used===true};
 }));
}
const scenarios=kit.map(r=>replay(r.turns));
const sweep=[];
for(let base=0;base<=10;base++)for(let n=0;n<=10;n++){
 const turns=[dev.scorePrompts.setup.replace('{baseline}',base+' out of 10'),'I got '+n+' out of 10.'];
 const a=replay(turns.map((text,i)=>({text,role:'user',id:String(i+1)})));
 sweep.push({base,n,ask:a[1].ask});
}
const file=__dirname+'/../results/base.json',result={rows,kettle,scenarios,sweep};
if(process.argv.includes('--verify'))assert.deepEqual(JSON.parse(JSON.stringify(result)),JSON.parse(fs.readFileSync(file)));
else fs.writeFileSync(file,JSON.stringify(result,null,2)+'\n');
console.log(rows.map(x=>[x[1].initial,x[1].text,x[1].context?.consumed]));
console.log(kettle[0].at(-1),sweep.filter(r=>r.ask).length);
