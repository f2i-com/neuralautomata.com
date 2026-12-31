// English only. Keep the established Story grammar for the final question.
import {question} from '../prose/read.mjs';
import {askAbout,same} from '../story/board.mjs';
import {reply} from '../story/reply.mjs';

// Retain the original grammar so the first independent test can be replayed.
export function initialPlan(text){
  if(typeof text!=='string'||text.length>240)return null;
  let s=text.normalize('NFC').replace(/[‘’]/g,"'").trim().replace(/\s+/g,' ')
    .replace(/[?.]$/,'').replace(/^please /i,'').replace(/^(what|who|where)'s /i,'$1 is ');
  if(!s||/[?.!;:<>"\u0000]/.test(s))return null;
  // Turn nested “the friend of the friend of X” into the same possessive
  // chain as “X's friend's friend”. Preserve case for compound names.
  s=s.replace(/(?:\b(?:the )?(?:best )?friend of )+([\p{L}\p{M}'-]+(?: \p{Lu}[\p{L}\p{M}'-]*){0,3})/gu,
    (whole,name)=>name+"'s friend".repeat(whole.match(/friend of /g).length));
  s=s.replace(/^(?:what|which) is (?:the )?(job|city|instrument|pet|hobby|occupation) of (.+)$/i,"What is $2's $1");
  const chain=/(?:'s (?:best )?friend\b)+/ig;
  const links=chain.exec(s);
  if(!links||chain.exec(s))return null;
  const before=s.slice(0,links.index),after=s.slice(links.index+links[0].length);
  let n=links[0].match(/'s /ig).length;
  if(n>4)return null;
  let q;
  if(!after){
    // “Who is Mira's friend's friend?” ends in a link, not an attribute.
    q=question(before+"'s friend");
    n--;
  }else q=question(before+after);
  if(!q||n<1||n>3||!(' '+before.toLowerCase()).endsWith(' '+q.subject.toLowerCase()))return null;
  return {subject:q.subject,relations:[...Array(n).fill('friend'),q.relation]};
}

export function plan(text){
  const original=initialPlan(text);
  if(original||typeof text!=='string'||text.length>240)return original;
  // A possessive suffix on a compound name belongs *after* the added link.
  // “the friend of Kai Lee's friend” becomes “Kai Lee's friend's friend”.
  const s=text.normalize('NFC').replace(/[‘’]/g,"'").trim().replace(/\s+/g,' ')
    .replace(/(?:\b(?:the )?(?:best )?friend of )+([\p{L}\p{M}'-]+(?: \p{Lu}[\p{L}\p{M}'-]*){0,3})'s /gu,
      (phrase,name)=>name+"'s friend".repeat(phrase.match(/friend of /g).length)+"'s ")
    .replace(/^(?:can you |could you )?tell me (?:about )?(?:the )?(job|city|instrument|hobby|pet|occupation) of /i,'What is the $1 of ')
    .replace(/^what(?: is|'s) (?:the )?name of /i,'Who is ')
    .replace(/ do in (?:their|his|her) spare time([?.]?)$/i,' do for fun$1');
  return initialPlan(s);
}

const step=(q,p)=>({...q,value:p.current?.value??null,index:p.index,rank:p.rank});
export async function reason(board,text,tick){
  const path=plan(text);
  if(!path)return null;
  let subject=path.subject;
  const steps=[];
  for(const [i,relation] of path.relations.entries()){
    const q={subject,relation};
    if(i<path.relations.length-1){
      const p=await board.lookup(q);
      if(p.current){
        steps.push(step(q,p));
        subject=p.current.value;
        continue;
      }
      // Ask for the missing intermediate fact. Never invent the next subject.
    }
    const out=await reply(board,askAbout(q),{tick});
    if(out.kind==='unsupported')return null;
    // A correction during generation can invalidate a previously correct path.
    for(const prior of steps){
      const latest=await board.lookup(prior);
      if(!same(latest.current?.value,prior.value)){
        return {kind:'clarify',text:'A link changed. Please ask again.',value:null,
          reason:'A friend changed during the lookup.',steps:[],relations:path.relations};
      }
    }
    steps.push(step(q,out));
    return {...out,steps,relations:path.relations};
  }
}
