import {recall} from './model.mjs';
import {vocab} from './weights.mjs';
import {newLexicon} from './turns.mjs';
import {parseClaims} from './attribution.mjs';
import {damage as scatter} from './repair.mjs';
import {copyLedger,createLedger,dumpLedger,restoreLedger,invalidate} from '../discourse/protect.mjs';
import {readClaim,writeClaim,dumpClaims,restoreClaims,applyMask,repairPairs,disputes,question} from './claims.mjs';
import {emptyTrust,copyTrust,restoreTrust,ratings,recommend,changeStatus,pace} from './trust.mjs';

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
    return 'I can remember short facts about people. Try “Mira’s favourite book is Dune.” Then ask “Tell me about Mira.” If reports disagree, choose an answer. To correct it, try “Actually, Mira lives in Perth.”';
  return '';
}
export function prepare(text,lex){
  const plan=parseClaims(text,lex,vocab);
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

const norm=s=>s.normalize('NFC').trim().replace(/[‘’]/g,"'").replace(/\s+/g,' ').replace(/[.!?]+$/,'').toLowerCase();
function clarify(text,p){
  if(!p||text.length>480)return;
  const input=norm(text);
  if(/^(?:(?:i(?:'m| am) )?(?:unsure|not sure)|neither(?: one)?|i (?:don't|do not) know|skip|later|leave it(?: open)?|unsure|not yet|not now)$/.test(input))return {defer:true};
  const prefix=/^(?:(?:actually|no|yes|please|neither|i meant to say|i meant|i mean|it is|it's|choose|keep|go with|use|i choose|i think it is|confirm|the answer is)[,:]? ){1,3}/i;
  const clean=text.normalize('NFC').replace(/[‘’]/g,"'").trim().replace(/\s+/g,' ').replace(/[.!]+$/,'');
  const value=clean.replace(prefix,'').replace(/,? please$/i,'');
  const answer=norm(value);
  const choice=p.choices.find(c=>norm(c.word)===answer);
  if(choice)return choice;
  if(/^(?:(?:the )?(?:first|1st|former)(?: one| option)?|1|option (?:one|1)|a)$/.test(answer))return p.choices[0];
  if(/^(?:(?:the )?(?:second|2nd|latter)(?: one| option)?|2|option (?:two|2)|b)$/.test(answer))return p.choices[1];
  const matches=p.choices.filter(c=>norm(c.source)===answer.replace(/(?:'s(?: right)?| is right| was right| is correct| was correct)$/,''));
  if(matches.length===1)return matches[0];
  // A new short value requires an explicit correction. Full statements
  // and reports still go through the ordinary grammar with their subject.
  if(/^(?:actually|neither|i meant|i mean|confirm|it is|it's|the answer is)\b/i.test(clean)&&
     clean!==value&&!/[?.,;:!]|\b(?:is|says?|said|lives?|works?|likes?|prefers?|moved|has|reports?|claims?|told|or|and|but|maybe|unsure|not|no)\b/i.test(value))
    return {word:value};
}

function clarification(s,turn,r,base,prefix=''){
  const [a,b]=r.choices;
  const c=s.book.get(r.bank);
  const policy=r.full?{reason:'extra'}:recommend(s.trust,turn.topic,r.choices,c.review,c.original);
  const {reason,leader,best}=policy;
  const provisional=reason==='offer';
  const review=provisional?'offer':reason==='audit'?'audit':reason==='defer'?'defer':'ask';
  s.book.set(r.bank,{...c,review,original:provisional?r.choices[leader].source:null});
  const whose=turn.name==='You'?'your':turn.name+'’s';
  const lead=a.source===b.source?'I heard two different answers':a.source+' said “'+a.word+'” and '+b.source+' said “'+b.word+'”';
  const common={...base,bank:r.bank,choices:r.choices,reason,provisional,
    name:turn.name,topic:turn.topic,detail:'In focus · '+turn.name+' · '+turn.topic};
  if(provisional){
    const {word,source}=r.choices[leader];
    return {...common,answer:word,score:'Tentative · '+source,leader,
      note:prefix+'Tentative answer for '+whose+' '+turn.topic+' — “'+word+'”. '+source+
        ' matched '+best.hits+' of your '+best.checks+' checks on this topic and leads on recent feedback. Both reports are still open.'};
  }
  const why={audit:pace(s.trust.policy)===1?'I’m checking again after a tentative answer. ':'I’m checking again after two tentative answers. ',
    watch:'Your recent feedback challenged the previous lead. ',revisit:'The leading source changed since I last suggested an answer. ',
    close:'Recent checks give me too little confidence. ',
    new:'I need more checks on this topic. ',extra:'I already have two options. ',defer:'You left this one open. '}[reason]||'';
  return {...common,answer:'Disputed',score:'Needs clarification',
    note:prefix+why+lead+'. Which should I remember for '+whose+' '+turn.topic+' — “'+a.word+'” or “'+b.word+'”?'+
      (r.full?' For a different value, give a correction starting with “Actually”.':'')};
}
async function respond(model,s,plan,adaptive){
  const {turns,lex}=plan,last=turns.at(-1);
  // Allocate new spellings as writes commit. Rejected reports must not
  // exhaust the 64 slots or leave unused labels ahead of the next fact.
  lex.values=s.lex.values.slice();
  s.lex=lex;
  const lastWrite=turns.filter(t=>t.kind==='teach').at(-1);
  let r,issue,damaged=0,unavailable=0,stored=0;
  const lines=[];
  for(const t of turns){
    if(t.kind==='summary'){
      for(const [i,topic] of lex.topics.entries()){
        const q={...t,kind:'ask',topic,ids:[4,5,t.ref?79:12+lex.names.indexOf(t.name),80+i,3]};
        const read=await readClaim(model,s,q,adaptive);
        if(read.choices)issue??={turn:q,r:read};
        else if(read.needsRepair)damaged++;
        else if(read.unavailable)unavailable++;
        else if(known(read))lines.push(fact(q.name,topic,read.word));
      }
    }else if(t.kind==='teach'){
      const fresh=!lex.values.includes(t.value);
      const id=fresh?lex.values.push(t.value)-1:lex.values.indexOf(t.value);
      t.ids[2]=id<12?20+id:76+id;
      r=await writeClaim(model,s,t,t===lastWrite);
      if(r.stored)stored++;
      else if(fresh&&!r.choices?.some(c=>c.word===t.value))lex.values.pop();
      if(r.choices)issue={turn:t,r};
      else if(issue?.r.bank===r.bank)issue=null;
    }else r=await readClaim(model,s,t,adaptive);
  }
  if(plan.novel)lex.topics.pop();
  if(!lex.focus)model.focus.fill(0);
  const reply={question:plan.text,name:last.name,topic:last.topic,bank:r?.bank??-1,
    detail:lex.focus?(last.ref?'Pronoun · ':'In focus · ')+last.name:'Several people · use a name',
    answer:'—',score:'Ask a question',left:'Memory cells'};
  const prefix=last.kind==='summary'&&lines.length?lines.join(' ')+' ':'';
  if(last.kind==='summary'){
    if(issue)return clarification(s,issue.turn,issue.r,reply,prefix);
    const n=lines.length;
    return {...reply,answer:n+(n===1?' fact':' facts'),score:'Profile',left:'Reading all topics',
      note:(prefix.trim()||'I couldn’t retrieve any facts about '+who(last.name)+'.')+
        (unavailable?' Some topics are unavailable because all current copies were lost.':'')+
        (damaged?' Some topics need repair. Press Repair and try again.':'')};
  }
  reply.left=(last.kind==='teach'?'Writing':'Reading')+' · '+(r.power*100).toFixed(1)+'%';
  reply.detail+=' · '+last.topic;
  if(r.choices)return clarification(s,last,r,reply);
  if(last.kind==='teach'){
    if(issue)return clarification(s,issue.turn,issue.r,reply);
    if(r.blocked)return {...reply,score:'Confirmed earlier',note:'I kept the confirmed '+last.topic+' for '+who(last.name)+'. A third-party report can’t replace it. To change it, say “Actually” and give the new fact.'};
    if(r.lost)return {...reply,answer:'Unavailable',score:'No current copy',note:'The earlier evidence is unavailable. Please confirm the correct fact directly.'};
    const confirmed=last.intent==='correct';
    const note=confirmed?'Confirmed. '+fact(last.name,last.topic,last.value):
      r.agreed?'That agrees with the current answer.':
      last.source?'Recorded '+last.source+'’s report. '+fact(last.name,last.topic,last.value):
      turns.length===1?fact(last.name,last.topic,last.value):'Stored '+stored+(stored===1?' fact.':' facts.');
    const change=r.change;
    const follow=change?.stage==='watch'?' I’ll ask again before I change the lead.':
      change?.stage==='switched'?' '+change.to+' now leads for '+change.topic+'. Your earlier confirmations stay in place.':
      ' Try “'+profile(last.name)+'”';
    return {...reply,change,value:last.value,score:confirmed?'Confirmed':'Ask a question',note:note+follow};
  }
  if(r.needsRepair)return {...reply,answer:r.word,score:'Copy found',note:'The cell used for this answer is missing. Try Ask with repair to read a surviving copy.'};
  if(r.unavailable)return {...reply,answer:'Unavailable',score:'No current copy',note:'The latest answer is unavailable. No current copy survived for this topic. Teach that detail again.'};
  const note=known(r)?fact(last.name,last.topic,r.word):
    'I don’t know '+(last.name==='You'?'your':last.name+'’s')+' '+last.topic+' from the cells I can read.';
  const answer=known(r)?r.word:'Unknown';
  if(issue)return clarification(s,issue.turn,issue.r,reply,note+' ');
  return {...reply,answer,score:(r.prob*100).toFixed(1)+'% model score',
    note:note+(r.locked?' You confirmed this detail.':r.source&&r.source!=='You'?' Reported by '+r.source+'.':'')+
      (adaptive?' Temporary repair took '+r.rounds+' rounds. Your saved cells are unchanged.':
      s.mask.some(Boolean)?' Some cells are missing. Try Ask with repair.':
      r.prob<.5?' That prediction has a low score.':'')};
}

export async function createSession(runtime=null,{policy='early'}={}){
  emptyTrust(policy);
  const model=await recall(runtime);
  let state,pending,busy=false;
  const idle=()=>{if(busy)throw Error('Please wait for Recall to finish.')};
  function reset(){
    idle();model.reset();pending=null;
    state={lex:newLexicon(),guard:createLedger(64),mask:new Uint8Array(320),book:new Map(),trust:emptyTrust(policy),tokens:0,turns:0,round:1};
  }
  function forgetTrust(){
    idle();state.trust=emptyTrust(state.trust.policy);pending=null;
    for(const [bank,c] of state.book)if(c.alternate)state.book.set(bank,{...c,review:'ask',original:null});
  }
  function newGroup(){
    const trust=copyTrust(state.trust);
    reset();
    trust.carried=trust.events.length;
    state.trust=trust;
  }
  function visit(){
    idle();model.clearContext();state.lex.focus=state.lex.topic=null;pending=null;
  }
  function damage(percent,seed=state.round,pattern='scatter'){
    idle();
    if(state.mask.some(Boolean))throw Error('Repair the earlier damage first.');
    const holes=scatter(model.cells,percent,seed,pattern);
    visit();state.mask=holes;state.round++;invalidate(state.guard,holes);applyMask(state.book,holes);
  }
  function repair(){idle();pending=null;return repairPairs(state,model)}
  function save(){
    idle();
    const {lex,guard,mask,book,tokens,turns,round}=state;
    return {tokens,turns,round,trust:copyTrust(state.trust),mask:Array.from(mask),cells:Array.from(model.cells),
      history:dumpLedger(guard,4),claims:dumpClaims(book),lex:{names:lex.names.slice(),values:lex.values.slice(),topics:lex.topics.slice()}};
  }
  function load(snapshot){
    idle();
    const {turns,tokens,round,cells,mask,history,claims}=snapshot;
    if(![turns,tokens,round].every(n=>Number.isSafeInteger(n)&&n>=0)||!round||turns>tokens||
      !Array.isArray(mask)||mask.length!==320||mask.some(n=>n!==0&&n!==1)||
      !Array.isArray(cells)||cells.length!==320*48||cells.some((x,i)=>mask[Math.floor(i/48)]&&x!==0)||
      !snapshot.lex)throw Error('Invalid conversation');
    const lex=newLexicon(snapshot.lex),guard=restoreLedger(history,4,turns,mask);
    const book=restoreClaims(claims,lex,guard,mask);
    const trust=restoreTrust(snapshot.trust,lex,turns,policy);
    model.restore({cells,prev:Array(48).fill(0),first:Array(48).fill(0)});
    state={lex,guard,book,trust,turns,tokens,round,mask:Uint8Array.from(mask)};pending=null;
  }
  async function send(text,{adaptive=false,confirm=false,option=null}={}){
    idle();
    if(typeof text!=='string'||text.length>480)throw Error('Use up to 480 characters per entry.');
    const greeting=smallTalk(text);
    if(greeting)return {answer:'—',note:greeting,greeting:true};
    const choice=option===null?clarify(text,pending):pending?.choices[option];
    if(option!==null&&!choice)throw Error('Ask about the fact again to see the choices.');
    if(choice?.defer){
      const {name,topic,bank}=pending;
      state.book.set(bank,{...state.book.get(bank),review:'defer',original:null});
      pending=null;
      return {answer:'Unresolved',name,topic,note:'I’ll leave this open. Ask about '+who(name)+' again when you’re ready.'};
    }
    const plan=prepare(choice?controlText(pending.name,pending.topic,choice.word):text,state.lex);
    const first=plan.turns[0];
    const direct=pending&&plan.turns.length===1&&first.intent==='plain'&&first.name===pending.name&&
      first.topic===pending.topic&&pending.choices.some(c=>norm(c.word)===norm(first.value));
    if(choice||confirm||direct){
      if(plan.turns.length!==1||plan.turns[0].kind!=='teach')throw Error('Confirm one detail at a time.');
      plan.turns[0].intent='correct';
    }
    busy=true;
    const before=model.snapshot(),s={...state,trust:copyTrust(state.trust),book:new Map(state.book),guard:copyLedger(state.guard),mask:state.mask.slice()};
    try{
      const reply=await respond(model,s,plan,adaptive);
      // A clarification is itself a named question. Set both the parser
      // and the neural focus so “she” refers to the person we just asked
      // about, even when the final statement named somebody else.
      if(reply.choices){
        if(s.lex.focus!==reply.name||s.lex.topic!==reply.topic)
          await readClaim(model,s,question(reply.name,reply.topic,s.lex),true);
        s.lex.focus=reply.name;s.lex.topic=reply.topic;
      }
      state=s;pending=reply.choices?{name:reply.name,topic:reply.topic,bank:reply.bank,
        provisional:reply.provisional,leader:reply.leader,reason:reply.reason,choices:reply.choices.map(x=>({...x}))}:null;
      return reply;
    }catch(error){model.restore(before);throw error}
    finally{busy=false}
  }
  reset();
  return {model,send,load,save,reset,visit,damage,repair,forgetTrust,newGroup,
    togglePace(){idle();state.trust.policy=state.trust.policy==='early'?'balanced':'early'},
    get change(){return changeStatus(state.trust,pending)},
    get ratings(){return ratings(state.trust)},
    get state(){return state},
    get open(){return disputes(state.book,state.lex)},
    get pending(){return pending},
    dismiss(){idle();pending=null},
    dispose:()=>model.dispose()};
}
