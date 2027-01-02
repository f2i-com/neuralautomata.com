'use strict';
// Instrumentation kept separate from reproducible predictions.
const os=require('node:os'),fs=require('node:fs'),{performance}=require('node:perf_hooks');
const {respond}=require('../chat/runtime.cjs');
const rows=require('./transfer.json');
const sessions=rows.map(({lessons,primary,probes})=>{
 const s={lessons:lessons.map((phrase,i)=>({id:'sample-'+i,phrase,primary})),history:[],memories:[],patterns:[],
          adaptive:Continual.empty(),profile:ChatProfiles.presets[0]};
 Continual.refresh(s,{social:[],language:[]});
 const messages=Object.values(probes);
 return {s,messages,raw:messages.map(m=>ChatLearning.learn(s.lessons,m,s.adaptive))};
});
function time(fn){
 const times=[];
 for(let i=0;i<1120;i++){
  const {s,messages,raw}=sessions[i%sessions.length],j=Math.floor(i/sessions.length)%messages.length;
  const m=messages[j],p=raw[j],t=performance.now();
  fn(s,m,p);
  if(i>=120)times.push(performance.now()-t);
 }
 times.sort((a,b)=>a-b);
 return {p50ms:+times[499].toFixed(4),p95ms:+times[949].toFixed(4)};
}
const results={device:os.cpus()[0].model,node:process.version,lessons:5,warm:120,measured:1000,
  readout:time((s,m)=>ChatLearning.learn(s.lessons,m,s.adaptive)),
  additionalCheck:time((s,m,p)=>ChatContrast.filter(s.lessons,m,p)),
  alternativeEncoder:time((s,m)=>ChatContrast.infer(s.lessons,m)),
  defaultReply:time((s,m)=>respond(s,{message:m}))};
console.log(results);
fs.writeFileSync(__dirname+'/latency.json',JSON.stringify(results,null,2)+'\n');
