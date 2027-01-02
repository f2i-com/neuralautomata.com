/* One model at a time. Row-scaled exports expand into a single WASM weight arena. */
(function(root){
'use strict';
const soft=a=>{const m=Math.max(...a),v=Array.from(a,x=>Math.exp(x-m)),s=v.reduce((a,b)=>a+b,0);return v.map(x=>x/s)};
const arg=a=>a.indexOf(Math.max(...a));
async function load(bytes,kernel){
 const {instance}=await WebAssembly.instantiate(kernel,{env:{expf:Math.exp}});
 const w=instance.exports;
 const size=new DataView(bytes).getUint32(0,true);
 const cfg=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,4,size)));
 if(cfg.format!=='reading-2.0')throw Error('Unexpected model format');
 let at=4+size,memory=w.memory,base=w.__heap_base.value,params={};
 const {d,f,rel,act,vocab}=cfg;
 const space=base+4*(cfg.tensors.reduce((sum,[k,sh])=>sum+sh.reduce((x,y)=>x*y,1),0)+512*(12*d+f+80)+16384);
 memory.grow(Math.ceil((space-memory.buffer.byteLength)/65536));
 const view=(a,n)=>new Float32Array(memory.buffer,a,n);
 for(const [name,sh,bits,n] of cfg.tensors){
  const count=sh.reduce((x,y)=>x*y,1);
  const dest=view(base,count);params[name]=base;
  if(bits===32)dest.set(new Float32Array(bytes,at,count));
  else{
   const [rows,cols]=sh,scales=new Float32Array(bytes,at,rows),q=new Int8Array(bytes,at+4*rows,n-4*rows);
   for(let i=0;i<rows;i++)for(let j=i*cols;j<(i+1)*cols;j++){
    const value=bits===8?q[j]:j%2?q[j>>1]>>4:(q[j>>1]<<28)>>28;
    dest[j]=scales[i]*value;
   }
  }
  at+=n;base+=4*count;
 }
 if(at!==bytes.byteLength)throw Error('Incomplete checkpoint');
 const reserve=n=>{let p=base;base+=4*n;return p};
 const alloc=()=>reserve(512*d);
 const mem=alloc(),tgt=alloc(),a=alloc(),b=alloc(),q=alloc(),k=alloc(),v=alloc(),o=alloc(),ff=reserve(512*f),z=reserve(16384);
 const pos=alloc();
 const pe=view(pos,512*d);
 for(let i=0;i<512;i++)for(let j=0;j<d;j+=2){
  const t=i*Math.exp(-Math.log(10000)*j/d);
  pe[i*d+j]=.25*Math.sin(t);pe[i*d+j+1]=.25*Math.cos(t);
 }
 const mat=(x,key,y,n,to=d,from=d)=>w.mat(x,params[key+'.weight'],y,n,from,to);
 const norm=(x,key,y,n)=>w.norm(x,params[key+'.weight'],y,n,d);
 function run(ids,decoder=false,m=0){
  const dest=decoder?tgt:mem,N=ids.length,t=view(dest,N*d);
  const emb=view(params['emb.weight'],8192*d);
  for(let i=0;i<N;i++)for(let j=0;j<d;j++)t[i*d+j]=emb[ids[i]*d+j]*Math.sqrt(d)+pe[i*d+j];
  for(let i=0;i<(decoder?2:4);i++){
   const layer=(decoder?'dec.':'enc.')+i+'.';
   for(let j=0;j<(decoder?2:1);j++){
    const key=layer+(j?'cross.':'att.'),len=j?m:N;
    norm(dest,layer+(j?'n2':'n1'),a,N);
    mat(a,key+'q',q,N);mat(j?mem:a,key+'k',k,len);mat(j?mem:a,key+'v',v,len);
    w.attend(q,k,v,o,N,len,d,decoder&&!j?1:0);
    mat(o,key+'out',b,N);w.add(dest,b,N*d);
   }
   norm(dest,layer+'n3',a,N);
   mat(a,layer+'up',ff,N,f);w.relu(ff,N*f);
   mat(ff,layer+'down',b,N,d,f);w.add(dest,b,N*d);
  }
  norm(dest,decoder?'dn':'en',dest,N);
 }
 const tokenizer=s=>s.toLowerCase().match(/[\p{L}\p{N}]+|[^\p{L}\p{N}\s_]/gu)||[];
 const encoder=new TextEncoder();
 const encode=ws=>ws.flatMap(s=>Object.hasOwn(vocab,s)?[vocab[s]]:Array.from(encoder.encode(s),b=>256+b));
 function predict(ids){
  run(ids);
  mat(mem,'head',z,1,44);
  const h=view(z,44).slice(),r=soft(h.slice(0,16)),ac=soft(h.slice(16,20)),ref=soft(h.slice(20,26));
  mat(mem,'span',z,ids.length,4);
  const tags=view(z,ids.length*4);
  return {relation:rel[arg(r)],score:Math.max(...r),action:act[arg(ac)],reference:cfg.refs[arg(ref)],support:soft(h.slice(26,28))[1],
   types:Array.from(h.slice(28),x=>1/(1+Math.exp(-x))),tags:ids.map((_,i)=>arg(tags.slice(i*4,i*4+4)))};
 }
 function caption(action,relation){
  run([5,16+act.indexOf(action),32+Math.max(0,rel.indexOf(relation))]);
  const ids=[6];
  for(let j=0;j<2;j++){
   run(ids,true,3);
   mat(tgt+j*d*4,'emb',z,1,8192);
   ids.push(arg(view(z,8192)));
  }
  return {action:act[ids[1]-64]||'',relation:rel[ids[2]-80]??null,ids:ids.slice(1)};
 }
 function query(text,last=''){
  return predict([2,...encode(tokenizer(text)),7,...encode(tokenizer(last)).slice(0,24)].slice(0,512));
 }
 function analyse(text,previous=''){
  const local=tokenizer(text),phr=[];
  for(const length of [4,3,2])for(let j=0;j<=local.length-length;j++){
   const s=local.slice(j,j+length).join(' ');
   if(Object.hasOwn(vocab,s))phr.push(vocab[s]);
  }
  const ids=[1,...encode(local)];
  ids.push(...phr.slice(0,Math.max(0,Math.min(6,40-ids.length))));
  if(previous)ids.push(...[7,...encode(tokenizer(previous)).slice(-12)].slice(0,Math.max(0,40-ids.length)));
  let record;
  for(let i=0;i<ids.length;i+=448){
   const x=predict(ids.slice(i,i+512));
   if(!record)record=x;else record.types=x.types.map((p,j)=>Math.max(p,record.types[j]));
   if(i+512>=ids.length)break;
  }
  return record;
 }
 function proof(sentence,r){return predict([3,32+Math.max(0,rel.indexOf(r)),...encode(tokenizer(sentence))].slice(0,512)).support}
 function cell(x,key,width=64){
  view(a,width).set(x);mat(a,'cells.'+key,b,1,64,width);
  return view(b,64).slice();
 }
 return {cfg,predict,caption,query,analyse,proof,cell,bytes:memory.buffer.byteLength};
}
root.ReadingNet={load};
})(globalThis);
