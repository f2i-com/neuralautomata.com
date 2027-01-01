// Generated from seed 1. Every frame is a synchronous 4x4 update.
(() => {
  "use strict";
  const {names,relations,values,gates,keys,features,object,status,out}=__WEIGHTS__;
  const zeros=n=>new Float64Array(n);
  const board=()=>Array.from({length:16},()=>({m:zeros(64*40),pulse:null}));
  const linear=([w,b],x)=>w.map((row,i)=>{
    let y=b?b[i]:0;
    for(let j=0;j<row.length;j++)y+=row[j]*x[j];
    return y;
  });
  function read(cell){
    const z=zeros(40);
    if(cell.pulse){
      const k=cell.pulse.key;
      for(let d=0;d<64;d++)for(let h=0;h<40;h++)z[h]+=k[d]*cell.m[40*d+h];
    }
    const sum=zeros(16), scores=[];
    for(let v=0;v<20;v++){
      const h=linear(features,[z[v],z[v+20]]).map(Math.tanh);
      for(let u=0;u<16;u++)sum[u]+=h[u];
      scores.push(linear(object,h)[0]);
    }
    scores.push(...linear(out,linear(status,sum).map(Math.tanh)));
    const hi=Math.max(...scores),ex=scores.map(x=>Math.exp(x-hi)),s=ex.reduce((a,b)=>a+b);
    return ex.map(x=>x/s);
  }
  const valid=(v,n)=>Number.isInteger(v)&&v>=0&&v<n;
  function encode([a,p,r,v]){
    if(!valid(a,8)||!valid(p,16)||!valid(r,4)||!valid(v,21))throw Error('Check turn IDs');
    return {key:keys[p][r],g:gates[a],v};
  }
  function infer(turns,subject,relation,mode='normal'){
    if(!Array.isArray(turns)||!['normal','cut','erase'].includes(mode))throw Error('Check inputs');
    const inputs=turns.map(encode);
    inputs.push(encode([5,subject,relation,20]));
    let prev=board(),next=board();
    const frames=[];
    for(let tick=0;tick<inputs.length+6;tick++){
      if(tick===turns.length&&mode==='erase')prev=board();
      const fast=[],slow=[];
      for(let i=0;i<16;i++){
        const cell=next[i],old=prev[i],m=cell.m;
        const n=i>=4&&mode!=='cut'?prev[i-4]:null;
        const w=i%4&&mode!=='cut'?prev[i-1]:null;
        // On this single-source layout both upstream pulses are identical
        // because all paths to a cell have the same length.
        cell.pulse=i===0?(inputs[tick]||null):(n||w)?.pulse||null;
        if(n&&w&&n.pulse!==w.pulse)throw Error('Inconsistent hop timing');
        if(n&&w){
          for(let j=0;j<m.length;j++)m[j]=.8*old.m[j]+.1*(n.m[j]+w.m[j]);
        }else if(n||w){
          const other=(n||w).m;
          for(let j=0;j<m.length;j++)m[j]=.8*old.m[j]+.2*other[j];
        }else m.set(old.m);
        if(cell.pulse){
          const {key,g,v}=cell.pulse,delta=zeros(40);
          for(let d=0;d<64;d++)for(let h=0;h<40;h++)delta[h]+=m[40*d+h]*key[d];
          for(let h=0;h<40;h++){
            const channel=h<20?0:1;
            delta[h]=(v===h%20?g[channel]:0)-g[channel+2]*delta[h];
          }
          for(let d=0;d<64;d++)for(let h=0;h<40;h++)m[40*d+h]+=key[d]*delta[h];
        }
        let norm=0;
        for(let j=0;j<m.length;j++)norm+=m[j]*m[j];
        norm=Math.sqrt(norm);
        fast.push(cell.pulse?Math.hypot(...cell.pulse.key):0);
        slow.push(norm/(1+norm));
      }
      frames.push({fast,slow,prob:read(next[15])});
      [prev,next]=[next,prev];
    }
    return {frames};
  }
  window.Recall14=Object.freeze({names,relations,values,infer});
})();
