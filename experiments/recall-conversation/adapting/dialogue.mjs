import {reason} from '../chains/reason.mjs';
import {question} from '../prose/read.mjs';
import {askAbout,fields,same} from '../story/board.mjs';
import {reply} from '../story/reply.mjs';
import {chat} from '../social/model.mjs';

function route(result,kind='Memory'){
  const steps=result.steps||[{...result.q,value:result.current?.value}];
  return {
    label:result.kind==='clarify'?'Needs a fact':kind,reply:result.text,q:result.q,
    path:steps.map((r,i)=>[i+1,r.subject,r.relation,r.value||'unknown'].join(' · ')).join('\n'),
    note:result.reason||'Checked each step against the current map.',intent:'memory'
  };
}

export async function respond({text,history=[],board,learner,tick,free=false,generate,seed=1}){
  text=text.trim();
  if(!text||text.length>320)throw Error('Use a message of 1 to 320 characters.');
  const multi=await reason(board,text,tick);
  if(multi)return route(multi,multi.steps.length+' memory reads');
  const entries=board.entries(),names=[...new Set(entries.map(row=>row.subject))];
  const direct=question(text);
  if(direct)return route(await reply(board,text,{tick}));
  const last=history.at(-1);
  const follow=/^(?:and|how about|what about) (.+?)[?.!]?$/i.exec(text);
  if(follow&&last?.q){
    const person=names.find(n=>same(n,follow[1]));
    const field=follow[1].toLowerCase().replace(/^(?:his|her|their|the) /,'');
    const q=person?{...last.q,subject:person}:fields.includes(field)?{...last.q,relation:field}:null;
    if(q)return route(await reply(board,askAbout(q),{tick}),'Follow-up');
  }
  const learned=learner.infer(text,names);
  if(learned){
    const message=route(await reply(board,askAbout(learned),{tick}),'Learned wording');
    message.note='Your examples mapped this question to “'+learned.relation+'”. '+message.note;
    return message;
  }
  const tokens=text.toLowerCase().split(/[^\p{L}\d]+/u);
  const named=names.some(n=>tokens.includes(n.toLowerCase()));
  if((named||/\b(?:friend['’]s|friend of)\b/i.test(text))&&(/\?|^(?:what|who|where|when|how|which|tell|show|why)\b/i.test(text)))
    return {label:'Needs clarification',intent:'fallback',reply:'Which saved detail would you like? Try asking about a city, job, friend, pet, instrument or hobby.',note:'You can also teach me a new expression.'};
  // Dialogue models receive only recent casual conversation. Each route
  // returns display text and has no method for approving a proposed fact.
  const recent=[];
  for(const item of history.slice(-4)){
    if(item.intent==='memory'||item.intent==='fallback')recent.length=0;
    else recent.push({user:item.user,reply:item.reply,intent:item.intent});
  }
  if(free){
    const r=await generate(text,recent,seed);
    return {reply:r.text||'The model stopped before finishing a reply. Try a different opening.',
      label:'Free reply',intent:'free',tokens:r.tokens,scores:r.scores,prompt:r.prompt,note:'Generated one token at a time without an approved answer list. No facts saved.',
      path:r.tokens.length+' generated tokens'+(r.ended?'':' · length limit')};
  }
  const r=chat(text,recent,seed);
  return {reply:r.text,label:r.intent==='fallback'?'Try rephrasing':'Everyday',intent:r.intent,
    path:'Topic · '+r.intent+(r.contextUsed?' · follow-up':''),
    note:r.generated?'The model generated a reply that matched a reviewed sentence for this topic.':'The conversation model used a reviewed fallback for this topic.'};
}
