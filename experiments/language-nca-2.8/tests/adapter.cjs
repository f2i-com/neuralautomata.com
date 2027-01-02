'use strict';
// Test transport. All language decisions and visible text come from the app.
const {respond}=require('../chat/runtime.cjs');
const empty=()=>({gate:ChatGuard.empty(),seen:[],history:[]});
function step(state,turn,options={}){
 const current=state.gate.rules.at(-1)?.status||'none';
 if(state.seen.includes(turn.id))return {state,decision:'duplicate',status:current,ask:false,evidence:[],text:null};
 const s=structuredClone(state);s.seen.push(turn.id);
 if(turn.role!=='user'||turn.imported||turn.attachment){
  const {decision,status,ask,evidence,state:gate}=ChatGuard.step(s.gate,turn);s.gate=gate;
  return {state:s,decision,status,ask,evidence,text:null};
 }
 const {id:turnId,text:message,questionsAllowed,sequence,stale}=turn;
 const a=respond({...s,owner:'demo',workspace:'private',sessionId:'one',memories:[],lessons:[],patterns:[],profile:ChatProfiles.presets[options.voice||0]},
   {turnId,message,questionsAllowed,sequence,stale,writer:options.writer,policy:options.policy});
 s.gate=a.nextGate;
 s.history.push({role:'user',id:turnId,text:message},{...a,role:'assistant',id:'reply-'+turnId});
 const g=a.plan.guard,ask=g?.decision==='ask';
 return {state:s,decision:g?.decision||'inactive',status:g?.status||current,ask,
  evidence:ask?a.plan.evidence.map(e=>e.turnId):[],text:a.text,plan:a.plan};
}
module.exports={empty,step};
