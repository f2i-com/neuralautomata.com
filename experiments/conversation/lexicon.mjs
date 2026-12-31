import {parse as preference} from '../discourse/lexicon.mjs';

// Three independent spelling tables map open text to tokens. Only the model
// binds a person and a topic to a value. Even a resolved pronoun has ID 79.
const example='Try “Mira lives in Hobart and likes tea.” Then ask “Where does she live?”';
const ambiguous='A pronoun or an omitted name needs one clear person. Use a name first.';
const lower=s=>s.toLowerCase().normalize('NFC');
const self=/^(?:i|me|my)$/i;
const reference=/^(?:he|him|his|she|her|they|them|their)$/i;
const spelling=/^[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:[ '-][\p{L}\p{N}][\p{L}\p{M}\p{N}]*)*$/u;
const reserved=/(?:^| )(?:what|where|who|why|how|which|does|do|did|could|can|is|are|was|were|or|if|maybe|perhaps|would|should|might|must|will|may|and|while|but|instead|rather|please|remember|you|we|us|it|my|me|your|i|he|him|his|she|her|they|them|their|lives?|works?|likes?|loves?|prefers?|hates?|dislikes?|moved|moves?|has|have)(?: |$)/i;
function check(label,role){
  const value=role==='value';
  const limit=value?6:4,max=value?64:48;
  const test=role==='name'?label.replace(/^(?:will|may)(?: |$)/i,''):label;
  if(!spelling.test(label)||label.length>max||label.split(' ').length>limit||reserved.test(test))
    throw Error('Use a short '+role+' of up to '+limit+' words. '+example);
}

function slot(list,label,role,known=false){
  const index=list.findIndex(entry=>lower(entry)===lower(label));
  if(index!==-1)return index;
  if(known)throw Error(label==='You'?'Teach me something about yourself first. Try “I live in Sydney.”':'Teach '+label+' a fact first.');
  const max=role==='value'?64:8;
  if(list.length>=max)throw Error('This list holds '+max+' '+role+'s. Clear memory to start a new list.');
  return list.push(label)-1;
}

// Topic aliases are syntax, never an inventory of what any person knows.
function attribute(text){
  const key=lower(text).replace(/\bfavorite\b/g,'favourite').replace(/\bcolor\b/g,'colour');
  if(/^(?:home|city|location|home ?town|town|address|place of residence)$/.test(key))return 'city';
  if(/^(?:job|occupation|work|profession|career)$/.test(key))return 'job';
  if(/^(?:pet|dog|cat|puppy|kitten|rabbit|hamster|bird)(?:'s name| name)?$/.test(key))return 'pet';
  if(/^(?:favourite )?(?:food|meal)$/.test(key))return 'food';
  if(/^(?:favourite )?(?:hobby|pastime)$/.test(key))return 'hobby';
  if(/^(?:favourite )?colour$/.test(key))return 'colour';
  if(/^(?:favourite|favourite thing|top choice|preference)$/.test(key))return 'preference';
  return key;
}
function normalValue(text,topic){
  if(topic==='job')return text.replace(/^(?:a|an) /i,'');
  if(topic==='preference'||topic==='colour'){
    if(/^gray$/i.test(text))return 'grey';
    if(/^(?:red|blue|green|amber|pink|teal|gold|purple|white|orange|grey|black)$/i.test(text))return lower(text);
  }
  return text;
}

// A leading subject can be omitted in a continuation. A possessive requires
// either a name with 's or an explicit possessive pronoun.
const subject='(?<name>.+?)';
const possessive="(?:(?<pronoun>her|his|their|my)|(?<name>.+?)'s)";
const pet='(?:pet|dog|cat|puppy|kitten|rabbit|hamster|bird)';
const optional='(?:(?:now|currently|really|also|usually|still) )?';
function rules(forms){
  return forms.map(([topic,form])=>[topic,new RegExp('^'+form
    .replace(/^@ /,'(?:'+subject+' )??'+optional)
    .replace('@',subject).replace('#',possessive)
    .replace('~','(?<topic>.+?)').replace('%','(?<value>.+?)')+'$','iu')]);
}
const statements=rules([
  ['city','@ (?:lives? in|moved to|(?:has|have) moved to|(?:is|am|are) (?:now )?(?:based|living) in) %'],
  ['pet','@ (?:has|have|owns?) (?:a |an )?'+pet+' (?:called|named) %'],
  ['pet','# '+pet+' is (?:called|named) %'],
  ['hobby','@ (?:does|do) % for fun'],
  ['food','@ (?:loves?|likes?|prefers?) (?:eating|to eat) %'],
  [null,'# ~(?: these days)? is (?:now )?%'],
  [null,'% is (?:now )?# ~'],
  ['preference','@ (?:likes?|prefers?|loves?|enjoys?|adores?|is a fan of|is fond of) %(?: best| most)?'],
  ['job','@ (?:works? as|(?:is|am|are) (?:now )?(?:working as|a|an)) %']
]);
const questions=rules([
  ['city','where (?:does|do) @ (?:currently )?live'],
  ['city','where (?:did|has|have) @ move(?:d)?(?: to)?'],
  ['city','where (?:is|am|are) @ (?:living|based)'],
  ['city','what city (?:does|do) @ live in'],
  ['city','where @ lives?'],
  ['job','what (?:does|do) @ do(?: for (?:work|a living))?'],
  ['job','what (?:does|do) @ work as'],
  ['job','what @ (?:does|do) for (?:work|a living)'],
  ['preference','what (?:does|do) @ (?:like|prefer|enjoy|love)(?: best| most)?'],
  ['colour','(?:what|which) colou?r @ (?:likes?|prefers?|loves?)(?: best| most)?'],
  ['preference','what @ (?:likes?|prefers?|enjoys?|loves?)(?: best| most)?'],
  ['hobby','what (?:does|do) @ do for fun'],
  ['food','what (?:does|do) @ (?:like|love|prefer) to eat'],
  ['pet',"(?:what is|what's) # "+pet+' (?:called|named)'],
  [null,'(?:what|which) (?:favou?rite )?~ (?:does|do) @ (?:like|prefer|love)(?: best| most)?'],
  [null,"(?:what is|what's|which is) # ~"],
  [null,'# ~']
]);
function match(table,line,kind){
  for(const [topic,pattern] of table){
    const hit=pattern.exec(line);
    if(!hit)continue;
    const group=hit.groups;
    // A possessive pattern can also match the contraction in “what’s” or
    // “it’s”. Leave these cases to the indirect preference grammar.
    if(group.name&&!self.test(group.name)&&!reference.test(group.name)&&reserved.test(group.name.replace(/^(?:will|may)(?: |$)/i,'')))continue;
    if(group.value&&reserved.test(group.value))continue;
    return {kind,subject:group.name||group.pronoun,topic:topic||attribute(group.topic),value:group.value};
  }
}

function interpret(text,question,lex,vocab){
  const line=text.replace(/^(?:and|but) /i,'').replace(/^(?:right now|i think) /i,'')
    .replace(/^(?:please )?remember (?:that )?/i,'')
    .replace(/^(?:(?:can|could|would) you )?(?:please )?/i,'')
    .replace(/(?: right now| now| these days| please)$/i,'');
  const about=/^(?:tell me(?: everything| what you know)? about|what do you (?:know|remember) about|what can you tell me about|summari[sz]e) (.+)$/i.exec(line);
  if(about&&!/(?:'s |^(?:his|her|their|my) )/i.test(about[1]))
    return {kind:'summary',subject:about[1],topic:null};
  const body=about?about[1]:line.replace(/^(?:(?:tell|remind) me (?:(?:of|about) )?|do you remember )/i,'');
  const follow=/^(?:what|how) about (.+)$/i.exec(body);
  if(follow){
    const possessive=match(questions,follow[1],'ask');
    if(possessive)return possessive;
    if(!lex.topic)throw Error('Ask about a topic first, for example “Where does Mira live?”');
    return {kind:'ask',subject:follow[1],topic:lex.topic};
  }
  if(question&&/^and /i.test(text)&&lex.names.some(name=>lower(name)===lower(body))&&lex.topic)
    return {kind:'ask',subject:body,topic:lex.topic};
  const request=question||line!==body||/^(?:what|where|which|how|who|does|do|did|can|would|could) /i.test(body);
  const result=(!request&&match(statements,body,'teach'))||match(questions,body,'ask');
  if(result)return result;
  if(question&&/^(?:job|city|pet|hobby|food|colou?r|preference)$/i.test(body))
    return {kind:'ask',subject:null,topic:attribute(body)};
  // Keep the earlier preference grammar for indirect and colour-first turns.
  // Its temporary aliases are discarded. Only this entry's spans are used.
  const source=body+(question?'?':'');
  const temp={names:lex.names,values:[],focus:lex.focus};
  let earlier;
  try{earlier=preference(source,temp,vocab).turns}
  catch(error){
    if(error.constructor!==Error||/pronoun|teach |8 people/i.test(error.message))throw error;
    throw Error('Use a short fact or question. '+example);
  }
  if(earlier.length!==1||(request&&earlier[0].kind==='teach'))throw Error(example);
  const [turn]=earlier;
  return {kind:turn.kind,subject:turn.ref?null:turn.name,topic:'preference',value:turn.value};
}

export function parse(text,lex={names:[],values:[],topics:['preference'],focus:null,topic:null},vocab){
  if(typeof text!=='string'||!text.trim())throw Error(example);
  if(text.length>480)throw Error('Use up to 480 characters per entry.');
  const line=text.normalize('NFC').replace(/[‘’]/g,"'").trim().replace(/\s+/g,' ')
    .replace(/ +'s\b/gi,"'s").replace(/\bi'm\b/gi,'I am').replace(/(^|[.!?;] *)(?:actually|now|these days|in fact|please|hi|hello|hey),? /gi,'$1')
    .replace(/, please(?=[.!?]|$)/gi,'');
  if(/(?:^|[ ,;.!?])(?:not|no|never|neither|without|cannot|[a-z]+n't|dont|doesnt|wont|dislikes?|hates?)(?=$|[ ,.;!?])/i.test(line))
    throw Error('Use positive statements only. To correct a fact, give the new value.');
  if(!line||/^[.!?]|[.!?]{2,}/.test(line))throw Error(example);
  // Build a temporary copy so no part of a rejected message can survive.
  const next={names:lex.names.slice(),values:lex.values.slice(),topics:lex.topics.slice(),focus:lex.focus,topic:lex.topic};
  const turns=[];
  for(const [,sentence,stop] of line.matchAll(/([^.!?]+)([.!?]?)/g)){
    const people=new Set();
    const parts=sentence.trim().split(/\s*[,;]\s*(?:(?:and|while|but|whereas) )?| (?:and|while|but|whereas) /i);
    for(const [i,body] of parts.entries()){
      if(turns.length>=12)throw Error('Use at most twelve clauses in one entry.');
      if(turns.length&&turns.at(-1).kind!=='teach')throw Error('Ask one question at the end.');
      const parsed=interpret(body,stop==='?'&&i===parts.length-1,next,vocab);
      const {kind,subject,topic}=parsed;
      const ref=!subject||reference.test(subject);
      if(ref&&!next.focus)throw Error(ambiguous);
      const firstPerson=self.test(subject);
      if(!ref&&!firstPerson)check(subject,'name');
      const person=slot(next.names,ref?next.focus:firstPerson?'You':subject,'name',ref||kind!=='teach');
      const name=next.names[person];
      people.add(name);
      next.focus=people.size===1?name:null;
      next.topic=topic;
      const key=ref?79:12+person;
      let value=null,ids=[];
      if(kind!=='summary'){
        check(topic,'topic');
        const field=80+slot(next.topics,topic,'topic');
        if(kind==='teach'){
          const label=normalValue(parsed.value,topic);
          check(label,'value');
          if(/^unknown$/i.test(label))throw Error('“Unknown” is reserved for missing facts. Give a specific value.');
          if(/ (?:last|next|this) (?:year|month|week|summer|winter|spring|autumn|fall)$| (?:yesterday|tomorrow|recently|ago)$/i.test(label))
            throw Error('Use the current value without a date. Try “Mira lives in Perth.”');
          const id=slot(next.values,label,'value');
          value=next.values[id];
          ids=[key,field,id<12?20+id:88+id-12,2];
        }else ids=[4,5,key,field,3];
      }
      turns.push({kind,name,ref,topic,value,ids,text:body+(kind==='teach'?'.':'?')});
    }
  }
  return {lex:next,turns};
}
