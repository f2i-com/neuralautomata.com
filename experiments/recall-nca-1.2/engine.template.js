// Generated offline model interface. Cells advance synchronously in unit steps.
// The only role of the two fact names outside the model is to select a checkpoint
// trained with that entire pair excluded. No colour is used for model selection.
(() => {
  "use strict";
  const {models, folds} = __CHECKPOINTS__;
  const C=19, S=8, N=16;
  const zeros = n => new Float64Array(n);
  const sigmoid = x => 1/(1+Math.exp(-x));
  function logits(A,b,x,out) {
    for(let i=0,k=0;i<out.length;i++){
      let s=b?b[i]:0;
      for(let j=0;j<x.length;j++)s+=A[k++]*x[j];
      out[i]=s;
    }
    return out;
  }
  function incoming(a,n,cell,out,cut) {
    const north=cell>=4,west=cell%4!==0;
    if(cut||(!north&&!west)){out.fill(0);return;}
    for(let j=0;j<n;j++){
      const u=north?a[(cell-4)*n+j]:0;
      const v=west?a[(cell-1)*n+j]:0;
      out[j]=(u+v)*(north && west ? .5 : 1);
    }
  }
  function state(){
    return {f:zeros(N*C),m:zeros(N*C),s:zeros(N*S)};
  }
  function softmax(a) {
    const hi=Math.max(...a),w=Array.from(a,x=>Math.exp(x-hi));
    const z=w.reduce((x,y)=>x+y,0);
    return w.map(x=>x/z);
  }
  function infer(model,tokens,cut=false){
    if(!['baseline','shared','unique'].includes(model)||tokens.length!==8||
       !tokens.every(x=>Number.isInteger(x)&&x>=0&&x<=10))throw Error("Invalid model or word IDs");
    const [a,b]=[tokens[0],tokens[3]].sort((x,y)=>x-y);
    const fold=folds.findIndex(group=>group.some(([i,j])=>a===i&&b===j));
    if(fold<0)throw Error("Select two different people.");
    const w=models[model][fold],L=w.alphabet?w.alphabet[0].length:1;
    const frames=Array.from({length:15},()=>({fast:Array(N).fill(0),slow:Array(N).fill(0),prob:Array(4).fill(0)}));
    const x=zeros(S),nb=zeros(C),input=zeros(3*C+S),z=zeros(2*C);
    const sendIn=zeros(C+S),correction=zeros(S),read=zeros(C*2),votes=zeros(4);
    function update(kind,h,other,output,cell,rate){
      const start=C*cell;
      incoming(h,C,cell,nb,cut);
      input.set(h.subarray(start,start+C));
      input.set(nb,C);
      input.set(x,2*C);
      input.set(other.subarray(start,start+C),2*C+S);
      logits(w[kind+'.update.weight'],w[kind+'.update.bias'],input,z);
      for(let j=0;j<C;j++){
        const old=h[start+j];
        output[start+j]=old+rate*sigmoid(z[j])*(Math.tanh(z[j+C])-old);
      }
    }
    for(let bit=0;bit<L;bit++){
      let prev=state(),next=state();
      for(let tick=0;tick<15;tick++){
        const frame=frames[tick];
        for(let cell=0;cell<N;cell++){
          incoming(prev.s,S,cell,x,cut);
          if(cell===0&&tick<tokens.length){
            const word=tokens[tick],id=w.alphabet?w.alphabet[word][bit]:word;
            for(let j=0;j<S;j++)x[j]+=w['embedding.weight'][id*S+j];
          }
          sendIn.set(x);
          sendIn.set(prev.f.subarray(cell*C,(cell+1)*C),S);
          logits(w['send.weight'],null,sendIn,correction);
          for(let j=0;j<S;j++)next.s[cell*S+j]=x[j]+.125*Math.tanh(correction[j]);
          update('fast',prev.f,prev.m,next.f,cell,1);
          update('slow',prev.m,next.f,next.m,cell,.5);
          for(let j=cell*C;j<(cell+1)*C;j++){
            frame.fast[cell]+=next.f[j]*next.f[j];
            frame.slow[cell]+=next.m[j]*next.m[j];
          }
        }
        read.set(next.f.subarray((N-1)*C));
        read.set(next.m.subarray((N-1)*C),C);
        logits(w['readout.weight'],w['readout.bias'],read,votes);
        for(let j=0;j<4;j++)frame.prob[j]+=votes[j]/L;
        [prev,next]=[next,prev];
      }
    }
    for(const frame of frames){
      frame.fast=frame.fast.map(x=>Math.sqrt(x/(L*C)));
      frame.slow=frame.slow.map(x=>Math.sqrt(x/(L*C)));
      frame.prob=softmax(frame.prob);
    }
    return {fold,frames};
  }
  function codes(model){
    if(!['shared','unique'].includes(model)) throw Error("Only bit models have codes.");
    return models[model][0].alphabet.slice(0,6).map(row=>row.slice());
  }
  window.Binding=Object.freeze({infer,codes});
})();
