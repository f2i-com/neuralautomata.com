// Browser kernels for the three trained policies and the independent-cell control.
(function(root){
'use strict';
const {models,labels,intents,width}=ChatWeights;
const sigmoid=x=>1/(1+Math.exp(-x));
const zeros=n=>new Float32Array(n);
function encode(turn,i,seq){
 const v=zeros(width);
 for(const word of turn.text.toLowerCase().match(/[a-z0-9]+/g)||[]){
  let h=2166136261;
  for(const c of word)h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;
  v[h%(width-6)]=h>>>31?1:-1;
 }
 v.set([+(turn.role==='assistant'),+(i===0),+(i===seq.length-1),.5,.5,.5],width-6);
 return v;
}
function affine(x,w,b){
 const y=zeros(b.length);
 for(let i=0,j=0;i<b.length;i++){
  let r=b[i];
  for(let k=0;k<x.length;k++)r+=w[j++]*x[k];
  y[i]=r;
 }
 return y;
}
const layer=(m,name,x)=>affine(x,m[name+'.weight'],m[name+'.bias']);
function gru(m,seq){
 const h=zeros(34);
 for(const row of seq){
  const x=affine(row,m['r.weight_ih_l0'],m['r.bias_ih_l0']);
  const z=affine(h,m['r.weight_hh_l0'],m['r.bias_hh_l0']);
  for(let k=0;k<34;k++){
   const r=sigmoid(x[k]+z[k]),u=sigmoid(x[k+34]+z[k+34]);
   h[k]=h[k]*u+(1-u)*Math.tanh(x[k+68]+r*z[k+68]);
  }
 }
 return layer(m,'o',h);
}
function grid(m,seq,local){
 const loc=m.location.map(sigmoid),f=zeros(128);
 let h=Array.from({length:64},()=>zeros(32));
 for(const row of seq){
  const w=layer(m,'write',row).map(Math.tanh);
  for(let i=0;i<64;i++)for(let j=0;j<32;j++)h[i][j]+=loc[i]*w[j];
  for(let tick=0;tick<2;tick++){
   h=h.map((v,i)=>{
    const l=h[(i&56)|((i-1)&7)],r=h[(i&56)|((i+1)&7)],t=h[(i+56)%64],b=h[(i+8)%64];
    f.set(v);
    for(let j=0;j<32;j++){
     f[32+j]=local?v[j]:r[j]-l[j];
     f[64+j]=local?v[j]:b[j]-t[j];
     f[96+j]=local?v[j]:(l[j]+r[j]+b[j]+t[j])/4;
    }
    const y=layer(m,'cell.2',layer(m,'cell.0',f).map(Math.tanh));
    return v.map((a,k)=>a+.3*Math.tanh(y[k])*sigmoid(y[32+k]));
   });
  }
  for(const a of h)for(let j=0;j<32;j++)a[j]=Math.min(4,Math.max(-4,a[j]));
 }
 const att=softmax(h.map(v=>layer(m,'att',v)[0])),z=zeros(64);
 for(let i=0;i<64;i++)for(let j=0;j<32;j++){
  z[j]+=h[i][j]/64;z[j+32]+=h[i][j]*att[i];
 }
 return layer(m,'o',z);
}
function softmax(x){
 const top=Math.max(...x),a=Array.from(x,t=>Math.exp(t-top)),s=a.reduce((p,q)=>p+q);
 return a.map(v=>v/s);
}
function predict(kind,history,message){
 const model=models[kind];
 let seq=[...history.filter(t=>!t.imported&&!t.suppressed&&!t.forgotten&&!t.attachment),{role:'user',text:message}];
 if(seq.length>16)seq=[seq[0],...seq.slice(-15)];
 seq=seq.map(encode);
 if(kind==='last')seq=seq.slice(-1);
 if(kind==='context')while(seq.length<16)seq.unshift(zeros(width));
 const logits=Array.from(kind==='grid'||kind==='local'?grid(model,seq,kind==='local'):gru(model,seq));
 const p=softmax(logits.slice(0,labels.length)),q=softmax(logits.slice(labels.length,-2));
 return {primary:labels[p.indexOf(Math.max(...p))],score:Math.max(...p),intent:intents[q.indexOf(Math.max(...q))],
  question:logits.at(-1)>logits.at(-2),logits};
}
root.ChatPolicy={predict};
})(globalThis);
