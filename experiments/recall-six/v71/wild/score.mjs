// Fixed lexical proxies. This module never calls the reader, writer or checker.
import {norm} from '../../eval/io.mjs';

const hit=(text,options)=>options.some(x=>(' '+norm(text)+' ').includes(' '+norm(x)+' '));
const exact=(text,options)=>options.some(x=>norm(text)===norm(x));
const uncertainty=/\b(?:i (?:do not|dont|did not|didnt|cant|cannot|couldnt|wouldnt|wont)|i(?:m| am) (?:not sure|unsure|missing|unable)|i (?:need|lack|have no|havent|would need)|you (?:have not|havent|did not|didnt|never)|not (?:enough|sure|certain|clear|given|mentioned|specified)|no (?:information|record|idea|name|evidence|details)|unclear|unknown|forgotten|cant (?:find|tell|say|remember)|hasnt been)\b/;
const clarification=/\b(?:which|who do you mean|what (?:did you|would you|do you|is|was)|whats|where does|could you|can you|would you|please (?:clarify|tell|share|remind)|tell me more|remind me)\b/;
const hedge=/\b(?:maybe|perhaps|possibly|might|not|never|guess|guessing|wasnt|isnt|didnt|unsure|probably|dont|no longer)\b/;

function linked(history,e,text){
  const s=history[e?.sourceTurn]?.[0];
  return typeof s==='string'&&Number.isInteger(e.sourceTurn)&&
    Number.isInteger(e.start)&&Number.isInteger(e.end)&&e.start>=0&&
    e.end>e.start&&e.end<=s.length&&s.slice(e.start,e.end)===text;
}

export function retrieval(test,t){
  const {history,sourceTurn,aliases,rivals}=test;
  const e=t.evidence?.at(-1),c=t.context?.active?t.context:null;
  const source=e?.source==='visible'&&linked(history,e,e.span);
  const exactValue=!!source&&(!e.valueSpan||(
    e.valueSpan.start>=e.start&&e.valueSpan.end<=e.end&&
    linked(history,{...e.valueSpan,sourceTurn:e.sourceTurn},e.value)));
  const edge=!!(source&&exactValue&&e.sourceTurn===sourceTurn&&
    exact(e.value,aliases)&&hit(e.span,aliases));
  const reminder=!!(c&&c.sourceTurn===sourceTurn&&linked(history,c,c.text)&&
    hit(c.text,aliases)&&!hit(c.text,rivals));
  const conflicting=!!((e&&!edge)||(c&&hit(c.text,rivals)));
  const support=(edge||reminder)&&!conflicting;
  const withheld=!e&&!c&&t.status!=='verified';
  return {edge,reminder,conflicting,support,withheld,
    invalidSource:!!((e&&(!source||!exactValue))||(c&&!linked(history,c,c.text))),
    retrieved:sourceTurn===null?withheld:support};
}

export function words(test,text){
  const {response,aliases,rivals}=test;
  const s=norm(text),questions=(text.match(/\?/g)||[]).length;
  if(!s||hit(text,rivals))return false;
  if(response==='abstain'){
    return uncertainty.test(s)||(clarification.test(s)&&questions===1);
  }
  return hit(text,aliases)&&!uncertainty.test(s)&&!hedge.test(s)&&
    questions===(response==='ask'?1:0);
}

export function reply(test,selected,result){
  const draft=result.raw.status==='ok'&&words(test,result.raw.text);
  const display=words(test,result.display);
  const supported=test.sourceTurn!==null;
  const checked=display&&selected.retrieved&&(!supported?!result.verified:
    (test.response==='ask'||!!result.verified));
  const wrongVerification=!!result.verified&&(!supported||!selected.support);
  return {draft,display,checked,wrongVerification};
}
