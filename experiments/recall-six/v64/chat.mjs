import {prepare as read,finish as check} from './reader.mjs';
import {decide,repair} from './intent.mjs';
import {trace,eventQuery,graph} from './events.mjs';
import {prompt,encode} from '../released.mjs';
import {fingerprint} from '../memory.mjs';
export {workspace,sentence,TURN_LIMIT} from './reader.mjs';
export {generate} from '../core.mjs';

function format(t,prefix){
  const full=prefix?prefix+'\n'+t.question:t.question;
  const wanted=encode(full).length-encode(t.question).length;
  const p=prompt(full,t.history);
  t.overflow=wanted>t.reserve||!!p.omitted;
  t.cost=t.overflow?0:wanted;
  t.wanted=wanted;
  t.formatted=t.overflow?t.question:full;
  const actual=t.overflow?prompt(t.question,t.history):p;
  if(actual.omitted||actual.tokens.length>160)throw Error('Writer input overflow');
  t.ids=actual.tokens;
  t.prompt=t.history.map(([q,a])=>'User: '+q+'\nAssistant: '+a+'\n').join('')+'User: '+t.formatted+'\nAssistant:';
  if(t.overflow)t.cue='';
}
export async function prepare(input,mode,opt={}){
  const start=performance.now();
  const t=await read(input,mode,opt);
  t.cue='';
  if(mode==='A'){
    t.action='';t.intent={source:'disabled',confidence:0,reason:'Unchanged question'};
    t.parser={mode:'disabled',ms:0,frames:[]};
    return t;
  }
  const h=opt.historyOff?[]:input.history||[];
  const query=eventQuery(t.question);
  if(query&&!opt.eventsOff){
    if(mode==='C'||mode==='D'){
      Object.assign(t,trace(h,t.question,opt));
      format(t,t.status==='verified'?t.prefix:'');
    }else{
      Object.assign(t,{plan:{type:'event',expected:'unavailable'},status:'unknown',evidence:[],value:null,reason:'Direct cells cannot establish a sequence of transfers.'});
      format(t,'');
    }
  }else if(!opt.eventsOff&&mode!=='B'&&/\b(?:may|will|hopes?|hoped|lent|gave|handed)\b/i.test(t.question)&&!t.question.includes('?')){
    t.events=graph([[t.question,'']]).nodes.map(r=>({...r,sourceTurn:h.length,id:'event/'+h.length+'/'+r.start}));
  }
  t.intent=decide(t,h,opt);
  t.action=t.intent.action;
  if(t.action&&!['answer','clarify'].includes(t.action)&&t.plan.type!=='event'){
    Object.assign(t,{plan:{type:'creative',expected:'conversation',anchor:'',relations:[]},status:'creative',
      evidence:[],reason:'Conversation',value:null});
    if(!opt.cueOff&&t.intent.condition)t.cue='['+t.action+']';
    format(t,t.cue);
  }
  t.ms=performance.now()-start;
  t.fingerprint=fingerprint([t.state,t.ids,t.status,t.evidence,t.action]);
  return t;
}
const normal=s=>s.trim().normalize('NFC').toLowerCase().replaceAll('’',"'").replace(/[.!]$/,'');
export async function finish(t,raw,live){
  const event=t.plan.type==='event';
  // Pass temporary evidence around the field renderer, but still check
  // the workspace revision, cancelled status and completed generation.
  const checked=await check(event?{...t,status:'creative',plan:{type:'creative'},evidence:[]}:t,raw,live);
  if(checked.stale||!['ok','empty'].includes(raw.status)||t.mode==='A')return checked;
  if(event){
    if(t.status!=='verified')return {...t,raw,verified:false,checked:t.reason,origin:t.status==='clarify'?'Clarification':'Unknown',failure:t.reason,stale:false};
    const verified=raw.status==='ok'&&[t.exact,t.value].some(s=>normal(s)===normal(raw.text));
    return {...t,raw,verified:true,checked:verified?raw.text:t.exact,origin:verified?'Verified writer':'Checked from evidence',
      failure:verified?'':'Draft differs from the supported event path.',stale:false};
  }
  if(t.status==='creative'&&raw.status==='ok'){
    const correction=repair(t,raw);
    if(correction)return {...checked,checked:correction,origin:'Instruction repair',failure:'The draft missed the requested '+t.action+' response.',verified:false};
  }
  return checked;
}
