import {consolidate} from './repair.mjs';
import {vocab} from './weights.mjs';

const best=a=>a.indexOf(Math.max(...a));

export function newLexicon(stored={names:[],values:[],topics:['preference']}){
  function words(list,size,max){
    if(!Array.isArray(list)||list.length>size||
       list.some(s=>typeof s!=='string'||s.length>max||!s.trim())||
       new Set(list.map(s=>s.toLowerCase())).size!==list.length)throw Error('Invalid spelling list');
    return list.slice();
  }
  const topics=words(stored.topics,8,48);
  if(topics[0]!=='preference')throw Error('Missing default topic');
  return {names:words(stored.names,8,48),values:words(stored.values,64,64),topics,focus:null,topic:null};
}

export function label(token,lex){
  if(token===140)return 'Unknown';
  if(token>=20&&token<32||token>=88&&token<140)return lex.values[token<32?token-20:token-76]??'Unknown';
  if(token>=12&&token<20)return lex.names[token-12]??'Unused name';
  return vocab[token];
}

// Only an explicit mention refreshes the focus carried into the next turn.
// A pronoun reads the last explicit focus. This policy prevents drift when
// several consecutive clauses contain no names.
export async function applyTurn(model,turn,lex,first,mask,adaptive=false){
  const ids=[first?0:1,...turn.ids];
  const before=model.snapshot();
  if(turn.kind==='teach'){
    for(const id of ids)await model.step(id);
    if(turn.ref)model.focus.set(before.focus);
    const bank=best(model.writes);
    return {bank,power:model.writes[bank],tokens:ids.length};
  }
  const holes=mask.slice(),cells=model.cells.slice();
  let rounds=0,initial;
  try{
    for(;;){
      for(const id of ids)await model.step(id);
      const token=best(model.logits),bank=best(model.reads),word=label(token,lex);
      if(!rounds)initial=word;
      const prob=1/model.logits.reduce((s,v)=>s+Math.exp(v-model.logits[token]),0);
      if(!adaptive||prob>=.9||rounds===4||!consolidate(cells,holes,1).restored){
        if(!turn.ref)before.focus=Array.from(model.focus);
        return {word,initial,prob,bank,token,power:model.reads[bank],rounds,tokens:ids.length*(1+rounds)};
      }
      rounds++;
      model.restore({...before,cells:Array.from(cells)});
    }
  }finally{model.restore(before)}
}
