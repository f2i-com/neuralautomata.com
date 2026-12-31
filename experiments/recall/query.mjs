import {vocab} from './weights.mjs';
import {consolidate} from './repair.mjs';

const best=a=>a.indexOf(Math.max(...a));

// A question runs in isolation. Each retry starts from the same before-question
// context and one more round of repair on a temporary copy of the damaged cells.
export async function query(m,mask,name,wording='plain',adaptive=false){
  const words=['What','does',name,'like'];
  if(wording==='before')words.unshift('Now');
  if(wording==='after')words.push('Now');
  const ids=[1,...words.map(w=>vocab.indexOf(w)),3];
  const snapshot=m.snapshot(),holes=mask.slice(),cells=m.cells.slice();
  let rounds=0,initial;
  try{
    for(;;){
      for(const id of ids)await m.step(id);
      const win=best(m.logits),channel=best(m.reads);
      if(!rounds)initial=vocab[win];
      const prob=1/m.logits.reduce((s,v)=>s+Math.exp(v-m.logits[win]),0);
      if(!adaptive||prob>=.9||rounds===4||!consolidate(cells,holes,1).restored){
        return {question:words.join(' ')+'?',word:vocab[win],initial,prob,
          bank:channel===16?-1:channel,power:m.reads[channel],rounds,tokens:ids.length*(1+rounds)};
      }
      rounds++;
      m.restore({...snapshot,cells:Array.from(cells)});
    }
  }finally{m.restore(snapshot)}
}
