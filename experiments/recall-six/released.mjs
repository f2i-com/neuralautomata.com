// The frozen byte-level BPE has no normalization or leading-space insertion.
// Encode control strings as ordinary user text. Only the conversation layer can add roles.
import spec from '../recall-chat/tokenizer.json' with {type:'json'};
const bytes = [], reverse = new Map();
let extra=256;
for(let i=0;i<256;i++){
  const c=String.fromCharCode(i>=33&&i<=126||i>=161&&i<=172||i>=174?i:extra++);
  bytes.push(c);
  reverse.set(c,i);
}
const {vocab,merges}=spec.model;
const rank=new Map(merges.map(([a,b],i)=>[a+' '+b,i]));
const data=[];
for(const [word,id] of Object.entries(vocab))data[id]=id<5?[]:Array.from(word,c=>reverse.get(c));
const encoder=new TextEncoder();
export function encode(text){
  const ids=[];
  const chunks=text.match(/'s|'t|'re|'ve|'m|'ll|'d| ?\p{L}+| ?\p{N}+| ?[^\s\p{L}\p{N}]+|\s+(?!\S)|\s+/gu)||[];
  for(const chunk of chunks){
    const parts=Array.from(encoder.encode(chunk),b=>bytes[b]);
    while(parts.length>1){
      let lowest=Infinity,index=-1;
      for(let i=0;i<parts.length-1;i++){
        const r=rank.get(parts[i]+' '+parts[i+1]);
        if(r<lowest){lowest=r;index=i}
      }
      if(index<0)break;
      parts.splice(index,2,parts[index]+parts[index+1]);
    }
    for(const part of parts)ids.push(vocab[part]);
  }
  return ids;
}
export function prompt(question,history){
  const q=[1,...encode(question),2];
  if(q.length>160)throw Error('Please shorten your message. It takes over 160 tokens.');
  const all=history.flatMap(([u,a])=>[1,...encode(u),2,...encode(a),3]).concat(q);
  return {tokens:all.slice(-160),omitted:Math.max(0,all.length-160)};
}
function choose(logits,random){
  const ids=Array.from(logits.keys()).filter(i=>i===3||i>=5);
  ids.sort((a,b)=>logits[b]-logits[a]);
  if(!random)return ids[0];
  const weights=ids.map(i=>Math.exp((logits[i]-logits[ids[0]])/.88));
  const limit=.92*weights.reduce((a,b)=>a+b,0);
  let end=0,total=0;
  while(total<limit)total+=weights[end++];
  let dart=random()*total;
  for(let j=0;j<end;j++)if((dart-=weights[j])<=0)return ids[j];
  return ids[end-1];
}
export async function answer(model,{question,history,seed}){
  const {tokens,omitted}=prompt(question,history);
  let rng=Math.imul(seed,2654435761)>>>0||1234;
  function draw(){
    rng^=rng<<13;rng^=rng>>>17;rng^=rng<<5;
    return ((rng>>>0)+.5)/4294967296;
  }
  await model.reset();
  const out=[];
  let pos=0,next,done=false;
  return async ()=>{
    if(done)throw Error('Reply finished');
    // Return to the app regularly, even while reading long histories.
    for(let n=0;n<6&&!done;n++){
      const id=pos<tokens.length?tokens[pos]:next;
      const logits=await model.step(id,pos,pos>=tokens.length-1,!seed);
      pos++;
      if(pos<tokens.length)continue;
      next=typeof logits==='number'?logits:choose(logits,seed?draw:null);
      if(next===3){done=true;break}
      out.push(next);
      if(out.length>=96)done=true;
    }
    const text=new TextDecoder().decode(new Uint8Array(out.flatMap(id=>data[id])),{stream:!done});
    return {text,done,read:Math.min(pos,tokens.length),input:tokens.length,omitted,count:out.length,tokens:out.concat(next===3?[3]:[])};
  };
}
