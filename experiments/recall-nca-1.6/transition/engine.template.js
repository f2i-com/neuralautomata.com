// Generated from the frozen 1.4 readers and fitted causal transition heads.
// Orthogonal keys let each target projection evolve independently in silence.
(() => {
 "use strict";
 const models=__MODELS__;
 const masks={input:[0],inverse:Array.from({length:15},(_,i)=>i+1),all:Array.from({length:16},(_,i)=>i),none:[],reader:[15]};
 const labels=['Confirmed','Conflict','Unknown'];
 const values='Will Bill Maya Tess Luca Noor Ava Kai Zara Hugo Iris Finn Rosa Theo Lina Jude red blue green gold Unknown Conflict'.split(' ');
 const argmax=a=>a.indexOf(Math.max(...a));
 const linear=(W,b,x)=>W.map((w,i)=>w.reduce((a,v,j)=>a+v*x[j],b?b[i]:0));
 const softmax=logits=>{
    const max=Math.max(...logits),p=logits.map(y=>Math.exp(y-max)),sum=p.reduce((a,b)=>a+b,0);
    return p.map(y=>y/sum);
 };
 // Input by source and candidate. Unmentioned hidden vectors vanish since
 // the first frozen layer has no bias. Keep the full 22-way normalisation.
 function old(w,entries){
    const h=Array(16).fill(0),l=Array(20).fill(w.b0[0]);
    for(const [id,x] of entries){
      const z=linear(w.F,null,x).map(Math.tanh);
      for(let j=0;j<16;j++)h[j]+=z[j];
      l[id]=linear(w.H,w.b0,z)[0];
    }
    const status=linear(w.S,w.b1,h).map(Math.tanh);
    return softmax(l.concat(linear(w.O,w.b2,status)));
 }
 function bank(a,b,index){return [1-a[index],a[index],1-b[index],b[index]];}
 const transformed=x=>Math.log1p(100*Math.min(1,x))/Math.log(101);
 function assess(weights,current,past1,past4,input,upstream){
    const [a,b,c,d]=current,A=Math.max(1e-12,a+b),B=Math.max(1e-12,c+d);
    const tv=.5*(Math.abs(a/A-c/B)+Math.abs(b/A-d/B));
    const features=[Math.min(a+b,c+d),Math.max(a+b,c+d),tv,Math.max(Math.min(a,b),Math.min(c,d))];
    for(const v of [past1,past4,input,upstream]){
       features.push(transformed(Math.max(...current.map((x,i)=>Math.abs(x-v[i])))));
    }
    const [W,bias,V,c0]=weights;
    const y=linear(V,c0,linear(W,bias,features).map(Math.tanh));
    const evidenceProb=softmax(y.slice(0,3));
    const settling=1/(1+Math.exp(-y[3]));
    return {evidence:labels[argmax(evidenceProb)],evidenceProb,settling,unsettled:settling>=.5};
 }
 function step(x,rate){
    return x.map((v,i)=>{
       if(i===0)return v;
       const up=i>=4?i-4:i-1,left=i%4?i-1:i-4;
       return (1-rate)*v+rate*.5*(x[up]+x[left]);
    });
 }
 function run({seed=1,mode='both',mask='input',strength=1,rate=.2}={}){
    const w=models[seed];
    if(!w||!['A','B','both','clone','real','correction','missing'].includes(mode))throw Error("Unknown checkpoint or preset.");
    const ids=Array.isArray(mask)?mask:masks[mask];
    if(!Array.isArray(ids)||ids.some(i=>!Number.isInteger(i)||i<0||i>15)||!Number.isFinite(rate)||rate<0||rate>1||
       !Number.isFinite(strength)||strength<0||strength>1)throw Error("Invalid edit.");
    // Will trusts Maya and Bill are the only populated candidate components
    // for this key. Clone copies the exact tick-28 local state to all cells.
    let a=Array(16).fill(0),b=a.slice();
    if(mode==='clone'){
      let x=a.slice();x[0]=1;
      for(let tick=0;tick<28;tick++)x=step(x,.2);
      a.fill(x[15]);b.fill(x[15]);rate=0;
    }else if(mode==='real'||mode==='correction'){
      a.fill(1);b.fill(mode==='real'?0:1);rate=0;
    }else if(mode==='missing'){
      rate=0;
    }else for(const i of ids){
      if(mode!=='B')a[i]=strength;
      if(mode!=='A')b[i]=strength;
    }
    // The other 63 orthogonal keys retain their settled, identical source
    // values. Check all of them with this seed's unmodified output network.
    let bystanders=0;
    for(let k=0;k<64;k++)if(k!==1){
       const id=k%4?(k+1)%16:16+(k>>2)%4;
       bystanders+=Number(argmax(old(w,[[id,[1,1]]]))===id);
    }
    const states=[];
    for(let t=0;t<=71;t++){
      const at=i=>mode==='missing'?[0,0,0,0]:bank(a,b,i);
      const up=at(11),left=at(14);
      states.push({current:at(15),input:at(0),up:up.map((v,i)=>.5*(v+left[i])),a,b});
      a=step(a,rate);b=step(b,rate);
    }
    return Array.from({length:65},(_,wait)=>{
      const tick=wait+7,s=states[tick],z=s.current;
      const prob=old(w,[[2,[z[0],z[2]]],[1,[z[1],z[3]]]]);
      const status=assess(w.head,z,states[tick-1].current,states[tick-4].current,s.input,s.up);
      return {wait,tick,answer:values[argmax(prob)],confidence:Math.max(...prob),prob,
        unknown:prob[20],conflict:prob[21],maya:prob[2],bill:prob[1],
        bankA:z.slice(0,2),bankB:z.slice(2),gridA:states[wait].a,gridB:states[wait].b,bystanders,...status};
    });
 }
 window.Transition16=Object.freeze({run});
})();
