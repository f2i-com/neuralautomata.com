import {vocab} from '../experiments/conversation/weights.mjs';
import {parse} from '../experiments/conversation/lexicon.mjs';
import {protectedTurn} from '../experiments/discourse/protect.mjs';
import {applyTurn} from '../experiments/conversation/turns.mjs';

export const example='Mira lives in Hobart and works as a nurse. Her dog is called Pip. Niko lives in Darwin. Tell me about Mira.';
export const hint='Try “I live in Sydney and work as a chef.” Then ask “What do you remember about me?”';
const who=name=>name==='You'?'me':name;
const belongs=name=>name==='You'?'my':name+'’s';
export const profile=name=>'Tell me about '+who(name)+'.';
export function controlText(name,topic,value){
  const mine=name==='You';
  if(topic==='preference'){
    if(value)return (mine?'I like ':name+' likes ')+value+'.';
    return mine?'What do I like?':'What does '+name+' like?';
  }
  const field=belongs(name)+' '+topic;
  return value?field+' is '+value+'.':'What is '+field+'?';
}

// A small set of interface replies. These never write memory or answer
// factual questions. All facts in a profile come from separate model reads.
export function smallTalk(text){
  const s=text.trim().toLowerCase().replace(/[!?.]+$/,'').trim();
  if(/^(hi|hello|hey|hello there|hi recall|hey recall|good morning|good evening)$/.test(s))
    return 'Hello! Tell me two things about someone, for example “Mira lives in Hobart and works as a nurse.”';
  if(/^(thanks|thank you|thanks heaps|cheers|thank you very much)$/.test(s))
    return 'You’re welcome. Ask for a summary or tell me what changed.';
  if(/^(help|what can you do|how does this work|examples|what can i ask)$/.test(s))
    return 'I can remember short facts about people. Try “Mira’s favourite book is Dune.” Then ask “Tell me about Mira.” For a correction, give the new value.';
  return '';
}
export function prepare(text,lex){
  const plan=parse(text,lex,vocab);
  const last=plan.turns.at(-1);
  // Only writing a fact allocates a permanent topic. A read of a fresh
  // topic can temporarily address the next unused column.
  const novel=last.kind==='ask'&&!lex.topics.includes(last.topic)&&
    !plan.turns.some(t=>t.kind==='teach'&&t.topic===last.topic);
  return {...plan,novel,text};
}
function fact(name,topic,value){
  const self=name==='You';
  if(topic==='city')return name+(self?' live in ':' lives in ')+value+'.';
  if(topic==='preference')return name+(self?' like ':' likes ')+value+'.';
  const owner=self?'Your':name+'’s';
  if(topic==='job'){
    const article=/^[aeiou]/i.test(value)?'an ':'a ';
    return name+(self?' work as ':' works as ')+article+value+'.';
  }
  if(topic==='pet')return owner+' pet is called '+value+'.';
  if(topic==='food'||topic==='colour')topic='favourite '+topic;
  return owner+' '+topic+' is '+value+'.';
}
const known=r=>(r.token>=20&&r.token<32||r.token>=88&&r.token<140)&&r.word!=='Unknown';

export async function runMessage(model,plan,first,mask,adaptive,guard,count){
  const {turns,lex}=plan;
  let result,tokens=0,writes=0,unavailable=0,damaged=0;
  const finalWrite=turns.filter(t=>t.kind==='teach').at(-1);
  const last=turns.at(-1);
  const read=async turn=>{
    const r=await protectedTurn(applyTurn,model,turn,lex,first,mask,adaptive,guard,count+writes+1,turn===finalWrite);
    first=false;tokens+=r.tokens;
    return r;
  };
  const lines=[];
  for(const turn of turns){
    if(turn.kind==='summary'){
      const key=turn.ref?79:12+lex.names.indexOf(turn.name);
      for(const [i,topic] of lex.topics.entries()){
        const r=await read({...turn,kind:'ask',topic,ids:[4,5,key,80+i,3]});
        if(r.needsRepair)damaged++;
        else if(r.unavailable)unavailable++;
        else if(known(r))lines.push(fact(turn.name,topic,r.word));
      }
    }else{
      result=await read(turn);
      if(turn.kind==='teach')writes++;
    }
  }
  if(plan.novel)lex.topics.pop();
  if(!lex.focus)model.focus.fill(0);
  const prefix=writes?'Stored '+writes+(writes===1?' fact. ':' facts. '):'';
  const reply={lex,tokens,writes,name:last.name,topic:last.topic,question:last.text,
    detail:lex.focus?(last.ref?'Pronoun · ':'In focus · ')+last.name:'Several people · use a name',
    answer:'—',score:'Ask a question',bank:-1,left:'Memory cells'};
  if(last.kind==='summary'){
    const n=lines.length;
    return {...reply,answer:n+(n===1?' fact':' facts'),score:'Profile',left:'Reading all topics',
      note:prefix+(n?lines.join(' '):'I couldn’t retrieve any facts about '+who(last.name)+'.')+
        (unavailable?' Some topics are unavailable because all current copies were lost.':'')+
        (damaged?' Some topics need repair. Press Repair and try again.':'')};
  }
  const {bank,power,prob}=result;
  reply.bank=bank;
  reply.left=(writes&&last.kind==='teach'?'Writing':'Reading')+' · '+(power*100).toFixed(1)+'%';
  reply.detail+=' · '+last.topic;
  if(last.kind==='teach'){
    const note=turns.length===1?fact(last.name,last.topic,last.value):prefix.trim();
    return {...reply,value:last.value,note:note+' Try “'+profile(last.name)+'”'};
  }
  if(result.needsRepair)return {...reply,answer:result.word,score:'Copy found',
    note:prefix+'The cell used for this answer is missing. Try Ask with repair to read a surviving copy.'};
  if(result.unavailable)return {...reply,answer:'Unavailable',score:'No current copy',
    note:prefix+'The latest answer is unavailable. No current copy survived for this topic. Teach that detail again.'};
  const missing=mask.some(Boolean);
  const note=known(result)?fact(last.name,last.topic,result.word):
    'I don’t know '+(last.name==='You'?'your':last.name+'’s')+' '+last.topic+' from the cells I can read.';
  return {...reply,answer:known(result)?result.word:'Unknown',score:(prob*100).toFixed(1)+'% model score',
    note:prefix+note+(adaptive?' Temporary repair took '+result.rounds+' rounds. Your saved cells are unchanged.':
      missing?' Some cells are missing. Try Ask with repair.':
      prob<.5?' That prediction has a low score.':'')};
}
