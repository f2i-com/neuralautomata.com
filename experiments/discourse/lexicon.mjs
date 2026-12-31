// The surface grammar finds spans. It has no person-to-preference table.
// The two independent spelling lists only turn arbitrary spans into token IDs
// and allow the UI to spell a predicted value back out.
const example='Try “Zuri likes dragon fruit.” Then ask “What does Zuri like?”';
const reference='Name one person first. A pronoun needs one clear person in this visit.';
const capacity='Clear memory to start another list.';
const lower=s=>s.toLowerCase().normalize('NFC');
const aliases=new Map([['favorite','favourite'],['color','colour'],['gray','grey']]);
const pronoun=/^(he|she|they|her|his|their)$/i;

// Each pattern has one subject and either one preference or a question.
// Capture positions let us preserve the surrounding words in the model input
// even when a name or a value contains several words or resembles a keyword.
function grammar(patterns){
  return patterns.map(pattern=>new RegExp('^'+pattern
    .replace('@',"(?<who>.+?)")
    .replace('#',"(?:(?<who>.+?)'s|(?<poss>his|her|their))")
    .replace('%','(?<item>.+?)')+'$','diu'));
}
const favourite='(?:favou?rite(?: colou?r)?|top choice|preference)';
const verb='(?:like|prefer|love|choose|pick|enjoy|adore)';
const when='(?:right now|now|these days)';
const asks=grammar([
  '(?:what|which)(?: colou?r)? (?:does|do|would) @ (?:usually )?'+verb+'(?: best| most)?',
  '(?:what|which)(?: colou?r)? (?:is|are) @ (?:fond of|a fan of)',
  "(?:what|which)(?: is|'s) # "+favourite,
  "(?:(?:what|which)(?: is|'s) )?the "+favourite+' of @',
  "(?:what|which)(?: colou?r)?(?: is|'s) the (?:best colou?r|top choice) for @",
  '(?:what|which)(?: colou?r)? @ (?:likes?|prefers?|loves?|chooses?|enjoys?|adores?)(?: best| most)?',
  '(?:what|which)(?: colou?r)? @ would (?:choose|pick)',
  '# '+favourite
]);
const facts=grammar([
  '# '+favourite+'(?: '+when+')? is %',
  '% is (?:now )?# '+favourite,
  '% is the (?:top choice|best colou?r|answer) for @',
  '% is (?:the colou?r(?: that)?|what) @ (?:really )?(?:likes?|prefers?|loves?)(?: best| most)?',
  'the colou?r @ (?:likes?|prefers?|loves?) most is %',
  'the (?:favou?rite colou?r|colou?r of choice) of @ is %',
  'the (?:best colou?r|colou?r of choice|top choice) for @ is %',
  'according to @ the best colou?r is %',
  "it(?: is|'s) % for @",
  "for @ (?:the answer is|it(?: is|'s)(?: always)?) %",
  '@ (?:'+when+' )?(?:(?:really|always|usually) )?(?:likes?|prefers?|loves?|chooses?|picks?|enjoys?|adores?|goes for|go for|is fond of|is a fan of|has a preference for|would (?:usually )?(?:choose|pick)) %(?: best| most| every time)?'
]);
const preamble=new RegExp('^(?:'+when+' |please remember (?:that )?|i think |(?:(?:can|could) you |do you )?(?:please )?(?:(?:tell|remind) me (?:of )?|remember ))','i');
const endTime=new RegExp(' '+when+'$','i');

function matchClause(text,question){
  // Remove optional framing for matching only. Keep offsets for encoding.
  const start=text.match(preamble)?.[0].length||0;
  const body=text.slice(start).replace(endTime,'');
  const request=question||/^(?:what|which|does|do|is|would|who|how)\b/i.test(body)||
    /^(?:(?:can|could) you|do you|(?:please )?(?:tell|remind) me) /i.test(text);
  const first=rules=>{
    for(const rule of rules){
      const result=rule.exec(body);
      if(result)return result;
    }
  };
  const fact=!request&&first(facts);
  const match=fact||first(asks);
  if(!match)throw Error(question?'Ask about a preference without giving the answer. '+example:example);
  const {who,poss,item}=match.groups;
  return {subject:who||poss,item,spans:match.indices.groups,start,kind:fact?'teach':'ask'};
}

// Avoid interpreting the pieces of an unsupported question, a negative or a
// second clause as a novel name or value. Permit Unicode letters, hyphenated
// words and apostrophes, e.g. “Zoë Chen” and “O’Connor”.
const words=/^[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:[ '-][\p{L}\p{N}][\p{L}\p{M}\p{N}]*)*$/u;
const reserved=/(?:^| )(?:who|why|where|what|which|how|maybe|perhaps|or|and|but|while|if|is|are|was|were|can|could|does|do|did|will|would|might|may|should|must|please|remember|likes?|prefers?|loves?|chooses?|enjoys?|adores?|dislikes?|hates?|instead|rather|he|she|they|her|his|their|them|we|us|you|i|it|my|me|your)(?: |$)/i;
function check(text,name){
  const length=name?48:64,limit=name?4:6;
  // Will and May are also common first names.
  const content=name?text.replace(/^(?:will|may)(?: |$)/i,''):text;
  if(!words.test(text)||reserved.test(content)||text.length>length||text.split(' ').length>limit)
    throw Error('Use a short '+(name?'name':'preference')+' of up to '+limit+' words. '+example);
}
function slot(list,item,limit,ask=false){
  const index=list.findIndex(x=>lower(x)===lower(item));
  if(index!==-1)return index;
  if(ask)throw Error('Teach '+item+' a preference first.');
  if(list.length>=limit)throw Error('This list holds '+(limit===8?'8 people. ':'12 preferences. ')+capacity);
  return list.push(item)-1;
}

function encode(text,match,key,value,tokens){
  const {start,spans}=match;
  const subject=spans.who||spans.poss;
  const parts=[[subject,key]];
  if(spans.item)parts.push([spans.item,value]);
  const ids=[];
  function emit(s){
    for(const word of lower(s).replace(/'s\b/g," 's").split(' ')){
      if(!word)continue;
      const id=tokens.get(aliases.get(word)||word);
      ids.push(id>=12&&id<32?undefined:id);
    }
  }
  let at=0;
  for(const [[a,b],token] of parts.sort(([a],[b])=>a[0]-b[0])){
    emit(text.slice(at,start+a));
    ids.push(token);
    at=start+b;
  }
  emit(text.slice(at));
  // Extra verbs outside the trained vocabulary have a canonical form.
  if(ids.includes(undefined))
    return match.kind==='ask'?[4,5,key,6,3]:[key,7,value,2];
  ids.push(match.kind==='ask'?3:2);
  return ids;
}

export function parse(text,lex={names:[],values:[],focus:null},vocab){
  if(typeof text!=='string'||!text.trim())throw Error(example);
  if(text.length>480)throw Error('Use up to 480 characters per entry.');
  const line=text.normalize('NFC').replace(/[‘’]/g,"'").trim().replace(/\s+/g,' ')
    .replace(/ +'s\b/gi,"'s").replace(/(^|[.!?;] *)(now|these days), /gi,'$1$2 ');
  if(/(?:^|[ ,;.!?])(?:not|no|never|neither|without|cannot|[a-z]+n't|dont|doesnt|wont)(?=$|[ ,.;!?])/i.test(line))
    throw Error('Use positive preferences only. State what the person likes.');
  if(/^[.!?]|[.!?]{2,}/.test(line))throw Error('Use a single full stop or question mark between sentences.');
  const tokens=new Map(vocab.map((w,i)=>[lower(w),i]));
  const names=lex.names.slice(),values=lex.values.slice(),turns=[];
  let focus=lex.focus;
  for(const [,sentence,stop] of line.matchAll(/([^.!?]+)([.!?]?)/g)){
    const subjects=new Set();
    const parts=sentence.trim().split(/\s*[,;]\s*(?:(?:and|while|but|whereas) |$)?| (?:and|while|but|whereas) /i);
    for(const [i,body] of parts.entries()){
      if(turns.length>=12)throw Error('Use at most twelve clauses in one entry.');
      if(turns.at(-1)?.kind==='ask')throw Error('Ask one question at the end of the entry.');
      const match=matchClause(body,stop==='?'&&i===parts.length-1);
      const {kind,subject,item}=match;
      const ref=pronoun.test(subject);
      if(ref&&!focus)throw Error(reference);
      if(!ref)check(subject,true);
      const person=slot(names,ref?focus:subject,8,ref||kind==='ask');
      const name=names[person];
      subjects.add(name);
      focus=subjects.size===1?name:null;
      let value=null,index=null;
      if(kind==='teach'){
        check(item,false);
        const key=lower(item);
        const normal=key==='gray'?'grey':vocab.slice(20,32).includes(key)?key:item;
        index=slot(values,normal,12);
        value=values[index];
      }
      const ids=encode(body,match,ref?79:person+12,index===null?null:index+20,tokens);
      turns.push({kind,name,value,ref,ids,text:body+(kind==='ask'?'?':'.')});
    }
  }
  return {lex:{names,values,focus},turns};
}
