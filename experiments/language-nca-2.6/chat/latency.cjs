// Host-specific timing only. Excludes page loading, DOM and IndexedDB.
'use strict';
const path=require('node:path'),fs=require('node:fs'),{respond}=require('./runtime.cjs');
const cases=require('./results/independent.json');
const report={node:process.version,processor:require('node:os').cpus()[0].model,
 scope:'Synchronous worker logic with template replies and empty personal memory. Two passes over 40 fresh turns. Five untimed warmup calls per condition. Process RSS is cumulative.'};
for(const policy of ['rules','last','context','grid','local']){
 const durations=[];
 for(let j=-5;j<cases.length*2;j++){
  const {message,history}=cases[(j+cases.length)%cases.length];
  const t=performance.now();
  respond({profile:ChatProfiles.presets[0],history,memories:[],lessons:[]},{message,policy});
  if(j>=0)durations.push(performance.now()-t);
 }
 durations.sort((a,b)=>a-b);
 const quant=p=>+durations[Math.ceil(p*durations.length)-1].toFixed(3);
 report[policy]={n:durations.length,p50_ms:quant(.5),p95_ms:quant(.95),process_peak_kib:process.resourceUsage().maxRSS};
}
console.log(report);
if(process.argv.includes('--record'))fs.writeFileSync(path.join(__dirname,'results/latency.json'),JSON.stringify(report,null,2)+'\n');
