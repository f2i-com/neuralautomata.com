// Local response choice conditions the writer. Only the existing reader can verify facts.
import {prepare as read,finish as checked} from '../v68/review.mjs';
import {claims} from '../v65/memory.mjs';
import {clauses,refuse} from '../v65/entities.mjs';
import {prompt,encode} from '../released.mjs';
import {fingerprint} from '../memory.mjs';
import {predict} from './choice.mjs';
import {bindSpans,applySpans} from './spans.mjs';
export {workspace,generate,sentence,TURN_LIMIT,acknowledgeFact} from '../v68/review.mjs';

function choose(t,opt){
  if(!['C','D'].includes(t.mode)||t.status!=='creative'||t.topic||t.missingHint||t.evidence.length||
      t.events?.length||opt.historyOff||opt.choiceOff||opt.intentOff||opt.rulesOff||opt.cueOff||opt.missing)return t;
  const q=t.question;
  if(refuse.test(q)||clauses(q).some(({span})=>claims(span).length))return t;
  const choice=predict(q);
  const keep=reason=>({...t,choice:{...choice,reason}});
  const action=choice.action==='suggest'?'advise':choice.action==='greet'?'acknowledge':choice.action;
  const clean=q.toLowerCase().replaceAll('’',"'").trim();
  const mixed=t.action==='listen'&&action==='ask'&&!t.intent.noQuestions&&
    /^no (?:tips|advice|suggestions|ideas)[, .!-]+(?:please )?(?:just |only )?(?:ask me\b|(?:a |one )(?:single )?question\b)/.test(clean);
  const fixed=!mixed&&['explicit','earlier instruction','greeting','achievement'].includes(t.intent.source);
  if((fixed&&action!==t.action)||t.action==='switch'||(t.intent.noQuestions&&['ask','advise'].includes(action)))
    return keep('Keep the existing instruction.');
  if(choice.features<2||choice.confidence<(fixed||mixed ? .48 : .68))return keep('Insufficient confidence.');
  if(!fixed&&action==='close'&&!/\b(?:leav\w*|go|goodbye|bye|night|heading out|see you|catch you|talk soon|signing off|run)\b/i.test(q))
    return keep('No sign-off.');
  if(!fixed&&action==='advise'&&!/\b(?:try|suggest\w*|recommend\w*|tips?|ideas?|advic\w*|advis\w*|step|pointer|should|help|start|begin)\b/i.test(q))
    return keep('No clear request for a suggestion.');
  if(!fixed&&action==='ask'&&!/\b(?:ask\w*|question\w*|curious|follow.up|want to know)\b/i.test(q))
    return keep('No clear invitation to ask.');
  if(!fixed&&action==='listen'&&!/\b(?:hear|listen\w*|vent|finish|interrupt\w*|quiet|pause|space|without (?:tips|questions|advice)|no (?:tips|questions|ideas|advice))\b/i.test(q))
    return keep('No clear request to listen.');
  const cue='['+choice.label+']',formatted=cue+'\n'+q;
  const cost=encode(formatted).length-encode(q).length;
  const {tokens:ids,omitted}=prompt(formatted,t.history);
  if(cost<0||cost>t.reserve||ids.length>160||omitted)return keep('No room for the action cue.');
  const text=t.history.map(([u,a])=>'User: '+u+'\nAssistant: '+a+'\n').join('')+'User: '+formatted+'\nAssistant:';
  const intent=fixed?t.intent:{...t.intent,action,condition:true,source:mixed?'explicit':'choice',confidence:choice.confidence,
    reason:'Response choice based on the current message.'};
  return {...t,intent,action,choice:{...choice,active:true,cue,changed:t.cue!==cue||t.action!==action},
    cue,ids,cost,wanted:cost,overflow:false,formatted,prompt:text,
    fingerprint:fingerprint([t.state,ids,t.status,t.evidence,action])};
}
export async function prepare(input,mode,opt={}){
  const start=performance.now();
  let base=await read(input,mode,opt);
  // A future obligation is not a farewell. Bound this override to a plain
  // statement with no other explicit request, verified fact or closing.
  if(['C','D'].includes(mode)&&!opt.choiceOff&&!opt.intentOff&&!opt.rulesOff&&!opt.historyOff&&
      base.status==='creative'&&base.action==='close'&&
      /^i (?:have|need) to go to (?:work|school|class|the office) (?:tomorrow|next week|on \w+)[.! ]*$/i.test(base.question.trim())){
    const formatted=base.question,{tokens:ids}=prompt(formatted,base.history);
    const intent={action:'acknowledge',confidence:1,source:'schedule',reason:'A future plan.',condition:false};
    const choice={...predict(formatted),reason:intent.reason};
    base={...base,choice,intent,action:intent.action,ids,formatted,cue:'',cost:0,wanted:0,overflow:false,
      prompt:base.history.map(([u,a])=>'User: '+u+'\nAssistant: '+a+'\n').join('')+'User: '+formatted+'\nAssistant:',
      fingerprint:fingerprint([base.state,ids,base.status,base.evidence,intent.action])};
  }
  const t=bindSpans(base.intent?.source==='schedule'?base:choose(base,opt),input,opt);
  return {...t,ms:performance.now()-start};
}
export async function finish(t,raw,live){
  return applySpans(t,raw,await checked(t,raw,live));
}
