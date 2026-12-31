// Symmetric neural field encoder. No relation IDs or app facts at inference.
import {tokens, surface, features} from './tokens.mjs';
import {config, vocabulary, embedding, projection} from './weights.mjs';

const D=config.dim;
const lookup=new Map(vocabulary.map((word,i)=>[word,i]));
const cut=.55, unfamiliarCut=.85, gap=.12;
const epsilon=1e-6;

function encode(words){
  const weights=new Map();
  let norm=0;
  for(const term of features(words)){
    const id=lookup.get(term);
    if(id===undefined)continue;
    weights.set(id,(weights.get(id)||0)+(term.includes('_')?.5:1));
  }
  const x=new Float32Array(D);
  for(const [id,w] of weights){
    norm+=w*w;
    for(let i=0;i<D;i++)x[i]+=embedding[1][id*D+i]*w;
  }
  if(!norm)return x;
  const k=embedding[0]/Math.sqrt(norm);
  for(let i=0;i<D;i++)x[i]=Math.tanh(k*x[i]);
  const z=new Float32Array(D);
  let total=0;
  for(let i=0;i<D;i++){
    let v=0;
    for(let j=0;j<D;j++)v+=projection[1][i*D+j]*x[j];
    z[i]=v*projection[0];
    total+=z[i]*z[i];
  }
  if(total>0){
    const inv=1/Math.sqrt(total);
    for(let i=0;i<D;i++)z[i]*=inv;
  }
  return z;
}

export function embed(text,question=false){
  return encode(tokens(text,question));
}
export function dot(a,b){
  let s=0;
  for(let i=0;i<D;i++)s+=a[i]*b[i];
  return s;
}

function phrase(s,isQuestion=false){
  const words=tokens(s,isQuestion);
  return {raw:surface(s), key:words.join(' '), words, vector:encode(words),
    unseen:words.some(w=>!lookup.has(w))};
}

function compare(q,c,cosine){
  if(!q.raw||!c.raw)return {tier:0,score:0};
  // Exact custom labels remain usable even when the model has never seen
  // their words. With a missing modifier, lexical overlap helps display
  // suggestions but cannot silently authorise a different field.
  if(q.raw===c.raw)return {tier:2,score:1};
  if(q.key&&q.key===c.key)return {tier:1,score:.99};
  const common=new Set(q.words.filter(w=>c.words.includes(w))).size;
  const lexical=common/Math.max(1,new Set([...q.words,...c.words]).size);
  if(q.unseen||c.unseen)return {tier:0,score:.45*lexical};
  const s=Number.isFinite(cosine)?Math.min(1,Math.max(0,cosine)):0;
  return {tier:0,score:.94*s};
}

// In the asynchronous graph runner, await dot products in input order and
// call finish just once. One label vector corresponds to each supplied label.
export function prepare(query,labels){
  const input=Array.from(labels);
  const q=phrase(query,true), candidates=input.map(x=>phrase(x));
  // If every adjacent word combination is unfamiliar, require stronger
  // evidence to avoid confusing one modifier with the whole field.
  const unfamiliar=q.words.length>1&&!q.words.some((word,i)=>
    i>0&&lookup.has(q.words[i-1]+'_'+word));
  const minimum=unfamiliar?unfamiliarCut:cut;
  function finish(scores){
    if(scores.length!==input.length)throw RangeError('One dot product per candidate is required.');
    const entries=candidates.map((c,i)=>({label:input[i],i,...compare(q,c,scores[i])}));
    entries.sort((a,b)=>b.score-a.score||a.i-b.i);
    const ranking=entries.map(({label,score})=>({label,score}));
    const [best,second]=entries;
    const match=best&&best.score>=minimum+epsilon&&(!second||best.tier>second.tier||
      best.score-second.score>=gap+epsilon)?best.label:null;
    return {ranking,match};
  }
  return {query:q.vector,labels:candidates.map(c=>c.vector),finish};
}

function run(query,labels,score){
  const p=prepare(query,labels);
  return p.finish(p.labels.map(x=>score(p.query,x)));
}
export function rank(query,labels,score=dot){return run(query,labels,score).ranking}
export function match(query,labels,score=dot){return run(query,labels,score).match}
