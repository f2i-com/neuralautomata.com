// Decoder-only Transformer. The only resources read here are vocabulary and
// weights. No intent recognition, phrase bank or response matching.
import {config,weights} from './weights.mjs';

const {dim:D,heads:HEADS,depth:LAYERS,ff:FF,context:LIMIT,response:CAP}=config;
const vocab=config.lex.split(' ');
const ids=new Map(vocab.map((s,i)=>[s,i]));
export const params=config.parameters;
const S=D/HEADS;
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function unpack([scale,data]){
  const out=new Float32Array(Math.floor(data.replace(/=+$/,'').length*6/8));
  let n=0,bits=0,i=0;
  for(const byte of data){
    if(byte==='=')break;
    n+=6;bits=(bits<<6)|alphabet.indexOf(byte);
    if(n>=8){n-=8;const x=bits>>n & 255;out[i++]=(x>127?x-256:x)*scale}
  }
  return out;
}
const w=Object.fromEntries(Object.entries(weights).map(([k,t])=>[k,unpack(t)]));
const table=w['token.weight'];
const blocks=Array.from({length:LAYERS},(_,i)=>{
  const key='blocks.'+i+'.';
  return {a:w[key+'a.scale'],b:w[key+'b.scale'],qkv:w[key+'qkv.weight'],
    mix:w[key+'mix.weight'],expand:w[key+'expand.weight'],reduce:w[key+'reduce.weight']};
});
const angles=Array.from({length:LIMIT},(_,i)=>Float64Array.from({length:S},(_,j)=>{
  const a=i*Math.pow(1000,-(j-j%2)/S);
  return j%2?Math.sin(a):Math.cos(a);
}));
export function tokenize(text){
  return typeof text==='string'?text.slice(-1024).normalize('NFKC').replace(/[‘’]/g,"'").toLowerCase()
    .match(/[a-z]+(?:'[a-z]+)*|[0-9]+|[.!?,:;-]|[👋😊😂😢]/gu)||[]:[];
}
export function promptFor(text,history=[]){
  const prefix=[];
  for(const row of (Array.isArray(history)?history:[]).slice(-4)){
    prefix.push('<u>',...tokenize(row?.user).slice(-28),'<a>',...tokenize(row?.reply).slice(0,CAP-1),'<end>');
  }
  prefix.push('<u>',...tokenize(text).slice(-28),'<a>');
  return prefix.slice(-(LIMIT-CAP)).map(t=>ids.has(t)?t:'<unk>');
}
function norm(x,scale,y){
  let sum=0;
  for(let d=0;d<D;d++)sum+=x[d]*x[d];
  const f=1/Math.sqrt(sum/D+1e-5);
  for(let i=0;i<D;i++)y[i]=x[i]*f*scale[i];
}
function multiply(x,mat,y){
  const width=x.length;
  for(let i=0,j=0;i<y.length;i++){
    let sum=0;
    for(let d=0;d<width;d+=4){
      sum+=mat[j]*x[d]+mat[j+1]*x[d+1]+mat[j+2]*x[d+2]+mat[j+3]*x[d+3];
      j+=4;
    }
    y[i]=sum;
  }
}
function runner(){
  const caches=blocks.map(()=>new Float64Array(LIMIT*D*2));
  const x=new Float64Array(D), y=new Float64Array(D), q=new Float64Array(D*3);
  const att=new Float64Array(D), scores=new Float64Array(LIMIT);
  const wide=new Float64Array(FF), logits=new Float64Array(vocab.length);
  let pos=0;
  function advance(token,read){
    x.set(table.subarray(token*D,token*D+D));
    const rot=angles[pos];
    for(let i=0;i<blocks.length;i++){
      const layer=blocks[i],cache=caches[i];
      norm(x,layer.a,y);
      multiply(y,layer.qkv,q);
      for(let j=0;j<2*D;j+=2){
        const a=q[j], b=q[j+1], c=rot[j%S],s=rot[j%S+1];
        q[j]=c*a-s*b;q[j+1]=s*a+c*b;
      }
      cache.set(q.subarray(D),pos*2*D);
      att.fill(0);
      for(let head=0;head<D;head+=S){
        let peak=-Infinity;
        for(let t=0;t<=pos;t++){
          let dot=0;
          for(let j=head,offset=t*2*D;j<head+S;j++)dot+=q[j]*cache[offset+j];
          scores[t]=dot/Math.sqrt(S);
          peak=Math.max(peak,scores[t]);
        }
        let total=0;
        for(let t=0;t<=pos;t++)total+=(scores[t]=Math.exp(scores[t]-peak));
        for(let t=0;t<=pos;t++){
          const v=scores[t]/total;
          for(let j=head,offset=t*2*D+D;j<head+S;j++)att[j]+=v*cache[offset+j];
        }
      }
      multiply(att,layer.mix,y);
      for(let j=0;j<D;j++)x[j]+=y[j];
      norm(x,layer.b,y);multiply(y,layer.expand,wide);
      for(let j=0;j<FF;j++)if(wide[j]<0)wide[j]=0;
      multiply(wide,layer.reduce,y);
      for(let j=0;j<D;j++)x[j]+=y[j];
    }
    pos++;
    if(read){
      norm(x,w['final.scale'],y);multiply(y,w['read.weight'],logits);
      return logits;
    }
  }
  return advance;
}
function draw(logits,u){
  const order=Array.from({length:logits.length},(_,i)=>i);
  order.sort((a,b)=>logits[b]-logits[a]);
  const top=logits[order[0]];
  let total=0;
  for(let i=0;i<logits.length;i++)total+=(logits[i]=Math.exp((logits[i]-top)/.88));
  let mass=0,count=0;
  while(mass<.92*total&&count<order.length)mass+=logits[order[count++]];
  let k=0,r=u*mass;
  while(k<count-1&&r>=logits[order[k]])r-=logits[order[k++]];
  const id=order[k];
  return [id,logits[id]/mass];
}
function display(tokens){
  const s=tokens.join(' ').replace(/ ([.!?,:;-])/g,'$1').replace(/\bi\b/g,'I');
  return s.replace(/(^|[.!?] )([a-z])/g,(_,space,w)=>space+w.toUpperCase());
}
export function say(text,history=[],seed=1){
  const prompt=promptFor(text,history);
  const advance=runner();
  let logits,random=(Math.imul(Number.isSafeInteger(seed)?seed:1,2654435761)>>>0)||1234;
  for(let i=0;i<prompt.length;i++)logits=advance(ids.get(prompt[i]),i+1===prompt.length);
  const tokens=[],scores=[];
  for(let step=0;step<CAP;step++){
    random^=random<<13;random^=random>>>17;random^=random<<5;
    const [id,p]=draw(logits,((random>>>0)+.5)/4294967296);
    const word=vocab[id];
    tokens.push(word);scores.push(p);
    if(word==='<end>'||tokens.length===CAP)break;
    logits=advance(id,true);
  }
  const ended=tokens.at(-1)==='<end>';
  return {text:display(ended?tokens.slice(0,-1):tokens),tokens,scores,prompt,ended,
    unknowns:prompt.filter(w=>w==='<unk>').length};
}
