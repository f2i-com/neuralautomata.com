/* Learned temporal selection, field votes and support. Values enter only during replay. */
(()=>{
'use strict';
const H=window.HEADS17, tagger=Reason14.unpack(H.roles);
const gate=Reason14.unpack(H.support), time=Reason14.unpack(H.selector);
const mask=new Float32Array(448),date=new Float32Array(448);
mask[0]=H.number;date[1]=H.number;
const sigmoid=x=>1/(1+Math.exp(-x));
function decodeQuestion(q,reg){
  const raw=Reason13.roles(q,reg,tagger,true,mask);
  const vec=raw.representations.map(r=>r.vec);
  const numbers=[],zero=new Float32Array(32);
  let ambiguous=false,year=null;
  vec.forEach((row,i)=>{
    if(row!==mask)return;
    const near=H.window.flatMap(k=>[...(vec[i+k]?time('word',vec[i+k],true):zero)]);
    const score=sigmoid(time('output',time('context',near,true))[0]);
    const word=raw.decisions[i].word,use=score>=.5;
    numbers.push({word,index:i,score,kind:use?'year':'identifier'});
    if(use){
      if(year!==null||!/^[1-9]\d{3}$/.test(word))ambiguous=true;
      else year=Number(word);
    }
  });
  for(const n of numbers)if(n.kind==='year')vec[n.index]=date;
  const h=vec.map(r=>gate('word',r,true)),blank=new Float32Array(48),pooled=new Float32Array(96);
  h.forEach((z,i)=>{
    const near=gate('context',[...(h[i-1]||blank),...z,...(h[i+1]||blank)]);
    const extra=gate('extra',[...(h[i-2]||blank),...(h[i+2]||blank),...(h[i-3]||blank),...(h[i+3]||blank)]);
    for(let k=0;k<48;k++){
      pooled[k]=Math.max(pooled[k],z[k]);
      pooled[48+k]=Math.max(pooled[48+k],near[k]+extra[k]);
    }
  });
  const support=sigmoid(gate('output',pooled)[0]);
  const d=Reason14.vote(raw,ambiguous?0:support,H.cutoff);
  const old=Reason16.decodeQuestion(q,reg);
  return {...d,support,ambiguous,year,numbers,oldPlan:old.plan,oldDecisions:old.decisions,
    oldSupport:old.support,oldRejected:old.rejected,oldCandidate:old.candidate,oldThreshold:old.threshold};
}
window.Reason17={decodeQuestion};
})();
