// Local CPU decoder. Keep each supported statement indivisible: an accepted
// frame contains one clause and only a reviewed, action-compatible social cue.
(function(root) {
'use strict';
const profiles = root.ChatProfiles || require('./profiles.js');
function load() {
  if (!root.ChatWords && typeof require !== 'undefined') require('./words.js');
  const m = root.ChatWords;
  if (m?.version !== 1 || m.traits.join() !== profiles.order.join())
    throw Error('The writer and personality formats are incompatible.');
  return m;
}
function mv(matrix,v,bias) {
  return matrix.map((row,i) => {
    let n = bias ? bias[i] : 0;
    for (let j=0; j<v.length; j++) n += v[j] * row[j];
    return n;
  });
}
const questions = s => (s.match(/[?？]+/g)||[]).length;
function decode(answer,profile,m=load()) {
  const {primary,plan} = answer;
  const c = plan.constraints, roles = plan.surface.roles;
  const input = [...m.actions.map(a=>a===primary), ...profiles.vector(profile),
    c.serious,c.length==='short',c.noEmoji,c.questionBudget>0,primary==='advise',primary==='answer',
    roles.at(-2)==='user',roles.at(-1)==='assistant',true,true].map(Number);
  const w=m.weights;
  const context=mv(w['context.weight'],input,w['context.bias']);
  let prev=1, state=context.map(()=>0), done=false;
  const out=[];
  for(let i=0; i<m.steps; i++) {
    const recurrent=mv(w['loop.weight'],state);
    const embedding=w['token.weight'][prev];
    state=context.map((x,j)=>Math.tanh(x+embedding[j]+recurrent[j]));
    const logits=mv(w['head.weight'],state,w['head.bias']);
    prev=logits.indexOf(Math.max(...logits));
    if (prev===2) { done=true; break; }
    out.push(m.tokens[prev]);
  }
  return {frame:out.join(' '),done};
}
function check(answer,profile,draft,m=load()) {
  const {frame,done}=draft, {primary,plan}=answer;
  const {constraints:c,surface}=plan;
  const once = frame.split('<clause>').length===2;
  const text = frame.replaceAll('<clause>',()=>surface.clause);
  const list=m.frames[primary] || [];
  let error=null;
  if (!done || !once) error='slot';
  else if (!list.includes(frame)) error='action';
  else if (questions(text)!==c.questionBudget || (primary==='advise' && !c.adviceAllowed)) error='budget';
  else if (primary==='answer' && (!plan.claims.length || !plan.claims.every(f=>f.source))) error='support';
  else if ((c.serious || c.length==='short' || profile.traits.formality>=.75) && frame!=='<clause>') error='tone';
  else if ((c.noEmoji || profile.traits.emoji_frequency<.25) && /\p{Extended_Pictographic}/u.test(frame)) error='emoji';
  else if (primary==='clarify' && /, <clause>/.test(frame) && /^[A-Z]/.test(surface.clause)) error='capitalisation';
  return {text,frame,error,ok:error===null,slot:once};
}
function draft(answer,profile) {
  const m=load();
  return check(answer,profile,decode(answer,profile,m),m);
}
function render(answer,profile) {
  const raw=draft(answer,profile);
  // No rejected text is retained. One deterministic fallback is enough when
  // decoding is greedy: rerunning the same input would repeat the rejected frame.
  const text=raw.ok ? raw.text : answer.text;
  return {...answer,text,questionCount:questions(text),plan:{...answer.plan,
    writer:raw.ok?'learned':'template',decoder:{fallback:!raw.ok,reason:raw.error}}};
}
root.ChatWriter=Object.freeze({render,draft,check});
if(typeof module!=='undefined') module.exports=root.ChatWriter;
})(globalThis);
