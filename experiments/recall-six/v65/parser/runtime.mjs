// Compact two-stage token encoder. No source text or answers survive the call.
import exported from './reader.json' with {type:'json'};

const words=/[\p{L}\p{N}](?:[\p{L}\p{M}\p{N}]|['’‘-](?![sS](?![\p{L}\p{N}]))(?=[\p{L}\p{N}]))*|[?!.,:;]/gu;
const fold=s=>s.normalize('NFC').toLowerCase().replace(/[’‘]/g,"'");
const upper=s=>s!==s.toLowerCase()&&s===s.toUpperCase();
const index=a=>a.indexOf(Math.max(...a));

export function tokens(text,vocab=exported.vocab){
  return Array.from(text.matchAll(words),m=>{
    const raw=m[0],word=fold(raw),str=Array.from(word),chars=Array.from(raw);
    const suffix=(str.at(-1).codePointAt(0)+31*(str.at(-2)?.codePointAt(0)||0))%64;
    const shape=Number(upper(chars[0]))+2*Number(upper(raw))+4*Number(chars.length>=6);
    return {text:raw,start:m.index,end:m.index+raw.length,
      ids:[Object.hasOwn(vocab,word)?vocab[word]:1,suffix,shape]};
  });
}

function softmax(data){
  const top=Math.max(...data);
  const exps=data.map(v=>Math.exp(v-top));
  const sum=exps.reduce((a,b)=>a+b);
  return exps.map(v=>v/sum);
}
const copy=(text,start,end)=>({start,end,text:text.slice(start,end)});

export function loadParser(model){
  try{
    if(model.version!=='recall64-frame/1'||model.width!==32||model.maxTokens!==48||
      !(model.threshold>=0&&model.threshold<=1)||!model.vocab||!model.labels||!model.roles)throw Error('schema');
    const {vocab,roles,labels,weights,width}=model;
    const heads=['request','field','polarity','modality','correction','action'];
    const params={};
    function load(name,count){
      const a=weights[name];
      if(a?.length!==count||!a.every(Number.isFinite))throw Error(name);
      return params[name]=Float32Array.from(a);
    }
    const wordCount=Object.keys(vocab).length+2;
    if(Object.values(vocab).some(i=>!Number.isInteger(i)||i<2||i>=wordCount))throw Error('vocabulary');
    const wt=load('words.weight',wordCount*16),suffix=load('suffix.weight',64*5),shape=load('shape.weight',8*3);
    function linear(name,inputs,outputs){
      const w=load(name+'.weight',inputs*outputs),b=load(name+'.bias',outputs);
      return (x,at=0)=>{
        const out=new Array(outputs);
        for(let i=0;i<outputs;i++){
          let v=b[i];
          const off=i*inputs;
          for(let j=0;j<inputs;j++)v+=x[at+j]*w[off+j];
          out[i]=v;
        }
        return out;
      };
    }
    const layers=[linear('layers.0',72,width),linear('layers.1',width*3,width)];
    const tag=linear('tags',width,roles.length);
    const head=heads.map((k,i)=>linear('heads.'+i,width,labels[k].length));
    if(Object.values(params).reduce((n,v)=>n+v.length,0)!==model.parameters)throw Error('count');
    function infer(text,sourceTurn=0,base=0){
      const ts=tokens(text,vocab),length=ts.length;
      if(!length||length>model.maxTokens)return {sourceTurn,accepted:false,confidence:0,reason:length?'clause too long':'empty clause',spans:{}};
      let x=new Float32Array(24*(length+2));
      for(const [i,{ids:[w,s,c]}] of ts.entries()){
        const at=(i+1)*24;
        x.set(wt.subarray(w*16,w*16+16),at);
        x.set(suffix.subarray(s*5,s*5+5),at+16);
        x.set(shape.subarray(c*3,c*3+3),at+21);
      }
      for(const [i,layer] of layers.entries()){
        const next=new Float32Array(width*(length+2));
        for(let j=0;j<length;j++){
          const out=layer(x,j*(i===0?24:width));
          for(let k=0;k<width;k++)next[(j+1)*width+k]=Math.max(0,out[k]);
        }
        x=next;
      }
      const pooled=new Float32Array(width),tags=[];
      for(let j=0;j<length;j++){
        const at=(j+1)*width;
        tags.push(softmax(tag(x,at)));
        for(let k=0;k<width;k++)pooled[k]=Math.max(pooled[k],x[at+k]);
      }
      const scores=head.map(fn=>softmax(fn(pooled)));
      const conf=Math.min(...[...scores,...tags].map(a=>Math.max(...a)));
      const frame={sourceTurn,start:base,end:base+text.length,text,confidence:conf,
        accepted:conf>=model.threshold,reason:conf>=model.threshold?'':'below development threshold',spans:{},groups:{}};
      heads.forEach((k,i)=>frame[k]=labels[k][index(scores[i])]);
      frame.actionConfidence=Math.max(...scores.at(-1));
      frame.relations=frame.field==='none'?[]:[frame.field];
      const slots=tags.map(a=>roles[index(a)]);
      for(let i=0;i<length;i++){
        const role=slots[i],first=i;
        if(role==='outside')continue;
        while(slots[i+1]===role)i++;
        const span=copy(text,ts[first].start,ts[i].end);
        span.start+=base;span.end+=base;
        (frame.groups[role]??=[]).push(span);
        frame.spans[role]??=span;
      }
      frame.entityIds=(frame.groups.person||frame.groups.actor||[]).map(({text})=>
        /^(?:i|me|my)$/i.test(text)?'you':fold(text));
      return {frame,scores:[tags,...scores],tokens:ts};
    }
    return {available:true,infer,threshold:model.threshold,parameters:model.parameters};
  }catch(e){
    return {available:false,reason:'6.3 rule fallback · incompatible parser ('+e.message+')',infer(){return {accepted:false,reason:this.reason,spans:{}}}};
  }
}
const runtime=loadParser(exported);
export const parserStatus={available:runtime.available,reason:runtime.reason||'',parameters:runtime.parameters||0};
export function parse(text,sourceTurn=0){
  return Array.from(text.matchAll(/[^.!?;\n]+[.!?;]*/g),m=>{
    const value=m[0].trim();
    if(!value)return null;
    const r=runtime.infer(value,sourceTurn,m.index+m[0].indexOf(value));
    return r.frame||{...r,text:value,sourceTurn};
  }).filter(Boolean);
}
