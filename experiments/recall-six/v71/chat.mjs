// Same writer and graph APIs as 7.0. contextOff means the complete prior
// release, including its original reminder and display review.
import {prepare as previous,finish as check} from '../v70/review.mjs';
import {contextualize,proofHash} from './context.mjs';
export {workspace,generate,sentence,TURN_LIMIT,acknowledgeFact} from '../v70/review.mjs';

export async function prepare(input,mode,opt={}){
  const {contextOff,...controls}=opt;
  const start=performance.now();
  const t=await previous(input,mode,controls);
  if(contextOff||!['C','D'].includes(mode)||opt.missing||opt.rulesOff||
     opt.historyOff||opt.intentOff||opt.cueOff)return t;
  return {...contextualize(t,input,controls),ms:performance.now()-start};
}

function intact(t){
  const ref=t.focus.ref,e=t.evidence[0];
  if(!ref||!e||t.evidence.length!==1||t.focus.check!==proofHash(t))return false;
  const i=ref.start-e.start;
  return e.source==='visible'&&e.sourceTurn===ref.sourceTurn&&e.start===ref.spanStart&&
    e.end===ref.spanEnd&&e.span===ref.span&&e.value===ref.text&&e.value===t.value&&
    e.valueSpan.start===ref.start&&e.valueSpan.end===ref.end&&e.valueSpan.text===ref.text&&
    i>=0&&ref.end<=e.end&&e.span.slice(i,ref.end-e.start)===ref.text;
}
function allowed(t){
  const v=t.focus.kind==='subject'?t.value.replace(/^my /i,'your '):t.value;
  if(t.focus.kind==='project')return ['You called it '+v+'.','You named it '+v+'.',
    'It’s called '+v+'.',"It's called "+v+'.','The name is '+v+'.','The project is called '+v+'.',v,v+'.'];
  if(t.focus.type==='question')return ['What got you interested in '+v+'?','How did you get into '+v+'?',
    'How did you get started with '+v+'?','What drew you to '+v+'?','What do you enjoy about '+v+'?',
    'What would you like to try next with '+v+'?','What do you like about '+v+'?','How is '+v+' going?'];
  return ['You mentioned '+v+'.','You were talking about '+v+'.','It was '+v+'.',
    'We talked about '+v+'.','We were talking about '+v+'.',v,v+'.'];
}
export async function finish(t,raw,live){
  if((t.focus&&t.focus.type!=='clarify'&&!intact(t))||
    (!t.focus&&t.evidence.some(e=>e.id?.startsWith('conversation/')))){
    const reason='The topic source changed. Please ask again.';
    return {...t,raw,checked:reason,origin:'Clarification',failure:reason,stale:true,
      status:'clarify',verified:false,evidence:[],value:null};
  }
  const r=await check(t,raw,live);
  if(!t.focus||t.focus.type==='clarify'||r.stale||!r.verified)return r;
  if(raw.status!=='ok'||!raw.text.trim())return {...r,verified:false,checked:'No completed reply.',
    origin:'Incomplete',failure:'The writer returned no usable draft.'};
  // The ordinary checker has already validated the workspace revision and
  // the completed turn. Only literal forms supported by the cited span pass.
  const forms=allowed(t),valid=raw.status==='ok'&&forms.includes(raw.text.trim());
  return {...r,checked:valid?raw.text:forms[0],origin:valid?'Verified writer':'Checked from evidence',
    failure:valid?'':'The draft did not match the exact user wording and requested answer type.'};
}
