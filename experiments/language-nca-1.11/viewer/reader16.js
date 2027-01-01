/* Same learned pair comparator, with adapted lexical roles and support weights. */
(()=>{
'use strict';
const H=window.HEADS16;
const tagger=Reason14.unpack(H.roles),gate=Reason14.unpack(H.support);
function supportScore({representations,slots,decisions}){
  const number=new Float32Array(448),zero=new Float32Array(48),pooled=new Float32Array(96);
  number[0]=H.number;
  const h=representations.map((r,i)=>{
    const numeric=!slots[i]&&/^\p{Nd}+$/u.test(decisions[i].word);
    return gate('word',numeric?number:r.vec,true);
  });
  h.forEach((z,i)=>{
    const near=gate('context',[...(h[i-1]||zero),...z,...(h[i+1]||zero)]);
    const extra=gate('extra',[...(h[i-2]||zero),...(h[i+2]||zero),...(h[i-3]||zero),...(h[i+3]||zero)]);
    for(let k=0;k<48;k++){
      pooled[k]=Math.max(pooled[k],z[k]);
      pooled[48+k]=Math.max(pooled[48+k],near[k]+extra[k]);
    }
  });
  return 1/(1+Math.exp(-gate('output',pooled)[0]));
}
function decodeQuestion(q,reg){
  const raw=Reason13.roles(q,reg,tagger,!!H.roles['wide.weight']);
  const support=supportScore(raw);
  const d=Reason14.vote(raw,support,H.cutoff);
  const old=Reason15.decodeQuestion(q,reg);
  return {...d,oldPlan:old.plan,oldDecisions:old.decisions,oldSupport:old.support,
          oldRejected:old.rejected,oldCandidate:old.candidate,oldThreshold:old.threshold};
}
function run(options={}){
  const d=Reason13.run(options,decodeQuestion);
  d.model='1M · time and wording';d.checkpoint=H.role+' + '+H.gate;
  const decline=()=>({answer:'Unsupported',trace:[],reply:'The reader declined this question.'});
  if(d.rejected){d.grid=decline();d.exact=decline();}
  if(d.oldRejected)d.old=decline();
  return d;
}
window.Reason16={run,decodeQuestion};
})();
