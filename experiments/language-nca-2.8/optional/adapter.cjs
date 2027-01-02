'use strict';
require('../chat/runtime.cjs');require('../controls/first.js');
const {predict,number}=require('./model.cjs');
const empty=()=>({gate:ChatGuard.empty(),seen:[]});
const narrow=/\b(?:i|my|score|scored|mark|marks|result|achieved|earned|got|awarded|clocked|landed)\b/i;
const veto=/["“”?]|\b(?:said|claims?|told|according|wrote|heard|maybe|if|might|could|imagine|suppose|didn['’]t|never|not|yesterday|previous|friend|we|our|she|he|his|her|they|their)\b/i;
function proposal(model,t){
 const text=t.text;
 // No rewriting of commands, rule definitions, withdrawals, user constraints
 // or other metrics. Hosts still supply source eligibility and event order.
 if(t.role!=='user'||t.imported||t.stale||t.attachment||t.suppressed||t.forgotten||
    ChatGuard.isConditional(text)||/\b(?:ask|questions?|remind|cancel|task|withdraw|listen|stock|temperature|appointment|meeting|inventory)\b/i.test(text))
  return null;
 const matches=text.match(number);
 if(matches?.length!==1||!narrow.test(text))return null;
 const token=matches[0],parsed=ChatGuard.measure(token,'score');
 // Pass malformed scales to the original parser. It owns range validation.
 if(!parsed)return null;
 return {...predict(model,text),token,parsed,veto:veto.test(text)};
}
function evaluate(state,t,mode,model){
 if(state.seen.includes(t.id))return {state,decision:'duplicate',status:state.gate.rules.at(-1)?.status||'none',ask:false,evidence:[],reason:'repeated event'};
 let transformed=t,estimate;
 if(mode==='learned'||mode==='checked'||mode==='extension'&&!ChatGuard.observe(t.text)){
  estimate=proposal(model,t);
  if(estimate){
   const accept=estimate.current&&!(mode!=='learned'&&estimate.veto);
   transformed={...t,text:accept?'I scored '+estimate.token:'.'};
  }
 }
 const g=ChatGuard.step(state.gate,transformed);
 const {status,decision,ask,evidence}=g;
 return {state:{gate:g.state,seen:[...state.seen,t.id]},decision,status,ask,evidence:ask?evidence:[],traceEvidence:evidence,
  reason:g.trace.reason,event:g.state.recent?.id===t.id&&g.state.recent.subject==='score'?g.state.recent.value:null,compared:g.trace.truth??null,
  extracted:estimate&&{label:estimate.label,p:+estimate.p.toFixed(5),current:estimate.current,veto:estimate.veto,token:estimate.token},
  observedText:t.text,evaluatorInput:transformed.text};
}
module.exports={evaluate,empty,step:(state,t)=>evaluate(state,t,'learned',require('./weights.json'))};
