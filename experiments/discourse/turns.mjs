import {consolidate} from '../recall/repair.mjs';
import {vocab} from './weights.mjs';

const best=a=>a.indexOf(Math.max(...a));

export function newLexicon(stored={names:[],values:[]}){
  function words(list,size,max){
    if(!Array.isArray(list)||list.length>size||
       list.some(s=>typeof s!=='string'||s.length>max||!s.trim())||
       new Set(list.map(s=>s.toLowerCase())).size!==list.length)throw Error('Invalid spelling list');
    return list.slice();
  }
  return {names:words(stored.names,8,48),values:words(stored.values,12,64),focus:null};
}

export function label(token,lex){
  if(token>=20&&token<32)return lex.values[token-20]??'Unused value';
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
        return {word,initial,prob,bank,power:model.reads[bank],rounds,tokens:ids.length*(1+rounds)};
      }
      rounds++;
      model.restore({...before,cells:Array.from(cells)});
    }
  }finally{model.restore(before)}
}
