/* Pairwise neural votes. Neither the reports nor the older plan are model inputs. */
(()=>{
'use strict';
const H=window.POLICY14;
function unpack(group){
  const W={};
  for(const [k,s] of Object.entries(group)){
    const buf=Uint8Array.from(atob(s),c=>c.charCodeAt(0));
    W[k]=new Float32Array(buf.buffer);
  }
  return (layer,x,rectify=false)=>{
    const w=W[layer+'.weight'],b=W[layer+'.bias']||new Float32Array(w.length/x.length),out=new Float32Array(b.length);
    if(w.length!==x.length*b.length)throw Error('Invalid model dimension.');
    for(let j=0;j<b.length;j++){
      let sum=b[j];
      for(let i=0;i<x.length;i++)sum+=w[j*x.length+i]*x[i];
      out[j]=rectify?Math.max(0,sum):sum;
    }
    return out;
  };
}
const supportNet=unpack(H.support),compare=unpack(H.pair);
const sigmoid=x=>1/(1+Math.exp(-x));
function supportScore(reps,project=supportNet){
  const h=reps.map(r=>project('word',r.vec,true)),zero=new Float32Array(48);
  const pooled=new Float32Array(96);
  h.forEach((z,i)=>{
    const ctx=project('context',[...(h[i-1]||zero),...z,...(h[i+1]||zero)],true);
    for(let k=0;k<48;k++){
      pooled[k]=Math.max(pooled[k],z[k]);
      pooled[48+k]=Math.max(pooled[48+k],ctx[k]);
    }
  });
  return sigmoid(project('output',pooled)[0]);
}
function vote(raw,support,threshold){
  const {slots,decisions,names,start}=raw;
  const rejected=support<threshold;
  const kinds=['link','prefix','target'],ops=[],comparisons=[];
  decisions.forEach((t,id)=>{
    if(kinds.includes(t.syntaxRole))ops.push({id,wins:0,score:0,kind:kinds.map(k=>Number(k===t.syntaxRole))});
  });
  for(let i=0;i<ops.length;i++)for(let j=i+1;j<ops.length;j++){
    const a=ops[i],b=ops[j],gap=[0,0,0,0];
    for(let t=a.id+1;t<b.id;t++){
      const word=decisions[t],k=['open','link','prefix'].indexOf(word.syntaxRole);
      if(k>=0)gap[k]++;
      if(SYNTAX13.boundaries.includes(word.word.toLowerCase()))gap[3]=1;
    }
    const x=[...a.kind,...b.kind,...gap];
    if(H.order.startsWith('counts')){
      for(let k=6;k<10;k++)x[k]=Math.min(1,x[k]);
      x.push(Math.sign(gap[0]-gap[1]),Math.sign(gap[0]-gap[2]),Math.sign(gap[1]-gap[2]));
    }
    const before=sigmoid(compare('output',compare('input',x,true))[0]);
    (before>.5?a:b).wins++;a.score+=before;b.score+=1-before;
    comparisons.push({left:a.id,right:b.id,before});
  }
  const n=ops.length,cycles=n*(n-1)*(n-2)/6-ops.reduce((s,a)=>s+a.wins*(a.wins-1)/2,0);
  const order=ops.sort((a,b)=>b.wins-a.wins||b.score-a.score||a.id-b.id).map(a=>a.id);
  const empty={person:'',fields:[]},target=decisions.find(t=>t.role==='target');
  const valid=slots.filter(Boolean).length===1&&target&&n<=6;
  const candidate=valid&&decisions[order.at(-1)]===target?
    {person:names[slots[start]],fields:order.map(i=>decisions[i].emit)}:empty;
  const plan=rejected?empty:candidate;
  if(plan.person)order.forEach((id,j)=>decisions[id].step=j+1);
  const literalPlan=valid?{person:names[slots[start]],fields:[...decisions.filter(t=>t.role==='link').map(t=>t.emit),target.emit]}:empty;
  return {plan,decisions,literalPlan,candidate,threshold,support,rejected,comparisons,cycles,order};
}
function decodeQuestion(q,reg){
  const raw=Reason13.roles(q,reg);
  const d=vote(raw,supportScore(raw.representations),H.threshold);
  const prev=Reason13.decodeQuestion(q,reg);
  return {...d,oldPlan:prev.plan,oldDecisions:prev.decisions};
}
function run(options={}){
  const d=Reason13.run(options,decodeQuestion);
  d.model='1M · learned order';d.checkpoint=H.order+' + '+H.gate;
  if(d.rejected){
    d.grid={answer:'Unsupported',trace:[],reply:'The reader declined this question.'};
    d.exact={...d.grid};
  }
  return d;
}
window.Reason14={run,decodeQuestion,unpack,supportScore,vote};
})();
