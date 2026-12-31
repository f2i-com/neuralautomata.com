// Online readout over an immutable neural text encoder and a growing vocabulary.
// Only reviewed, name-free phrase patterns enter the small rehearsal set.
import {encode} from '../social/model.mjs';
import {fields} from '../story/board.mjs';
import {question} from '../prose/read.mjs';
import {plan} from '../chains/reason.mjs';

const lower=s=>s.normalize('NFC').replace(/[‘’]/g,"'").trim().toLowerCase().replace(/\s+/g,' ');
const words=s=>s.match(/[\p{L}\p{M}\d]+/gu)||[];
const filler=new Set('the a an what where do does did how who is which are in at on to about for me can could would tell you please any s has have their her his of name'.split(' '));
const approved=t=>typeof t==='string'&&t.length<=128&&t.includes('[name]')&&t.split('[name]').length===2&&
  /^[\p{L}\p{M}\d '\-,.?]+$/u.test(t.replace('[name]','person'))&&
  !/\b(?:not|never|no|or|and|maybe|if|former|used to|was|were|when|why|did|before)\b/.test(t);

function vector(text){
  const sparse=new Map(),tokens=words(text.replace('[name]','name'));
  const add=(k,x)=>sparse.set(k,(sparse.get(k)||0)+x);
  const content=tokens.filter(t=>!filler.has(t));
  if(!content.length)return null;
  for(const token of content){
    add('word:'+token,1.8);
    const pad='^'+token+'$';
    for(let i=0;i+2<pad.length;i++)add('gram:'+pad.slice(i,i+3),.31);
  }
  for(let i=1;i<tokens.length;i++)add('pair:'+tokens[i-1]+' '+tokens[i],.4);
  encode(tokens.join(' ')).forEach((x,i)=>add('neural:'+i,x*1.2));
  const scale=Math.sqrt([...sparse.values()].reduce((a,x)=>a+x*x,0));
  return [...sparse].map(([k,x])=>[k,x/scale]);
}
function logits(w,x){
  const out=fields.map(()=>0);
  for(const [key,a] of x){
    const row=w.get(key);
    if(row)for(let j=0;j<out.length;j++)out[j]+=a*row[j];
  }
  return out;
}
function fit(rows){
  const w=new Map();
  for(let pass=0;pass<12;pass++)for(const {x,relation} of rows){
    const z=logits(w,x);
    const probs=z.map(v=>Math.exp(v-Math.max(...z)));
    const sum=probs.reduce((a,b)=>a+b);
    for(const [key,a] of x){
      if(!w.has(key))w.set(key,fields.map(()=>0));
      const t=w.get(key);
      for(let j=0;j<t.length;j++)t[j]+=.82*a*((fields[j]===relation?1:0)-probs[j]/sum);
    }
  }
  return w;
}
function pattern(text,names){
  const raw=lower(text);
  const found=[];
  for(const name of new Set(names)){
    const key=lower(name);
    if(!key)continue;
    const i=raw.indexOf(key);
    if(i<0||/[\p{L}\d]/u.test(raw[i-1]||'')||/[\p{L}\d]/u.test(raw[i+key.length]||''))continue;
    found.push({subject:name,text:raw.slice(0,i)+'[name]'+raw.slice(i+key.length)});
  }
  return found.length===1?found[0]:null;
}

export function createLearner(){
  let examples=[],weights=new Map();
  function restore(rows){
    if(!Array.isArray(rows)||rows.length>20)throw Error('Up to 20 phrases can be learned.');
    const data=rows.map(({text,relation})=>{
      if(!approved(text)||!fields.includes(relation)||lower(text)!==text)throw Error('Use [name] once in a short positive question.');
      const trial=text.replace('[name]','Mira');
      if(question(trial)||plan(trial))throw Error('Recall already knows this question. Try different wording.');
      const x=vector(text);
      if(!x)throw Error('Include a distinctive word for the new meaning.');
      return {text,relation,x};
    });
    const next=fit(data);
    examples=data;weights=next;
  }
  function save(){return examples.map(({text,relation})=>({text,relation}))}
  function teach(input,relation){
    const text=lower(input),prior=save().filter(r=>r.text!==text);
    restore(prior.concat({text,relation}));
  }
  function infer(text,names){
    if(!examples.length||text.length>160||question(text)||plan(text))return null;
    const p=pattern(text,names);
    if(!p||!approved(p.text))return null;
    const x=vector(p.text);
    if(!x)return null;
    const scores=logits(weights,x);
    const idx=scores.indexOf(Math.max(...scores)),relation=fields[idx];
    const margin=scores[idx]-Math.max(...scores.filter((_,j)=>j!==idx));
    // Avoid extrapolation from the encoder alone. Require lexical support
    // and a close example for this class as well as a confident readout.
    const features=new Map(x);
    let support=0;
    for(const row of examples)if(row.relation===relation)
      support=Math.max(support,row.x.reduce((a,[k,v])=>a+(features.get(k)||0)*v,0));
    if(support<.64||margin<1.35)return null;
    return {subject:p.subject,relation,support,margin};
  }
  return {teach,save,restore,infer,parameters:()=>weights.size*fields.length};
}
