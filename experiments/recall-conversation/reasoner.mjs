import {createSession, controlText, prepare} from './recall/conversation/dialogue.mjs';
import {readClaim,question} from './recall/conversation/claims.mjs';
import {plan} from './model/planner.mjs';

const clean=s=>s.normalize('NFC').replace(/[‘’]/g,"'").trim().replace(/\s+/g,' ');
const fold=s=>clean(s).toLowerCase();
const link=key=>key==='friend'||key==='mentor';
const supported=key=>link(key)||['preference','city','job'].includes(key);
const uncertain=/\b(?:if|maybe|perhaps|probably|possibly|apparently|supposedly|allegedly|suppose|imagine|guess|whether|unsure|doubt|might|may have|likely|hypothetically|today|tomorrow|yesterday|previously|formerly)\b/i;
const query=/^(?:who|what|where|which|tell|can|could|would|do|does|how|why|is|are|when|remind|please tell|i want|i would|and|so|did|will)\b/i;
const badQuestion='Ask about one person’s friend, mentor, city, job or preference. Try “Where does Mira’s friend live?”';
const issue=(answer,note,confidence)=>({kind:'error',operation:'reject',answer,note,steps:[],confidence});
const unknown=(note,steps=[],confidence)=>({kind:'unknown',operation:'read',answer:'Unknown',note,steps,confidence});
const strip=text=>clean(text).replace(/[.!?]$/,'').trim();
const esc=s=>s.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g,'\\$&');
const one=s=>new RegExp("(^|\\s)("+esc(clean(s))+")(?='s\\b|\\s|[,?.!:]|$)",'iu');
const mask=(s,label,mark)=>s.replace(one(label),(_,space)=>space+mark);
const accepts=(op,p)=>p.operation===op && p.confidence >= (op==='read'?.9:.97);

// Slot extraction never authorises a write. It operates on Recall's scratch
// lexicon. No new spellings are committed until the operation and field agree.
function draft(raw,lex){
  const text=raw.replace(/^(?:please )?remember(?: that)? /i,'');
  const {turns}=prepare(text,lex);
  if(turns.length!==1)return;
  const [t]=turns;
  if(t.kind!=='teach'||!supported(t.topic)||t.ref||t.name==='You'||/^(?:maybe|suppose|if|perhaps|imagine|tell|is|a|an|the|are|according|remember|whose|actually|now|that|sure|heard|wonder)\b/i.test(t.name))return;
  // "A is a friend of B" is ambiguous in the generic "is a job" grammar.
  // Require the unambiguous possessive form for named relationships.
  if(t.topic==='job'&&/^(?:friend|mentor)\b/i.test(t.value))
    throw Error('Use a possessive to describe a link, for example “Leo’s friend is Mira.”');
  let prompt=strip(raw);
  if(t.source)prompt=mask(prompt,t.source,'^');
  prompt=mask(prompt,t.name,'$');
  prompt=mask(prompt,t.value,'%');
  if(!prompt.includes('%')||!prompt.includes('$')||t.source&&!prompt.includes('^'))return;
  return {text,turn:t,prompt};
}

function knownSubject(line,names){
  let found;
  for(const name of names.slice().sort((a,b)=>b.length-a.length)){
    if(one(name).test(line)){
      if(found)throw Error('Please ask about one person at a time.');
      line=mask(line,name,'$');
      if(one(name).test(line))throw Error('Use a single name in the question.');
      found={name,input:line};
    }
  }
  return found;
}

function inContext(line,focus){
  // One turn of explicit reference. No guessed gender, no focus inherited
  // from a previous visit, and no rewriting quoted reports.
  if(!/\b(?:he|she|they|their|her|his|them|him)\b/i.test(line)||/\b(?:said|says|reported|according to)\b/i.test(line))return line;
  if(!focus)throw Error('Who do you mean? Start with a name.');
  if((line.match(/\b(?:he|she|they|their|her|his|them|him)\b/gi)||[]).length!==1)
    throw Error('Please use a name to keep the reference clear.');
  // After an auxiliary the verb stays in its base form ("do they live").
  if(/\b(?:do|are) they\b/i.test(line))
    return line.replace(/\b(do|are) they\b/i,(_,aux)=>(aux.toLowerCase()==='do'?'does ':'is ')+focus);
  return line
    .replace(/\bthey (live|like|work|prefer|enjoy|love)\b/i,(_,verb)=>'they '+verb+'s')
    .replace(/\b(?:he|she|they|their|her|his|them|him)\b/i,m=>focus+(/^(?:their|his|her)$/i.test(m)?"'s":''));
}

export async function createReasoner(runtime=null){
  const session=await createSession(runtime);
  let resume=null,last=null,working=false,focus=null;
  function conflict(r,steps=[],confidence,operation='read'){
    focus=r.name;
    const choices=r.choices.map(({source,word})=>({source,word}));
    return {kind:'conflict',answer:'Needs a check',operation,steps,confidence,choices,name:r.name,field:r.topic,
      note:(r.provisional?'Recall leans towards '+r.answer+'. ':'')+
        'Two reports disagree about '+r.name+'’s '+r.topic+'. Choose one to continue, or type a correction.'};
  }
  async function lookup(text){
    const names=session.state.lex.names;
    let line=strip(text).replace(/\b(what|where|who)'s /ig,'$1 is ');
    // “And Leo?” repeats the last question with a new subject.
    if(last){
      const other=line.replace(/^(?:and|what about|how about) /i,'');
      const person=names.find(n=>fold(n)===fold(other));
      if(other!==line&&person)line=last.prompt.replace('$',()=>person);
    }
    const who=knownSubject(line,names);
    if(!who){
      last=resume=focus=null;
      return unknown('I couldn’t find a known person in that question. Teach me a fact using a name first.');
    }
    let p;
    try{p=plan(who.input)}catch{return issue('Try rephrasing',badQuestion)}
    const {fields,confidence}=p;
    // Count missing and invented relationship mentions independently of the
    // planner. This veto never chooses the order or adds a new instruction.
    const linksAgree=['friend','mentor'].every(link=>
      fields.filter(f=>f===link).length===(who.input.match(new RegExp('\\b'+link+'\\b','ig'))||[]).length);
    if(!linksAgree||!accepts('read',p)||/\b(?:old|previous|before|food|birthday|born)\b/i.test(who.input)||/^(?:is|are|has|have|does|did|do (?!you know)|was|were|why|when)\b/i.test(line))
      return issue('Try rephrasing',badQuestion,confidence);
    const steps=[];
    let name=who.name;
    last={text:line+'?',prompt:who.input,steps};resume=null;
    for(const [i,field] of fields.entries()){
      focus=name||null;
      if(!name||!session.state.lex.topics.includes(field)){
        const missing=name||steps.at(-1).value;
        steps.push({name:missing,field,value:'Unknown'});
        return unknown('I need a '+field+' for '+missing+' before I can continue.',steps,confidence);
      }
      const r=await session.send(controlText(name,field));
      if(r.choices){
        steps.push({name,field,value:'Disputed'});resume=last.text;
        return conflict(r,steps,confidence);
      }
      steps.push({name,field,value:r.answer});
      if(['Unknown','Unavailable','Needs repair','—'].includes(r.answer))
        return unknown('I couldn’t retrieve '+name+'’s '+field+'. I stopped here.',steps,confidence);
      if(i===fields.length-1){
        if(link(field))focus=r.answer;
        return {kind:'answer',operation:'read',answer:r.answer,note:r.note,steps,confidence};
      }
      name=names.find(n=>fold(n)===fold(r.answer));
    }
  }
  async function act(text,option){
    if(typeof text!=='string'||!text.trim()||text.length>480||/[$%^<>@]/.test(text))
      return issue('Try a short entry','Use one short sentence with a name.');
    text=clean(text);
    const before=session.pending;
    const choice=before&&(option!==null||/^(?:i(?:'m| am) not sure|leave open|later|skip|the (?:first|second) one|first|second)[.!]?$/i.test(text));
    let operation='correct',confidence;
    if(!choice){
      if(option!==null)throw Error('Ask about a disputed fact first.');
      if(uncertain.test(text))return issue('Try rephrasing','Use a single current fact you want me to remember, or ask a direct question.');
      text=inContext(text,focus);
      if(text.includes('?')||query.test(text))return lookup(text);
      let entry;
      try{entry=draft(text,session.state.lex)}catch(e){
        if(/holds |slots|Clear memory|Use a possessive/.test(e.message))throw e;
      }
      if(!entry)return lookup(text);
      const p=plan(entry.prompt);
      operation=p.operation;confidence=p.confidence;
      const t=entry.turn;
      if(!accepts(t.intent==='correct'?'correct':'write',p)||p.fields[0]!==t.topic)
        return issue('Try rephrasing','I couldn’t verify that change. Give a name and one fact, starting with “Actually” for a correction.',confidence);
      text=entry.text;
    }
    const r=await session.send(text,{option});
    if(r.choices){
      const idx=last?.steps.findIndex(s=>s.name===r.name&&s.field===r.topic)??-1;
      resume=idx<0?null:last.text;
      const steps=idx<0?[]:last.steps.slice(0,idx);
      steps.push({name:r.name,field:r.topic,value:'Disputed'});
      return conflict(r,steps,confidence,operation);
    }
    focus=r.name||null;
    if(r.answer==='Unresolved'){resume=last=null;return {...unknown(r.note),operation:'reject'}}
    const retry=resume;resume=null;
    if(before&&retry&&r.name===before.name&&r.topic===before.topic&&r.score==='Confirmed'){
      const result=await lookup(retry);
      return {...result,replayed:retry};
    }
    last=null;
    return {kind:'stored',operation,confidence,answer:r.score==='Confirmed earlier'?'Kept earlier answer':r.score==='Confirmed'?'Confirmed':'Remembered',
      note:r.note.split(' Try “')[0],steps:[]};
  }
  async function run(text,option=null){
    if(working)throw Error('One entry at a time.');
    working=true;
    try{
      const result=await act(text,option);
      if(result.kind==='error')last=resume=focus=null;
      return result;
    }
    catch(e){
      last=resume=focus=null;
      return issue('Try rephrasing',e.message||badQuestion);
    }
    finally{working=false}
  }
  async function facts(){
    if(working)throw Error('A lookup is already running.');
    working=true;
    // Read a snapshot for the inspector. This neither selects an answer nor
    // increments source checks, creates a new offer or changes pronoun focus.
    const m=session.model,s={...session.state},snap=m.snapshot(),rows=[];
    try{
      for(const c of s.book.values()){
        const name=s.lex.names[c.person],field=s.lex.topics[c.topic];
        const r=await readClaim(m,s,question(name,field,s.lex),true);
        rows.push({name,field,value:r.choices?'Disputed':r.word,source:c.source});
      }
      return rows;
    }finally{m.restore(snap);working=false}
  }
  return {send:t=>run(t),choose:i=>run(i===0?'The first one':'The second one',i),facts,
    save:()=>session.save(),load:x=>{session.load(x);last=resume=focus=null},
    reset:()=>{session.reset();last=resume=focus=null},dispose:()=>session.dispose(),
    get ratings(){return session.ratings},get change(){return session.change}};
}
