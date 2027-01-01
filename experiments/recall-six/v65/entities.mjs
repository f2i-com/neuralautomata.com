// Shared role resolver. The same normalised key is used for a person in a
// statement, a request and confirmation. The display and spans stay separate.
// Unicode letter/mark boundaries matter even for English function words.
// ASCII boundaries would see "no" in Noël or "a" at the end of Léa.
import {clean,PERSONAL,durable} from '../v62/memory.mjs';
import {claims as legacy} from '../v63/memory.mjs';
import {key} from '../memory.mjs';

const functionWords=/(?<![\p{L}\p{M}])(?:can|regularly|occasionally|generally|usually|often|normally|always|sometimes|did|does|do|used?|still|was|were|are|has|have|should|would|before|previously|former|old|friend|friends|the|could|to|for|our|someone|then|from|also|ask|my|mine|you|her|she|he|it|us|i|we|me|his|am|a|an|they|them|their|him|this|what|who|whom|whose|why|how|when|where|but|of|as|on|over|that|there|or|here|is|in|by|if|at|with|and|myself|your|yourself|instead|maybe|no|not|unknown|nobody|nobody|anyone|never|please|now|guess|heard|says?|said|claims?|reports?|reportedly|apparently|formerly|currently|earlier|recently|go|move|moves|probably|perhaps|next|last|might|suppose|know|tell|remember|actually|yes|no|let|visits?|really|price|live|lives|name|about|tomorrow|yesterday|just|bag|first|owner|named|called|change|statement|which|want|trip|think|somewhere)(?![\p{L}\p{M}])/iu;
const nameShape=/^[\p{L}][\p{L}\p{M}'-]*(?: [\p{L}][\p{L}\p{M}'-]*){0,3}$/u;
const modality=/(?<![\p{L}\p{M}])(?:if|but|or|maybe|might|may|would|could|should|suspect|think|wish|guess|possibly|suppose|perhaps|unlikely|apparently|probably|rumou?r|reportedly|allegedly|hoping|hopes?|planning|plans?|visiting|visits?|used to|never|not|no longer|formerly|previously|will|instead of|next|soon|yesterday|tomorrow|years? ago|said|heard|says|claims|reports|according to|before|after|once|was|were|during|intend|intends|going to|unless|wants?|wishes|doubt|considering|thinking|imagine)(?![\p{L}\p{M}])|n't(?![\p{L}\p{M}])|'ll(?![\p{L}\p{M}])/iu;
const bad=/[?"“”«»]|^['‘]/;
// A negated auxiliary can be swallowed by a multiword subject before the
// predicate is checked. Reject it on the complete clause, including common
// spellings without an apostrophe, before any rule or learned projection.
const negativeAux=/\b(?:cannot|(?:do|does|did|ca|wo|sha|should|would|could|may|might|must|need|has|have|had|is|are|was|were)n['’]?t)\b/i;
const correction=/^(?:actually|correction|in fact|i meant|sorry|scratch that|on second thought|update|quick update|small correction|change of plans|make that)[,:]?\s+/i;
const greeting=/^(?:g'day|hey|hi|hello|just so you know|by the way|these days|for the record|right now)(?: there| mate)?[,: ]+/i;
export const refuse=/\b(?:don['’]?t|dont|do not|never|stop|no|avoid|without|rather not|wouldn't|mustn't|can't|not to|not)\s+(?:(?:ever|please|want you to|you|to|going to|want to|let you) )*(?:save|store|remember|saving|storing|remembering|keep|keeping|record|recording|write|log|retaining|retain|make a note|put (?:it|this) in memory)\b|\b(?:withdraw (?:my )?consent|forget (?:that|it|this)|erase (?:that|it|this)|delete (?:it|this|that)|keep (?:it|this|that) private|off the record|no memory|private chat|not for (?:storage|saving))\b/i;

export function personName(value){
  if(!value)return null;
  const s=clean(value);
  // Called only after assigning the grammatical slot. A leading homograph
  // can fill a role, but two modals, an instruction or a clause cannot.
  if(s.length>48||!nameShape.test(s)||functionWords.test(s)||/['’]s\b/i.test(s)||
    /\s(?:will|may|can)\b/i.test(s))return null;
  return s;
}

export function clauses(text,sourceTurn=0){
  return Array.from(text.matchAll(/[^.!?;\n]+[.!?;]*/g),m=>{
    const span=m[0].trim(),start=m.index+m[0].indexOf(span);
    return {span,start,end:start+span.length,sourceTurn};
  }).filter(c=>c.span).flatMap(c=>{
    if(/\b(?:if|unless|suppose|heard|said|says|claims|thinks|either|neither|not)\b|[?""“”]/i.test(c.span))return [c];
    const pieces=c.span.split(/,?\s+(?:and|but)\s+(?=[\p{L}\p{M}'’-]+(?: [\p{L}\p{M}'’-]+){0,2} (?:lives? in|may move|will move|resides? in|moved to|plays?|works? as|has a|owns? a)\b)/iu);
    if(pieces.length===1)return [c];
    let at=c.start;
    return pieces.map(span=>{
      const start=text.indexOf(span,at);
      at=start+span.length;
      return {span,start,end:at,sourceTurn};
    });
  });
}

export function identify(row,raw){
  const own=row.subject===PERSONAL;
  const entityId=own?'speaker':'person/'+key(row.subject,'').slice(0,-1);
  const ts=Array.from(raw.span.matchAll(/[\p{L}\p{M}'’-]+/gu));
  const find=(word,after=0)=>{
    const width=word.split(' ').length;
    for(let i=0;i+width<=ts.length;i++){
      const start=ts[i].index;
      if(raw.start+start<after)continue;
      const token=ts[i+width-1],end=token.index+token[0].replace(/['’]s$/iu,'').length;
      const text=raw.span.slice(start,end);
      if(clean(text).toLowerCase()===clean(word).toLowerCase())return {start:raw.start+start,end:raw.start+end,text};
    }
  };
  const person=own?null:find(row.subject);
  return {entityId,displayName:person?.text||row.subject,personSpan:person,valueSpan:find(row.value,person?.end)};
}

const own=s=>/^(?:i|me|my|mine)$/i.test(s);
const patterns=[
  ['name',/^(?:my (?:first |given )?name(?: is|'s)|i (?:am called|go by|am known as)|(?:please )?call me|you can call me) (.+)$/i],
  ['city',/^(.+?) (?:(?:now |currently )?(?:lives?|resides?) in|(?:has |have )?(?:moved|relocated) to|(?:is|am|are) (?:now |currently )?(?:based|living|residing|settled) in|(?:has |have )?(?:settled|set up home) in) (.+?)(?: now| currently| these days)?$/i],
  ['city',/^(.+?)'s (?:home|current city|home base|place of residence) is (?:in )?(.+)$/i],
  ['city',/^(.+?) (?:is|am) (?:a local|a resident) (?:in|of) (.+)$/i],
  ['city',/^(.+?) (?:is|am) (?:currently )?based out of (.+)$/i],
  ['city',/^(.+?) makes? (?:my|their|his|her) home in (.+)$/i],
  ['city',/^(.+?) (?:calls?|considers?) (.+?) (?:my |their |his |her )?home$/i],
  ['friend',/^(.+?) (?:is|am|are) (?:best )?friends with (.+)$/i],
  ['friend',/^(.+?) (?:has|have) a (?:best )?friend (?:named|called) (.+)$/i],
  ['job',/^(.+?) (?:works? as|is|am) an? (.+)$/i],
  ['instrument',/^(.+?) (?:(?:regularly|often|usually|sometimes) )?(?:plays?|practi[cs]es?) (?:the )?(.+)$/i],
  ['pet',/^(.+?) (?:has|have|owns?|keeps?) an? (?:pet )?(.+)$/i],
  ['hobby',/^(.+?) (?:enjoys?|likes?|loves?|is into|is keen on) (.+)$/i]
];
function validate(subject,relation,raw,source,correct,via){
  if(!subject||!durable(relation)||!raw)return null;
  let value=clean(raw);
  if(['name','city','friend'].includes(relation)){
    // A leading capital initial is part of a few multiword place names.
    const checked=relation==='city'?value.replace(/^\p{Lu} (?=\p{Lu})/u,''):value;
    if(value.length>48||!personName(checked)||relation==='city'&&modality.test(value))return null;
  }else if(relation==='hobby'){
    if(!nameShape.test(value)||value.length>70||modality.test(value)||/\b(?:i|you|and|to|it|him|them|her|that|this|too|when|my|our|because|then|now|those|this|day|going|about|what|which|as|for|the|or)\b/i.test(value))return null;
  }else{
    // Keep the earlier restricted vocabulary. A neural class cannot turn an
    // arbitrary noun into an occupation, instrument or pet.
    const cue={pet:' has a ',instrument:' plays the ',job:' works as a '}[relation];
    const allowed=legacy('Person'+cue+value+'.');
    if(!allowed.some(x=>x.relation===relation&&x.value.toLowerCase()===value.toLowerCase()))return null;
  }
  return {subject,relation,value,source,correction:correct,reporter:null,via};
}

function grammatical(span){
  const text=clean(span).replace(/^[^\p{L}\p{N}]+/u,'').replace(greeting,'');
  const content=text.replace(correction,'').replace(/^i'm /i,'I am ');
  const correct=content!==text&&!/^i'm /i.test(text)||/\b(?:now|relocated|moved|settled)\b/i.test(content);
  for(const [field,p] of patterns){
    const m=content.match(p);
    if(!m)continue;
    const who=field==='name'?'I':m[1];
    const value=field==='city'?m.at(-1).replace(/^the (?:city|town) of /i,''):m.at(-1);
    const subject=own(who)?PERSONAL:personName(who);
    if(!subject)return null;
    // Modal guards apply between the actual subject and object, including
    // every verb. "Will will move" thus keeps its second modal.
    const predicate=content.slice(field==='name'?0:who.length,content.lastIndexOf(value));
    if(modality.test(predicate))return null;
    return validate(subject,field,value,span,correct,'grammar');
  }
  return null;
}

function proposal(frame,span){
  if(!frame?.accepted||frame.request!=='claim'||frame.modality!=='current'||frame.polarity!=='positive')return null;
  const {person,cue,value}=frame.spans;
  if(!person||!cue||!value||frame.groups.person.length!==1||frame.groups.value.length!==1)return null;
  if(frame.field==='name'&&!own(person.text))return null;
  if(!own(person.text)&&!personName(person.text))return null;
  const subject=own(person.text)?PERSONAL:personName(person.text);
  const literal=frame.text;
  const start=person.start-frame.start,end=person.end-frame.start;
  // Check both sides of the entity. Do not discard any unassigned words.
  if(modality.test(clean(literal.slice(0,start)+' '+literal.slice(end)).replace(correction,''))&&
    !(frame.field==='name'&&value.end===frame.start+clean(literal).length&&
      !modality.test(clean(literal.slice(0,value.start-frame.start)))))return null;
  if(value.end<=person.start||/\b(?:from|holiday|travell?ing|abroad|flight|tour|flew|arriv\w*|staying|go|until|just for|comes|born|born in|only for|want|story|read|example|thinks?|wonders?|saw)\b/i.test(literal))return null;
  const before=clean(literal.slice(0,start)).replace(correction,'').replace(greeting,'');
  const after=clean(literal.slice(value.end-frame.start));
  // Do not let the model silently clip an entity, a negation or an argument.
  if(before&&!/^(?:actually|update|correction|in fact|g'day|hi|hey|just so you know|right now|these days|by the way|people|please call|call|you can call)[,:]?$/i.test(before))return null;
  if(after&&!/^(?:home|my home|their home|his home|her home|for fun|by trade|at present|right now|these days|at the moment|now|in a band)$/i.test(after))return null;
  if(frame.field==='city'&&!/\b(?:home|reside\w*|resident|liv\w*|based|settled|moved|relocated|roots|place|dwell\w*|town|city|local)\b/i.test(literal))return null;
  if(frame.field==='name'&&!/\b(?:name|called|call|go by|known as|nickname|answer to)\b/i.test(literal))return null;
  if(frame.field==='hobby'&&!/\b(?:likes?|loves?|enjoy\w*|into|keen|passionate|pleasure|fond|fan|hobby|pastime|spare|free|fun)\b/i.test(literal))return null;
  if(frame.field==='friend'&&!/\b(?:friend|friends|mate|mates)\b/i.test(literal))return null;
  return validate(subject,frame.field,value.text,span,frame.correction==='yes'&&/\b(?:actually|now|correction|update|moved|relocated|settled)\b/i.test(literal),'learned');
}

export function resolveClaims(span,frame,opts={}){
  if(bad.test(span.trim())||refuse.test(span)||negativeAux.test(span))return [];
  // A question can omit its question mark. The legacy inverse home
  // rewrite would otherwise turn an interrogative into a literal city.
  const start=clean(span).replace(greeting,'').replace(correction,'');
  if(/^(?:which|what|where|when|why|who|whose|how)\s/i.test(start))return [];
  const learned=opts.parserOff?null:proposal(frame,span);
  if(opts.rulesOff)return learned?[learned]:[];
  const fixed=grammatical(span);
  if(fixed){
    if(learned&&key(learned.subject,learned.relation)===key(fixed.subject,fixed.relation)&&clean(learned.value).toLowerCase()===clean(fixed.value).toLowerCase())return [{...fixed,via:'agreement'}];
    return [fixed];
  }
  const prior=legacy(span).filter(r=>r.reporter||r.subject===PERSONAL||personName(r.subject));
  if(prior.length)return prior.map(p=>({...p,via:'6.3 rules'}));
  return learned?[learned]:[];
}

// Only a complete, direct, positive request can route an unfamiliar field.
// "Will Bill move?" and "Where did ... used to live?" remain non-current.
export function learnedRequest(frame){
  if(!frame?.accepted||frame.request!=='query'||!durable(frame.field)||frame.modality!=='current'||frame.polarity!=='positive')return;
  const {person,cue}=frame.spans;
  if(!person||!cue||frame.groups.person.length!==1||frame.spans.value)return;
  const text=clean(frame.text);
  if(!/\b(?:which|who|whose|where|what|how|know|remember|recall|remind|tell|city|name|job|pet|instrument|hobby|friend)\b/i.test(text))return;
  if(/'s friend\b|\b(?:before|formerly|used to|did|past|previous|visited|visiting|plans?|move|moving|instead|future|once|already|was|were|whether|possibly|going to|tomorrow|said|says|earlier|could have|might|no|not|never|if|maybe)\b/i.test(text))return;
  const s=frame.text.slice(0,person.start-frame.start), tail=frame.text.slice(person.end-frame.start);
  if(/\b(?:will|may)\b/i.test(s+' '+tail))return;
  const who=person.text;
  if(own(who))return {subject:PERSONAL,relation:frame.field};
  if(/^(they|he|she|their|his|her|him|them)$/i.test(who))return {pronoun:true,relation:frame.field};
  if(personName(who))return {subject:personName(who),relation:frame.field};
}
