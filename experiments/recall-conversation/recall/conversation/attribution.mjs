// Source labels are provenance. They do not occupy person, topic or value
// slots. Build all annotations before handing one complete entry to Recall 4.
import {parse} from './lexicon.mjs';

const sample='Try “Zoe says Ivy likes mint tea.” Name the person making each report.';
const correction=/^(?:actually|in fact|i meant(?: to say)?|i mean|i confirm|confirm|correction|to correct that|now|these days|right now)(?:,|:)? (?:that )?/i;
const report=/^(.+?) (?:says?|said|told me|tells me|claims?|claimed|reports?|reported|thinks?|believes?):? (?:that )?(.+)$/iu;
const tag=/(?:^| )(?:says?|said|told|tells|claims?|claimed|reports?|reported|thinks?|believes?|according to|correction|confirm|i meant|i mean)(?= |:|$)/i;
const badSource=/(?:^| )(?:not|no|never|neither|cannot|without|perhaps|nobody|can|dislikes?|denies|denied|unsure|really|also|supposedly|didnt|doesnt|dont|might|maybe|may|would|will|could|should|must|is|are|was|were|does|do|did|who|what|how|which|where|when|why|someone|somebody|everyone|a|an|the|that|it|this|but|and|or|i|my|me|you|your|we|our|he|she|they|their|her|his|him|them|lives?|likes?|prefers?|works?|hates?|remember|actually|now)(?: |$)/i;
const person=/^[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:[ '-][\p{L}\p{N}][\p{L}\p{M}\p{N}]*)*$/u;
const same=(a,b)=>a.toLowerCase()===b.toLowerCase();
function speaker(name){
  if(name.length>48||name.split(' ').length>4||!person.test(name)||tag.test(name)||
    badSource.test(name.replace(/^(?:may|will)(?: |$)/i,''))||/n't\b|'s$/i.test(name))throw Error(sample);
  return name;
}

export function parseClaims(text,lex,vocab){
  if(typeof text!=='string'||!text.trim()||text.length>480)return parse(text,lex,vocab);
  const line=text.normalize('NFC').replace(/[‘’]/g,"'").trim().replace(/\s+/g,' ')
    .replace(/, please(?=[.!?]|$)/gi,'')
    .replace(/(^|[.!?;] *)(?:please|hi|hello|hey), /gi,'$1')
    .replace(/(^|[.!?;,] *)(no), /gi,'$1Correction: ')
    .replace(/(^|[.!?;,] *)(actually|in fact|now|these days|right now|i meant(?: to say)?|i mean|i confirm|confirm|correction|to correct that), /gi,'$1$2 ')
    .replace(/(^|[.!?;,] *| (?:and|but|while|whereas) )according to ([^,;.!?]+), */gi,
      (_,start,name)=>start+speaker(name)+' says ');
  if(/^[.!?]|[.!?]{2,}/.test(line))throw Error(sample);
  const annotations=[];
  const cleaned=line.replace(/([^.!?]+)([.!?]?)/g,(_,sentence,stop)=>{
    let source=null;
    const parts=sentence.trim().split(/\s*[,;]\s*(?:(?:and|while|but|whereas) )?| (?:and|while|but|whereas) /i);
    return parts.map(body=>{
      const old=/^according to (.+?) the best colou?r is (.+)$/i.exec(body);
      if(old)body=speaker(old[1])+' says '+old[1]+' likes '+old[2];
      const explicit=correction.test(body);
      // “Zoe says … but actually …” returns to the writer. A temporal
      // continuation such as “and now lives in Perth” stays with Zoe.
      if(explicit&&!/^(?:now|these days|right now)\b/i.test(body))source=null;
      body=body.replace(correction,'').replace(/^i think /i,'');
      const match=report.exec(body);
      if(match){
        source=speaker(match[1]);
        // In indirect speech, "Ivy says she likes" names Ivy herself.
        // "Ivy says I like" refers to the writer, the separate You slot.
        body=match[2].replace(/^(?:he|she|they) /i,()=>source+' ')
          .replace(/^(?:his|her|their) /i,()=>source+"'s ");
      }
      if(!body||tag.test(body))throw Error(sample);
      const changed=explicit||/\b(?:now|currently|moved to|these days|actually)\b/i.test(body);
      body=body.replace(/ actually (?=(?:likes?|lives?|works?|prefers?|loves?|is|has|moved) )/i,' ');
      annotations.push({source,changed,attributed:!!match});
      return body;
    }).join(', ')+stop;
  });
  const result=parse(cleaned,lex,vocab);
  if(result.turns.length!==annotations.length)throw Error(sample);
  for(const [i,turn] of result.turns.entries()){
    const {source,changed,attributed}=annotations[i];
    if(turn.kind!=='teach'){
      if(attributed)throw Error(sample);
      continue;
    }
    // A bare verb after a speaker label must not inherit an unrelated
    // person from an earlier entry. Joined continuations still use focus.
    if(attributed&&turn.ref)throw Error(sample);
    turn.source=source;
    turn.intent=source?(same(turn.name,source)?'correct':'report'):
      changed||turn.name==='You'?'correct':'plain';
  }
  return result;
}
