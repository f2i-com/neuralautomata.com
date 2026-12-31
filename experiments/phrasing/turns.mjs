import {vocab,weights} from './weights.mjs';
import {consolidate} from '../recall/repair.mjs';

const best=a=>a.indexOf(Math.max(...a));

// A question runs in isolation. Each retry starts from the same before-question
// context and one more round of repair on a temporary copy of the damaged cells.
export async function query(m,mask,turn,adaptive=false){
  const ids=[1,...turn.ids];
  const snapshot=m.snapshot(),holes=mask.slice(),cells=m.cells.slice();
  let rounds=0,initial;
  try{
    for(;;){
      for(const id of ids)await m.step(id);
      const win=best(m.logits),channel=best(m.reads);
      if(!rounds)initial=vocab[win];
      const prob=1/m.logits.reduce((s,v)=>s+Math.exp(v-m.logits[win]),0);
      if(!adaptive||prob>=.9||rounds===4||!consolidate(cells,holes,1).restored){
        return {question:turn.text,word:vocab[win],initial,prob,
          bank:channel,power:m.reads[channel],rounds,tokens:ids.length*(1+rounds)};
      }
      rounds++;
      m.restore({...snapshot,cells:Array.from(cells)});
    }
  }finally{m.restore(snapshot)}
}

// The two scalar projections use the exported weights. This view explains
// which word had the largest normalised contribution to each accumulator.
export function focus(turn){
  const ids=turn.ids.slice(0,-1);
  function peak(row){
    const amounts=ids.map(id=>{
      let score=0;
      for(let i=0;i<48;i++)score+=weights.attention[row*48+i]*weights.emb[id*48+i];
      return Math.exp(score);
    });
    const index=best(amounts);
    return vocab[ids[index]]+' '+Math.round(100*amounts[index]/amounts.reduce((x,y)=>x+y,0))+'%';
  }
  return 'Key · '+peak(0)+(turn.kind==='teach'?'     Value · '+peak(1):'');
}
