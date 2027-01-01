// Post-study display check. A literal span can be genuine and out of date.
// This check can ask for a fresh statement. It cannot select a replacement,
// edit a draft, change reader inputs or write to approved or temporary memory.
import {prepare as study,finish as original} from './chat.mjs';
export {workspace,generate,sentence,TURN_LIMIT,acknowledgeFact} from './chat.mjs';

const fold=s=>' '+(s.normalize('NFC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)||[]).join(' ')+' ';
const mentions=(s,name)=>!!name&&s.includes(fold(name));

// One inserted, dropped, substituted or transposed letter in a cue.
// Never fuzzy-match a person or propose an answer based on a spelling guess.
function near(a,b){
  if(Math.abs(a.length-b.length)>1)return false;
  if(a===b)return true;
  if(a.length>b.length)return near(b,a);
  let j=0;
  while(j<a.length&&a[j]===b[j])j++;
  if(a.length!==b.length)return a.slice(j)===b.slice(j+1);
  return a.slice(j+1)===b.slice(j+1)||
    (a[j]===b[j+1]&&a[j+1]===b[j]&&a.slice(j+2)===b.slice(j+2));
}
const possible=(s,words)=>s.trim().split(' ').some(t=>words.some(w=>near(t,w)));
function titleChange(s){
  if(/\b(?:rename|renamed|renaming|retitled|replaced the (?:name|title)|changed (?:its|the|my|our) (?:name|title))\b/.test(s))return true;
  if(/\b(?:title|name|project)\b/.test(s)&&possible(s,['renamed','retitled']))return true;
  if(/\b(?:title|name)\b/.test(s)&&/\b(?:actually|correction|instead|now|switched|finally)\b/.test(s)
     &&/\b(?:is|s|to|reads|says|became|be) \w/.test(s))return true;
  return /\b(?:decided on|settled on|going with|gone with|switched to|changed it to|chose|picked)\b/.test(s)
     &&/\b(?:instead|title|name|calling it)\b/.test(s);
}
function cityChange(s,edge){
  if(!mentions(s,edge.subject))return false;
  const correction=/\b(?:wrong|correction|actually|mistake|incorrect|meant|update|sorry)\b/.test(s);
  if(/\b(?:moved|relocated|moving|transferred) (?:back |over )?(?:to|from|out of) \w/.test(s))return true;
  if(/\b(?:lives?|living|resides?|residing|based|settled) in \w/.test(s))return true;
  return correction&&/\b(?:in|from|to) \w/.test(s)&&possible(s,['lives','moved','living']);
}

export function warning(history,t){
  if(!['C','D'].includes(t.mode)||t.status!=='verified')return null;
  for(const edge of t.evidence||[]){
    const {source,sourceTurn,relation,value}=edge;
    if(source!=='visible'||!Number.isInteger(sourceTurn)||sourceTurn<0||
       !['project','city'].includes(relation))continue;
    for(let i=history.length-1;i>sourceTurn&&i>=history.length-64;i--){
      const q=history[i][0].trim();
      if(!q||q.endsWith('?'))continue;
      const s=fold(q);
      if(mentions(s,value)&&!/\b(?:from|instead|wrong|no longer|not|changed|replaced)\b/.test(s))continue;
      if(relation==='project'?titleChange(s):cityChange(s,edge))return {sourceTurn:i,relation};
    }
  }
  return null;
}
export async function prepare(input,mode,opt={}){
  const t=await study(input,mode,opt);
  const caution=!opt.contextOff&&warning(input.history||[],t);
  return caution?{...t,revisionWarning:caution}:t;
}
export async function finish(t,raw,live){
  const result=await original(t,raw,live);
  if(!t.revisionWarning||result.stale||!result.verified)return result;
  const checked=t.revisionWarning.relation==='project'?
    'I may have missed a change. What’s the current project name?':
    'I may have missed a move. Could you confirm the person and their current city?';
  const reason='A later message may change the earlier detail. Please confirm it before I use it.';
  return {...result,revisionWarning:t.revisionWarning,status:'clarify',reason,verified:false,checked,
    origin:'Clarification',failure:reason,evidence:[],bound:null,value:null,copyPlan:null,focus:null};
}
