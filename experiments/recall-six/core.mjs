import {answer,prompt,encode} from './released.mjs';
import {workspace,clone,fingerprint,provider} from './memory.mjs';
import {interpret,render} from './language.mjs';
import {resolve,check} from './resolve.mjs';
export {encode};
const now=()=>globalThis.performance?.now?.()??Date.now();
export async function generate(t,model,{stopped=()=>false,progress=()=>{},timeout=90000}={}){
  const at=now();
  let part,firstMs=null;
  const row=(status,error='')=>({status,text:part?.text||'',tokens:part?.tokens||[],ms:now()-at,firstMs,error});
  try{
    const q=t.formatted;
    if(prompt(q,t.history).tokens.join()!==t.ids.join())throw Error('Snapshot does not match writer input.');
    const measured={reset:()=>model.reset(),async step(...args){
      const predicted=await model.step(...args);
      if(args[2]&&firstMs===null)firstMs=now()-at;
      return predicted;
    }};
    const next=await answer(measured,{question:q,history:t.history,seed:t.seed});
    do{
      if(stopped())return row('cancelled');
      if(now()-at>timeout)return row('timeout');
      part=await next();
      if(stopped())return row('cancelled');
      if(now()-at>timeout)return row('timeout');
      progress(part.text);
    }while(!part.done);
    return row(part.text.trim()?'ok':'empty');
  }catch(e){return row(/timeout|timed out/i.test(e.message)?'timeout':'error',e.message)}
}
export {workspace};
export async function prepare(input,mode,opt={}){
  if(!['A','B','C','D'].includes(mode)||opt.full&&mode!=='A')throw Error('Invalid comparison mode');
  const question=input.question,seed=input.seed||0;
  if(typeof question!=='string'||!question.trim())throw Error('Enter a question.');
  const turns=clone(input.history||[]);
  const history=opt.historyOff?[]:turns.slice(-12);
  const length=prompt(question,[]).tokens.length;
  const reserve=opt.full?0:Math.min(48,160-length);
  if(!opt.full)while(history.length&&prompt(question,history).omitted+prompt(question,history).tokens.length+reserve>160)history.shift();
  const before=prompt(question,history);
  const memory=mode==='B'||mode==='D';
  const snapshot=memory?clone(input.snapshot):null;
  const parsed=interpret(history,question);
  const at=now();
  const result=await resolve(mode,parsed,snapshot,opt);
  const ms=now()-at;
  const evidence=result.status==='verified'?result.evidence.slice():[];
  if(opt.shuffle)evidence.reverse();
  const intro=evidence.map(render).join(' ');
  let formatted=intro?intro+'\n'+question:question;
  const wanted=encode(formatted).length-encode(question).length;
  const overflow=wanted>reserve;
  if(overflow)formatted=question;
  const visible=prompt(formatted,history);
  if(!opt.full&&visible.omitted)throw Error('History exceeded controlled budget.');
  const text=history.map(([u,a])=>'User: '+u+'\nAssistant: '+a+'\n').join('')+'User: '+formatted+'\nAssistant:';
  const revision=snapshot?.revision??null;
  const state=snapshot?fingerprint([snapshot.check,snapshot.pendingKeys||[],snapshot.kvEntries]):null;
  const t={...result,mode,question,formatted,history,seed,ids:visible.tokens,prompt:text,
    dropped:turns.length-history.length,clipped:before.omitted,omitted:before.omitted,cost:overflow?0:wanted,wanted,overflow,reserve,
    plan:opt.goldPlan||parsed.plan,revision,ms,state,fingerprint:fingerprint([state,visible.tokens,result]),
    control:{kv:!!opt.kv,missing:!!opt.missing}};
  return clone(t);
}
export async function finish(t,raw,liveSnapshot){
  let stale=false;
  if(t.mode==='B'||t.mode==='D'){
    const s=liveSnapshot;
    stale=!s||s.revision!==t.revision||fingerprint([s.check,s.pendingKeys||[],s.kvEntries])!==t.state;
    if(!stale){
      const rows=t.evidence.filter(r=>r.source==='cell'||r.source==='kv');
      if(rows.length){
        const get=await provider(s,t.control);
        for(const r of rows){
          const now=await get(r.subject,r.relation);
          if(!now||now.id!==r.id||now.value!==r.value||now.revision!==r.revision||now.generation!==r.generation)stale=true;
        }
      }
    }
  }
  if(stale)return {mode:t.mode,question:t.question,status:'clarify',evidence:[],value:null,
    raw:{text:'',status:'stale',tokens:[],ms:raw.ms},checked:'Memory changed. Please ask again.',verified:false,
    reason:'Memory changed',origin:'Clarification',stale:true};
  if(['cancelled','timeout','error'].includes(raw.status))
    return {...t,raw,checked:'No completed reply.',verified:false,origin:raw.status,stale:false};
  return {...t,raw,...check(t,raw),stale:false};
}
