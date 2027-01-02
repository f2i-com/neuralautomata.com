// Local BERT forward pass, row-wise quantisation, no downloads. Only the
// model parameters are shared. User text and encodings stay in the caller.
(function(root){
'use strict';
const width=384,heads=12,size=32,L=64;
const vocab=new Map(ContextWeights.vocab.map((s,i)=>[s,i]));
function bytes(s){
 if(Uint8Array.fromBase64)return Uint8Array.fromBase64(s);
 const t=atob(s),a=new Uint8Array(t.length);
 for(let i=0;i<t.length;i++)a[i]=t.charCodeAt(i);
 return a;
}
const floats=s=>new Float32Array(bytes(s).buffer);
const store=new Map();
function get(name){
 if(store.has(name))return store.get(name);
 const row=ContextWeights.layers[name];
 if(!row)throw Error('No matrix for '+name);
 let v;
 if(Array.isArray(row)){
  const m=new Int8Array(bytes(row[0]).buffer),s=floats(row[1]);
  if(name==='embeddings.word_embeddings.weight')v={m,s};
  else {
   v=new Float32Array(m.length);
   const d=m.length/s.length;
   for(let r=0;r<s.length;r++)for(let j=r*d;j<(r+1)*d;j++)v[j]=m[j]*s[r];
  }
 }else v=floats(row);
 store.set(name,v);return v;
}
function tokenize(text){
 const words=text.normalize('NFD').toLowerCase().replace(/\p{Mn}/gu,'').match(/[\p{L}\p{N}]+|[^\s\p{C}]/gu)||[];
 const ids=[101],spans=[];
 for(const w of words){
  let a=0,parts=[];
  while(a<w.length&&w.length<=100){
   let b=w.length;
   for(;a<b;b--){
    const id=vocab.get((a?'##':'')+w.slice(a,b));
    if(id!==undefined){parts.push(id);break}
   }
   if(b<=a)break;
   a=b;
  }
  if(a!==w.length)parts=[100];
  spans.push({w,start:ids.length,end:ids.length+parts.length});
  ids.push(...parts);
  if(ids.length>=L)return null;
 }
 ids.push(102);return {ids,spans};
}
function normalize(v){
 let n=0;for(const a of v)n+=a*a;
 n=1/(Math.sqrt(n)||1);for(let j=0;j<v.length;j++)v[j]*=n;
 return v;
}
function mean(x,start,end){
 const v=new Float32Array(width);
 for(let i=start*width;i<end*width;i+=width)for(let j=0;j<width;j++)v[j]+=x[i+j];
 return normalize(v);
}
function norm(x,p,residual){
 const w=get(p+'.weight'),b=get(p+'.bias');
 for(let i=0;i<x.length;i+=width){
  let m=0,s=0;
  for(let j=i;j<i+width;j++){if(residual)x[j]+=residual[j];m+=x[j]}
  m/=width;
  for(let j=i;j<i+width;j++)s+=(x[j]-m)**2;
  s=1/Math.sqrt(s/width+1e-12);
  for(let j=0;j<width;j++)x[i+j]=(x[i+j]-m)*s*w[j]+b[j];
 }
 return x;
}
function dense(x,key,n,gelu=false){
 const w=get(key+'.weight'),b=get(key+'.bias'),d=x.length/n,k=b.length;
 const out=new Float32Array(n*k);
 // Reuse each parameter row for four tokens.
 for(let j=0;j<k;j++){
  const off=j*d;
  let i=0;
  for(;i+3<n;i+=4){
   let a=b[j],f=a,g=a,h=a;
   for(let l=0,m=i*d;l<d;l++,m++){
    const y=w[off+l];
    a+=x[m]*y;f+=x[m+d]*y;g+=x[m+2*d]*y;h+=x[m+3*d]*y;
   }
   const o=i*k+j;out[o]=a;out[o+k]=f;out[o+2*k]=g;out[o+3*k]=h;
  }
  for(;i<n;i++){
   let a=b[j];
   for(let l=0,m=i*d;l<d;l++,m++)a+=x[m]*w[off+l];
   out[i*k+j]=a;
  }
 }
 if(gelu)for(let i=0;i<out.length;i++){
  const a=out[i];out[i]=a*.5*(1+Math.tanh(.7978845608*(a+.044715*a*a*a)));
 }
 return out;
}
function attention(x,p,n){
 const q=dense(x,p+'query',n),k=dense(x,p+'key',n),v=dense(x,p+'value',n);
 const y=new Float32Array(n*width),scores=new Float32Array(n);
 for(let h=0;h<heads;h++)for(let i=0;i<n;i++){
  const u=i*width+h*size;
  let peak=-Infinity;
  for(let j=0;j<n;j++){
   let f=0;const t=j*width+h*size;
   for(let r=0;r<size;r++)f+=q[u+r]*k[t+r];
   scores[j]=f/Math.sqrt(size);peak=Math.max(peak,scores[j]);
  }
  let z=0;for(let j=0;j<n;j++)z+=scores[j]=Math.exp(scores[j]-peak);
  for(let j=0;j<n;j++){
   const a=scores[j]/z,t=j*width+h*size;
   for(let r=0;r<size;r++)y[u+r]+=v[t+r]*a;
  }
 }
 return y;
}
function encode(text){
 const token=tokenize(text);
 if(!token||!token.spans.length)return null;
 const {ids,spans}=token,n=ids.length;
 let x=new Float32Array(n*width);
 const pos=get('embeddings.position_embeddings.weight'),type=get('embeddings.token_type_embeddings.weight'),{m,s}=get('embeddings.word_embeddings.weight');
 for(let i=0;i<n;i++){
  const id=ids[i],scale=s[id];
  for(let r=0;r<width;r++)x[i*width+r]=m[id*width+r]*scale+pos[i*width+r]+type[r];
 }
 norm(x,'embeddings.LayerNorm');
 for(let i=0;i<6;i++){
  const p='encoder.layer.'+i+'.';
  const a=attention(x,p+'attention.self.',n);
  x=norm(dense(a,p+'attention.output.dense',n),p+'attention.output.LayerNorm',x);
  x=norm(dense(dense(x,p+'intermediate.dense',n,true),p+'output.dense',n),p+'output.LayerNorm',x);
 }
 const words=spans.filter(t=>/[\p{L}\p{N}]/u.test(t.w)).map(t=>({text:t.w,v:mean(x,t.start,t.end)}));
 return {tokens:ids,vector:mean(x,0,n),words};
}
const dot=(a,b)=>{let s=0;for(let i=0;i<a.length;i++)s+=a[i]*b[i];return s};
root.ChatContext={encode,tokenize,dot};
})(globalThis);
