'use strict';
const fs=require('node:fs'),z=require('node:zlib'),path=require('node:path');
const R=require('./reader.js'),{compare,scoreFacts,summarize}=require('./audit.cjs');
require('./logic.js');
const [mode,split,folder]=process.argv.slice(2);
const data=fs.readFileSync('runs/data/'+split+'.jsonl','utf8').trim().split('\n').map(s=>JSON.parse(s));
const key=(...xs)=>JSON.stringify(xs);
if(mode==='inputs'){
 const keys=new Set();
 for(const w of data)for(const p of w.passages){
  const d=R.read(p.text);
  d.sentences.forEach((s,i)=>keys.add(key(1,s.text,d.sentences[i-1]?.text||'')));
  d.facts.forEach(f=>keys.add(key(3,d.sentences[f.source.sentence-1].text,f.relation)));
  p.turns.forEach((t,i)=>{keys.add(key(2,t.question,''));keys.add(key(2,t.question,p.turns[i-1]?.question||''))});
 }
 fs.writeFileSync('runs/'+split+'-inputs.json',JSON.stringify([...keys]));console.log(keys.size,'encoder inputs');
}else replay();

function replay(){
 const start=performance.now(),f=n=>path.join(folder,n);
 const {output,frames,rel,cells}=JSON.parse(fs.readFileSync(f('cache.json')));
 for(const k in cells)cells[k]=new Float32Array(cells[k]);
 const net={cfg:{rel},analyse:(s,p)=>({types:output[key(1,s,p)]}),proof:(s,r)=>output[key(3,s,r)],
 query(s,p){const [relation,score,action,reference]=output[key(2,s,p)];return {relation,score,action,reference}},
 caption:(a,r)=>frames[a+'|'+(rel.includes(r)?r:'')],
 cell(x,name,d=64){
  const y=new Float32Array(64),m=cells[name];
  for(let i=0;i<64;i++){
   let sum=0;
   for(let j=0;j<d;j++)sum+=m[i*d+j]*x[j];
   y[i]=sum;
  }
  return y;
 }};
 const out={split,readers:{},worlds:[],failures:[],firstErrors:{},confusion:{},fallback:{},planStats:{}};
 const traces=[],add=(obj,k,n=1)=>obj[k]=(obj[k]||0)+Number(n);
 const mean=a=>a.reduce((s,v)=>s+Number(v),0)/a.length;
 for(const w of data){
  const scores={id:w.id,panel:w.panel,family:w.family},docs=w.passages.map(p=>{
   const d=R.read(p.text),n=Logic20.encodeDoc(net,d);
   return {d,n,filtered:{...d,facts:d.facts.filter(f=>n.admitted.includes(f.id))}};
  });
  for(const reader of ['graph','plain','grid','hybrid','passage']){
   const a0=performance.now(),c=out.readers[reader]??={},context=[],pairs=[],right=[],raw=[],dialogue=[],ex=[],paired={};
   for(const [i,p] of w.passages.entries()){
    const {d,n,filtered}=docs[i],state={},saved=[],measure={};let ok=true;
    if(reader==='graph'){
     scoreFacts(c,p,filtered);scoreFacts(measure,p,filtered);ex.push(measure.exactFactsAndSpans);
    }
    for(const t of p.turns){
     const a=Logic20.decide(d,state,t.question,net,n,{reader});
     const v=compare(d,a,p,t),yes=summarize(c,d,a,p,t);
     if(!yes)ok=false;
     right.push(yes);
     if(t.context)context.push(v.action&&v.subject&&v.choices);
     if(i===0)paired[t.pair]={yes,t};
     else if(t.semantic){
      if(!(t.pair in paired))throw Error('missing pair');
      const prev=paired[t.pair],change=prev.t.action!==t.action||prev.t.value!==t.value;
      pairs.push(prev.yes&&yes);
      const group=change?'change':'stable';add(c,group);add(c,group+'Correct',prev.yes&&yes);
     }
     let stage='';
     if(reader==='graph'){
      raw.push(yes&&!a.fallback);
      add(c,'rawCorrect',yes&&!a.fallback);add(c,'fallbacks',!!a.fallback);
      add(c,'quoteAvailable',!!a.quote);add(c,'correctWithQuote',yes&&!!a.quote);
      add(c,'typedCorrect',a.neural.relation===(t.relation||''));
      add(c,'actionHeadCorrect',a.neural.action===t.action);
      add(c,'copiedNames',a.action==='ANSWER'&&a.raw.includes(a.subject)&&a.raw.includes(a.value));
      add(out.confusion,(t.relation||'-')+' / '+(a.neural.relation||'-'));
      if(a.fallback)add(out.fallback,a.fallback);
      if(!yes){
       stage=t.evidence.some(id=>!filtered.facts.some(r=>r.id===id))?'extraction':
         !v.subject||!v.choices?'reference':a.reason==='relation_disagreement'?'relation':'reasoning';
       if(out.failures.length<20)out.failures.push({id:t.id,passage:p.text,question:t.question,expected:t.text,actual:a.text,reason:stage+' · '+a.reason});
      }else if(a.fallback)stage='phrasing';
      add(out.firstErrors,stage||'passed');
     }
     const trace=[a.action,a.subject,a.relation,a.value,a.evidence,yes,a.reason];
     if(reader==='graph')trace.push(a.raw,a.validated,a.template,a.quote,a.fallback,a.neural.relation,a.neural.score,a.neural.action,a.neural.reference,stage,a.candidates);
     if(a.grid)trace.push(a.grid.graphCandidates||[],a.grid.selected,a.grid.scores.map(x=>+x.toFixed(4)));
     saved.push(trace);
    }
    dialogue.push(ok);add(c,'completeDialogue',ok);add(c,'dialogues');
    traces.push(JSON.stringify([w.id,i,reader,saved,reader==='graph'?n.admitted:[]]));
   }
   scores[reader]=mean(right);
   if(reader==='graph'){
    if(!pairs.length||!context.length)throw Error('undefined world score for '+w.id);
    Object.assign(scores,{extraction:mean(ex),context:mean(context),semantic:mean(pairs),
        reasoning:mean(right),response:mean(raw),dialogue:mean(dialogue)});
    scores.mean=mean([scores.extraction,scores.context,scores.semantic,scores.reasoning,scores.response]);
   }
   add(c,'milliseconds',performance.now()-a0);
  }
  out.worlds.push(scores);
 }
 const gz=z.gzipSync(traces.join('\n')+'\n',{level:3});
 fs.writeFileSync(f(split+'.jsonl.gz'),gz);
 out.seconds=(performance.now()-start)*.001;
 fs.writeFileSync(f(split+'.json'),JSON.stringify(out));
 console.log(folder.split(path.sep).slice(-2).join('/'),split,mean(out.worlds.map(x=>x.mean)),out.firstErrors,out.seconds.toFixed(1));
}
