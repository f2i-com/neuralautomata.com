'use strict';
// Real frozen app updates. Only synthetic records are saved. Scratch snapshots stay outside the release.
const fs=require('node:fs'),v8=require('node:v8'),assert=require('node:assert/strict'),path=require('node:path');
const {corpus,sha}=require('./data.cjs');
for(const [file,hash] of Object.entries(require('../frozen/hashes.json')))
 assert.equal(sha(fs.readFileSync(path.resolve(__dirname,'../frozen',file))),hash,file);
const {start}=require('../frozen/runtime.cjs');
const [kind,seed]=process.argv.slice(2);
const {base,prefix,ops,rows,source,digest}=corpus(kind,+seed);
const peak=()=>process.resourceUsage().maxRSS*1024;
async function capture(){
 const memory=new Map(),app=await start({memory}),targets=new Map(),original=new Map(),edits=new Map();
 const stats={teach:[],revise:[],undo:[]},immediate=[],phases=[];
 const current=()=>[...memory.values()][0];
 let step=0;
 for(const e of ops){
  const t=performance.now();
  if(e.op==='evaluate'){
   const data=current(),n=targets.size,items=Continual.active(data.lessons);
   assert.equal(n,e.at);assert.equal(items.length,n);
   for(const [id,action] of targets)assert.equal(items.find(r=>r.id===(edits.get(id)||original.get(id))).primary,action);
   const binary=v8.serialize(memory),stamp={at:n,phase:e.phase,step,bytes:binary.length,peak:peak()};
   fs.writeFileSync(base+'.'+n+'.'+e.phase+'.bin',binary);
   phases.push(stamp);console.log(prefix,JSON.stringify(stamp));
   continue;
  }
  try{
   if(e.op==='teach'){
    const p=await app.dispatch({type:'lesson',lesson:{phrase:e.phrase,primary:e.action}});
    original.set(e.id,p.lessons.at(-1).id);targets.set(e.id,e.action);
   }else if(e.op==='revise'){
    const p=await app.dispatch({type:'changeLesson',id:original.get(e.id),primary:e.action});
    edits.set(e.id,p.lessons.at(-1).id);targets.set(e.id,e.action);
   }else{
    await app.dispatch({type:'undo',id:edits.get(e.id)});
    edits.delete(e.id);
    const label=current().lessons.find(l=>l.id===original.get(e.id)).primary;
    targets.set(e.id,label);
   }
  }catch(err){console.error('Failure at',step,e.op,e.id,err);throw err}
  stats[e.op].push(performance.now()-t);step++;
  if(e.op==='teach'){
   const m=current().adaptive.social,x=Continual.encode(e.phrase);
   immediate.push(Continual.labels[Continual.rank(m,x).index]);
  }
 }
 app.close();
 fs.writeFileSync(base+'.capture.json',JSON.stringify({immediate,stats,phases,source,digest,peak:peak()}));
}
capture().catch(e=>{console.error(e);process.exitCode=1});
