// One fixed text network, local rule and reader. No history is searched for answers.
(()=>{
"use strict";
const {vocab,relations,values,acts,text:T,memory:M,gates}=__MODEL__;
const norm=w=>w.normalize("NFC").replace(/’/g,"'").toLowerCase();
const ids=new Map(vocab.map((v,i)=>[v,i]));
const idx=(names,v)=>names.findIndex(z=>norm(z)===norm(v));
const blank=()=>new Float64Array(224);
const best=x=>x.indexOf(Math.max(...x));
const namesOK=v=>!!v&&v.length<=32&&/^\p{L}+(?:[-'’]\p{L}+)*$/u.test(v)&&!ids.has(norm(v))&&!/^(unknown|conflict|he|she|we|you|they|it|someone|nobody|narrators|none)$/i.test(v);
function linear(net,key,x){
  const b=net[key+".bias"];
  return net[key+".weight"].map((row,i)=>{
    let z=b[i];
    for(let j=0;j<row.length;j++)z+=row[j]*x[j];
    return z;
  });
}
function parse(text,people=[]){
  const result={text,source:"",person:"",relation:"",value:"",act:"",error:""};
  const fail=error=>({...result,error});
  let t=text.trim().normalize("NFC").replace(/’/g,"'");
  if(!t||text.length>200||/[;.!?]\s*\S|[0-9]|[^\p{L}\s:,.!?'‐–—-]/u.test(t))return fail("Use a single sentence.");
  if(/\b(?:he|she|his|her|they|them|their|him)\b/i.test(t)){
    if(people.length!==1)return fail("Specify a name when the reference is ambiguous.");
    t=t.replace(/\b(?:he|she)'s\b/gi,()=>people[0]+' is')
       .replace(/\b(?:his|her|their)\b(?=\s+(?:favourite|favorite|job|occupation|home|location)\b)/gi,()=>people[0]+"'s")
       .replace(/\b(?:he|she|him|her|them)\b/gi,()=>people[0]);
  }
  if(/\bif\b/i.test(t)&&!/\b(?:wonder|what|not sure) if\b/i.test(t))return fail("Conditional claims are unsupported.");
  if(/\b(never|no|neither|nor|cannot|can't|isn't|don't|doesn't|won't|wasn't|and|or|but|unless|without)\b/i.test(t)||/\bnot\b(?!\s+sure if)/i.test(t))return fail("Negation and combined statements are unsupported.");
  const isQuestion=/^(what|who|whom|where|which|hey|please|remind|do you|can you)\b/i.test(t);
  if(!isQuestion&&!t.includes(":")&&!/^(according to |[\p{L}'-]+ (?:says|said|reports|told|thinks|withdraws|retracts)\b)/iu.test(t))t="Narrator: "+t;
  t=t.replace(/\bI'm\b/gi,'I am').replace(/\bwhat's\b/gi,'what is').replace(/\bwhere's\b/gi,'where is').replace(/'s\b/gi," 's");
  const w=t.match(/'[sS]\b|\p{L}+(?:[-']\p{L}+)*|:|[0-9]+/gu)||[];
  if(w.length>24||!w.length)return fail("Use up to 24 words.");
  const x=w.map(a=>ids.get(norm(a))??1);
  const pool=new Float64Array(64),fields=[[],[],[],[]];
  for(let j=0;j<x.length;j++){
    const e=[];
    for(let k=j-3;k<=j+3;k++)e.push(...T["emb.weight"][x[k]??0]);
    const h=linear(T,"hidden",e).map(a=>Math.max(0,a));
    for(let k=0;k<h.length;k++)pool[k]=Math.max(pool[k],h[k]);
    const tag=best(linear(T,"tag",h));
    if(idx(values.flat(),w[j])>=0&&tag!==3)return fail("Unbound value in this sentence.");
    if(x[j]===1&&!tag)return fail("Unrecognised wording.");
    if(tag)fields[tag].push(w[j]);
  }
  const logits=linear(T,"cls",pool);
  const a=best(logits.slice(0,4)),r=best(logits.slice(4));
  if(fields.some(f=>f.length>1))return fail("Use one name per role.");
  const source=fields[1][0]||"",person=fields[2][0]||((x.includes(ids.get("i"))||x.includes(ids.get("my")))&&source)||"";
  let value=fields[3][0]||"";
  if(!namesOK(person)||(source&&!namesOK(source))||(!source&&a<2))return fail("Missing or unsupported name.");
  if(a===0||a===2){
    if(r<3)value=values[r][idx(values[r],value)]||"";
    if(!value||(r>=3&&!namesOK(value)))return fail("Missing or unsupported value.");
  }else if(value)return fail("Ambiguous sentence.");
  if(a===0&&t.includes("?"))return fail("A question cannot record a claim.");
  return {...result,source,person,relation:relations[r],value,act:acts[a]};
}
function read(row,names){
  const mass=new Float64Array(28);
  for(let j=0;j<224;j++)mass[j%28]+=row[j];
  const z=Array.from(mass,v=>Math.min(1,Math.max(0,v)));
  const status=linear(M,'status.2',linear(M,'status.0',[z.reduce((s,v)=>s+v,0)]).map(Math.tanh));
  const scores=z.map(c=>M['candidate.weight'][0][0]*c+M['candidate.bias'][0]).concat(status);
  const hi=Math.max(...scores),probs=scores.map(v=>Math.exp(v-hi)),sum=probs.reduce((s,p)=>s+p,0);
  const labels=[...values.flat(),...Array.from({length:16},(_,i)=>names[i]||"Unused "+(i+1)),"Unknown","Conflict"];
  return {answer:labels[best(scores)],scores:probs.map((p,i)=>({value:labels[i],prob:p/sum})).sort((a,b)=>b.prob-a.prob)};
}
function run(text,question,opts={}){
  const people=[],sources=[],lines=[],rows=[],changes=[],evidence=[],fields=new Map(),clamp=new Set();
  let query=parse(question);
  const base={answer:"Unknown",before:"Unknown",immediate:"Unknown",ticks:0,error:"",scores:[],question:query,lines,rows,changes,evidence,people,sources,grid:Array(16).fill(0),donorGrid:Array(16).fill(0)};
  const bad=error=>({...base,error});
  const phase=Array(7).fill(null),dist=Array.from({length:16},(_,i)=>(i>>2)+i%4);
  const block=key=>{
    if(!fields.has(key))fields.set(key,Array.from({length:16},blank));
    return fields.get(key);
  };
  function tick(msg=null){
    base.ticks++;
    phase.pop();phase.unshift(msg);
    // Traversing from the reader to the source preserves old upstream states.
    // A pulse is identical at equal Manhattan distances on an intact grid.
    if(msg&&msg.key>=0&&msg.a===0)block(msg.key);
    for(const [key,b] of fields)for(let i=15;i>=0;i--){
      const x=b[i];
      if(clamp.has(i)){x.fill(0);continue;}
      if(i){
        const u=b[i>3?i-4:i-1],l=b[i%4?i-1:i-4];
        for(let j=0;j<224;j++)x[j]=.8*x[j]+.1*(u[j]+l[j]);
      }
      const pulse=phase[dist[i]];
      if(pulse&&pulse.key===key&&pulse.s>=0){
        const [w,e]=gates[pulse.a];
        for(let v=0;v<28;v++){
          const j=pulse.s*28+v;
          x[j]+=w*(v===pulse.v?1:0)-e*x[j];
        }
      }
    }
  }
  const quiet=n=>{for(let i=0;i<n;i++)tick();};
  function send(line){
    const a=acts.indexOf(line.act),r=relations.indexOf(line.relation);
    let s=idx(sources,line.source),p=idx(people,line.person);
    if(a===0){
      const add=[];
      for(const v of (r<3?[line.person]:[line.person,line.value]))if(idx(people,v)<0&&idx(add,v)<0)add.push(v);
      if(people.length+add.length>16){line.error="No free person slot.";return;}
      if(s<0&&sources.length===8){line.error="No free source slot.";return;}
      if(s<0)s=sources.push(line.source)-1;
      people.push(...add);p=idx(people,line.person);
    }
    const v=a%2?-1:r<3?4*r+idx(values[r],line.value):idx(people,line.value)<0?-1:12+idx(people,line.value);
    tick({key:p<0?-1:p*6+r,s:Math.max(0,s),a,v,...(a===1&&s<0?{s:-1}:{})});
  }
  for(const input of text.split(/\r?\n/).map(z=>z.trim()).filter(Boolean)){
    const line=parse(input,people);
    if(!line.error)send(line);
    lines.push(line);
  }
  quiet(6);
  base.question=query=parse(question,people);
  if(query.error||query.act!=="ask")return bad(query.error||"Please ask a question.");
  const r=relations.indexOf(query.relation),key=()=>idx(people,query.person)*6+r;
  const raw=k=>fields.get(k)?.[15]||blank();
  const snapshot=()=>people.map((name,i)=>({name,answers:relations.map((_,j)=>read(raw(6*i+j),people).answer)}));
  const before=snapshot();
  base.before=read(raw(key()),people).answer;
  if(opts.evict){
    const i=idx(people,opts.evict);
    if(i<0||!namesOK(opts.reuse||"")||idx(people,opts.reuse)>=0)return bad("Choose a current name and a new unused name.");
    for(let j=0;j<6;j++)fields.delete(i*6+j);
    for(const b of fields.values())for(const x of b)for(let s=0;s<8;s++)x[s*28+12+i]=0;
    people[i]=opts.reuse;
  }
  const cells=new Set(opts.cells||[]),mode=opts.mode||'none';
  const s=idx(sources,opts.source||""),v=r<3?idx(values[r],opts.value||""):idx(people,opts.value||"");
  const offset=s*28+(r<3?4*r:12)+v;
  if(mode==="edit"&&(s<0||v<0||key()<0))return bad("Select an allocated person, source and valid value.");
  for(const i of cells){
    if(!Number.isInteger(i)||i<0||i>=16)return bad("Invalid cell.");
    if(mode==="edit"){
      const x=block(key())[i],alpha=Math.max(0,Math.min(1,opts.strength??1));
      for(let j=s*28;j<(s+1)*28;j++)x[j]+=alpha*((j===offset?1:0)-x[j]);
    }else if(mode==="erase"||mode==="clamp"){
      for(const b of fields.values())b[i].fill(0);
      if(mode==="clamp")clamp.add(i);
    }
  }
  // A linear projection of silent mixing for the immediate, disposable probe.
  function probe(k){
    let bank=fields.get(k);
    if(!bank)return read(blank(),people).answer;
    for(let t=0;t<7;t++)bank=bank.map((row,i)=>{
      if(!i||clamp.has(i))return row;
      const a=bank[i>3?i-4:i-1],b=bank[i%4?i-1:i-4];
      return row.map((x,j)=>.8*x+.1*(a[j]+b[j]));
    });
    return read(bank[15],people).answer;
  }
  base.immediate=probe(key());
  quiet(Math.max(0,Math.min(512,Math.floor(opts.wait||0))));
  if(fields.has(key()))fields.get(key()).forEach((x,i)=>{
    base.grid[i]=Math.max(...x);
    base.donorGrid[i]=s>=0&&v>=0?x[offset]:0;
  });
  tick({key:key(),s:0,a:3,v:-1});quiet(6);
  const row=raw(phase[6].key);
  const final=read(row,people);
  sources.forEach((source,i)=>{
    const x=Array.from(row.slice(i*28,i*28+28)),k=best(x);
    if(x[k]>1e-7)evidence.push({source,value:[...values.flat(),...people][k],strength:x[k]});
  });
  rows.push(...snapshot());
  rows.forEach((item,i)=>item.answers.forEach((after,j)=>{
    const prior=before[i].answers[j];
    if(prior!==after)changes.push({name:item.name,relation:relations[j],before:prior,after});
  }));
  return {...base,...final};
}
window.Recall15=Object.freeze({relations,values,run,parse});
})();
