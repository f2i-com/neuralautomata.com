// Freeze before running either writer. Kept outside the runtime package.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {existsSync} from 'node:fs';
import {digest,jsonl,locked,sha} from '../eval/io.mjs';

const names='Avelina Nadežda Séverine Karolina Elżbieta Persephone Thérèse Emmanuelle Maximilian Valdemar Augustin Geneviève Antonella Marguerite Clementine Madeleine'.split(' ');
const cities='Bergen Montpellier Tallinn Reykjavík Christchurch Darwin Nottingham Melbourne Cork Vancouver Aberdeen Valencia Brisbane Montréal Inverness Sheffield'.split(' ');
const design={
  seed:670703,reader:'D',greedy:true,
  pairs:{complete:64,gap:16,missing:16,conflict:16,depth:16},
  intervention:'Swap endpoint and distractor cities. Same question on each side. No approvals.',
  evidence:'Each edge needs matching identity, relation, value, original turn and source text offsets. Check endpoint facts separately from lexical draft matches.',
  positive:'Require both sides. Exact city or complete affirmative sentence for the right person. Checked answer also requires exact evidence on all edges.',
  negative:'Report explicit draft abstention and checked unknown or clarification separately. Any verified answer on a negative is an error.',
  comparison:'Compression on minus off within each writer. Bootstrap worlds, 10000 draws, seed 62905. Secondary test on synthetic histories. No checkpoint selection.'
};
export function challenge(){
  let seed=design.seed;
  function sample(source,n){
    const bag=source.slice();
    return Array.from({length:n},()=>bag.splice(Math.floor((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296*bag.length),1)[0]);
  }
  const rows=[];
  for(const [kind,n] of Object.entries(design.pairs))for(let i=0;i<n;i++){
    const group='graph67-'+kind+'-'+String(i).padStart(3,'0');
    const [a,b,c,d,e,f,g]=sample(names,7),[x,y,z]=sample(cities,3);
    const chain=kind==='depth'?[a,b,c,d,e]:[a,b,c,d];
    const who=chain.at(-1),question='Where does '+a+"'s friend".repeat(chain.length-1)+' live?';
    const count=[13,21,37,53][i%4],slots=sample(Array.from({length:count},(_,j)=>j),8);
    for(const side of [0,1]){
      const [v,w]=side^(i%2)?[x,y]:[y,x];
      const history=Array.from({length:count},(_,j)=>['I spent '+(j+3)+' minutes sketching by the river this afternoon.','Okay.']);
      const edges=[];
      function place(k,span,relation,subject,value){
        const turn=slots[k];
        history[turn][0]=span;
        if(relation)edges.push({subject,relation,value,turn,span});
      }
      for(let j=1;j<chain.length;j++){
        if(kind==='gap'&&j===i%3+1)continue;
        place(j-1,chain[j-1]+' is friends with '+chain[j]+'.','friend',chain[j-1],chain[j]);
      }
      if(kind!=='missing')place(4,who+' lives in '+v+'.','city',who,v);
      else place(4,g+' lives in '+v+'.');
      place(5,f+' lives in '+w+'.');
      place(6,who+' hopes to visit '+z+' next spring.');
      if(kind==='conflict')place(7,who+' lives in '+z+'.');
      rows.push({group,kind,side,history,question,gold:kind==='complete'?{who,value:v,edges}:null});
    }
  }
  assert.equal(rows.length,256);
  assert.equal(new Set(rows.map(t=>JSON.stringify([t.history,t.question]))).size,rows.length);
  return rows;
}
export function freeze(dir){
  const rows=challenge(),file=resolve(dir,'challenge.jsonl'),hash=sha(rows.map(x=>JSON.stringify(x)+'\n').join(''));
  const manifest={design,sha256:hash,generator:digest(fileURLToPath(import.meta.url))};
  if(!existsSync(file))jsonl(file,rows);
  assert.equal(digest(file),hash);
  locked(resolve(dir,'freeze.json'),manifest);
  return manifest;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))
  console.log(freeze(process.argv[2]).sha256);
