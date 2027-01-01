// Offline inference. Shared learned weights, no fact lookup or target labels.
(() => {
  "use strict";
  const {names,colours,models}=__WEIGHTS__;
  const zeros=n=>new Float64Array(n);
  const sigmoid=x=>1/(1+Math.exp(-x));
  const linear=(w,x)=>w.map(row=>{
    let a=0;
    for(let j=0;j<x.length;j++)a+=row[j]*x[j];
    return a;
  });
  const cell=()=>({k:zeros(16),m:zeros(128),s:zeros(22)});
  const grid=()=>Array.from({length:16},cell);
  function read({k,m},reader){
    const v=zeros(8);
    for(let j=0;j<16;j++)for(let b=0;b<8;b++)v[b]+=k[j]*m[j*8+b];
    const logits=linear(reader,v), high=Math.max(...logits);
    const p=logits.map(x=>Math.exp(x-high)),sum=p.reduce((a,b)=>a+b);
    return p.map(x=>x/sum);
  }
  const valid=(v,n)=>Number.isInteger(v)&&v>=0&&v<n;
  function infer(facts,query,gap=0,mode='normal',model='primary'){
    if(!['primary','reset'].includes(model))throw Error('Unknown checkpoint');
    const {vocab,first,second,reader}=models[model];
    if(!Array.isArray(facts)||!facts.length||!facts.every(([n,c])=>valid(n,16)&&valid(c,4))||
       !valid(query,16)||!valid(gap,4097)||!['normal','clear','erase','cut'].includes(mode))
      throw Error('Invalid fact, query, delay or intervention');
    const tokens=facts.flatMap(([n,c])=>[n,20,16+c]);
    for(let i=0;i<gap;i++)tokens.push(21);
    const at=tokens.length;
    tokens.push(query,20,...Array(7).fill(21));
    let prev=grid(),next=grid();
    const frames=[];
    for(let t=0;t<tokens.length;t++){
      if(t===at&&(mode==='clear'||mode==='erase')){
        for(const c of prev){
          c.k.fill(0); c.s.fill(0);
          if(mode==='erase')c.m.fill(0);
        }
      }
      const fast=[],slow=[];
      for(let i=0;i<16;i++){
        const {k,m,s}=next[i],old=prev[i];
        const n=i>=4?prev[i-4]:null,w=i%4?prev[i-1]:null;
        const avg=(field,j)=>n&&w?(n[field][j]+w[field][j])/2:(n||w)[field][j];
        if(i===0)s.set(vocab[tokens[t]]);
        else if(mode==='cut')s.fill(0);
        else for(let j=0;j<22;j++)s[j]=avg('s',j);
        const features=s.subarray(16);
        const active=features.reduce((a,b)=>a+b);
        const gates=linear(second,linear(first,features).map(Math.tanh));
        const latch=active*sigmoid(gates[0]),write=active*sigmoid(gates[1]),remove=active*sigmoid(gates[2]);
        const projection=zeros(8);
        for(let j=0;j<128;j++){
          m[j]=i===0||mode==='cut'?old.m[j]:.75*old.m[j]+.25*avg('m',j);
          projection[j%8]+=old.k[j>>3]*m[j];
        }
        for(let b=0;b<8;b++){
          const delta=write*Math.tanh(gates[b+3])-remove*projection[b];
          for(let j=0;j<16;j++)m[8*j+b]+=old.k[j]*delta;
        }
        for(let j=0;j<16;j++)k[j]=old.k[j]+latch*(s[j]-old.k[j]);
        fast.push(Math.hypot(...k));
        const magnitude=Math.hypot(...m);
        slow.push(magnitude/(1+magnitude));
      }
      frames.push({fast,slow,prob:read(next[15],reader)});
      [prev,next]=[next,prev];
    }
    return {frames};
  }
  window.Recall13=Object.freeze({names,colours,infer});
})();
