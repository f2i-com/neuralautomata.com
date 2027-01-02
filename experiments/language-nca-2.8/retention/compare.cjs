'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),v8=require('node:v8');
const {corpus}=require('./data.cjs');
require('../frozen/runtime.cjs');
const {names,runControls}=require('./strategies.cjs');
const {labels,encode,dot}=Continual;
const [kind,seed]=process.argv.slice(2);
const {base,prefix,rows,ops,source,digest}=corpus(kind,+seed);
const capture=JSON.parse(fs.readFileSync(base+'.capture.json'));
assert.equal(capture.source,source);assert.equal(capture.digest,digest);
for(const r of rows)r.x=encode(r.phrase);
const stages=[],clocks=[];
const bytes=z=>v8.serialize(z).length;
const code=s=>s==null?'-':labels.includes(s)?String(labels.indexOf(s)):'x';
const pack=a=>a.map(code).join('');
const ratio=(hits,n)=>({hits,n});
function counts(flags,pick=()=>true){
 const a=flags.filter((h,i)=>pick(i));
 return ratio(a.reduce((n,h)=>n+ +h,0),a.length);
}
function summarize(times){
 const ordered=times.slice().sort((a,b)=>a-b);
 return {n:times.length,total:times.reduce((s,t)=>s+t,0),p50:ordered[Math.ceil(.5*ordered.length)-1],p95:ordered[Math.ceil(.95*ordered.length)-1]};
}
const timings=ops=>Object.fromEntries(Object.entries(ops).map(([k,a])=>[k,summarize(a)]));
function load({at,phase}){
 const raw=fs.readFileSync(base+'.'+at+'.'+phase+'.bin');
 return [...v8.deserialize(raw).values()][0];
}
function check(e,methods,active,initial){
 const data=load(e),n=e.at,learned=Continual.active(data.lessons);
 const dictionary=new Map(learned.map(l=>[l.phrase,l]));
 const expected=active.map(r=>labels[r.y]),old=active.map(r=>labels[r.initial]);
 const state={profile:ChatProfiles.presets[0],history:[],patterns:[],memories:[],lessons:data.lessons,adaptive:data.adaptive};
 const samples=Continual.samples(learned);
 const orig=rows.slice(0,n);
 assert.equal(learned.length,n);
 for(let i=0;i<n;i++)assert.equal(dictionary.get(orig[i].phrase).primary,expected[i]);
 const models=[['history',null],['frozen',data.adaptive.social],...methods.map(([name,control])=>[name,control.model])];
 const costs={history:{bytes:bytes(learned.map(({phrase,primary})=>({phrase,primary}))),updates:data.adaptive.stats.updates},
  frozen:{bytes:bytes(data.adaptive),updates:data.adaptive.stats.updates}};
 for(const [name,control] of methods){
  const x=control.snapshot();
  costs[name]={updates:x.updates,replay:x.replay,buffer:x.buffer.length,bytes:bytes(x)};
 }
 const stage={n,phase:e.phase,target:pack(expected),known:pack(old),methods:{}};
 const get=(name)=>stage.methods[name];
 const originalLearn=ChatLearning.learn;
 const clocksHere={};
 for(const [name] of models)getInit(name);
 function getInit(name){stage.methods[name]={};clocksHere[name]=[]}
 // The public worker re-embeds all approved samples at every ask. For this fixed checkpoint
 // compute each once, then inject the same adapter output in the original reply path.
 for(const field of ['phrase','alt','decoy']){
  const pred={};
  for(const [name] of models)pred[name]={raw:[],gated:[],fallback:[],used:[],final:[]};
  for(let i=0;i<n;i++){
   const text=orig[i][field],x=field==='phrase'?orig[i].x:encode(text);
   let near=null,score=0;
   for(const l of samples){
    const c=dot(l.x,x);
    if(c>score){near=l;score=c}
   }
   const exact=dictionary.get(text);
   for(const [name,model] of models){
    const t=performance.now();
    const a=pred[name];
    const proposal=model?Continual.gated(model,x,text,near?[near]:[]):
      {raw:exact?.primary||null,primary:exact?.primary||null,sourceId:exact?.id||null};
    const z={...proposal,norm:data.adaptive.stats.norm,active:n,updates:data.adaptive.stats.updates};
    if(name==='frozen'&&(i===0||i===n-1)){
      assert.deepEqual(z,originalLearn(data.lessons,text,data.adaptive));
    }
    ChatLearning.learn=()=>z;
    const answer=ChatApp.respond(state,{message:text});
    ChatLearning.learn=originalLearn;
    if(name==='frozen'&&(i===0||i===n-1))assert.deepEqual(answer,ChatApp.respond(state,{message:text}));
    const used=answer.plan?.adapter;
    a.raw.push(z.raw);a.gated.push(z.primary);
    a.fallback.push(used?.recovered?used.primary:null);
    a.used.push(used?.used?used.primary:null);a.final.push(answer.primary);
    clocksHere[name].push(performance.now()-t);
   }
  }
  for(const [name] of models){
   const a=pred[name];
   const raw=a.raw.map((p,i)=>p===expected[i]);
   const hit=k=>counts(a[k].map((p,i)=>field==='decoy'?!!p:p===expected[i]));
   const metrics={raw:hit('raw'),gated:hit('gated'),recovered:a.fallback.filter(Boolean).length,
    used:hit('used'),personalActivations:a.used.filter(Boolean).length,final:field==='decoy'?null:hit('final')};
   const byAge=(h)=>({first:counts(h,i=>i<n/10),middle:counts(h,i=>i>=n/10&&i<9*n/10),last:counts(h,i=>i>=9*n/10),
       newestBatch:counts(h,i=>i>=(n===10?0:n/10))});
   if(field==='phrase'){
    const birth=name==='history'?old:name==='frozen'?capture.immediate.slice(0,n):initial[name];
    const best=birth.map((r,i)=>r===old[i]||stages.some(p=>p.target[i]===code(old[i])&&p.methods[name].phrase.raw[i]===code(old[i])));
    const unchanged=expected.map((target,i)=>target===old[i]);
    const losses=raw.map((ok,i)=>best[i]&&!ok);
    const earliest=i=>i<n/10;
    const subset=(a1,a2,f)=>counts(a1.map((p,i)=>p===a2[i]),f);
    const personal=a.used.map((p,i)=>p===expected[i]);
    metrics.ages=byAge(raw);metrics.finalAges=byAge(personal);
    metrics.forgetting=counts(losses,i=>unchanged[i]); // includes earlier insertion measurements of the newest batch
    metrics.previousCheckpointLoss=counts(losses,i=>unchanged[i]&&i<(n===10?0:n/10));
    const edited=Array.from(expected,(_,i)=>i<n/10&&e.phase!=='original');
    metrics.correctedOrUndone=subset(a.raw,expected,i=>edited[i]);
    metrics.personalCorrectedOrUndone=subset(a.used,expected,i=>edited[i]);
    if(e.phase==='revised'){
     metrics.resurfaced=subset(a.raw,old,earliest);
     metrics.personalResurfaced=subset(a.used,old,earliest);
    }
    if(e.phase==='restored'){
     const previous=stages.at(-2).methods[name].phrase.raw;
     metrics.restoredPreviouslyRight=counts(raw,i=>earliest(i)&&previous[i]===code(old[i]));
    }
    const b=best.map(v=>+v).join('');
    get(name).initial=pack(birth);get(name).best=b;
   }
   if(field==='decoy')metrics.raw=null;
   get(name)[field]={...Object.fromEntries(Object.entries(a).map(([k,v])=>[k,pack(v)])),metrics};
  }
 }
 stages.push(stage);
 const runtime=Object.fromEntries(Object.entries(clocksHere).map(([name,a])=>[name,summarize(a)]));
 clocks.push({n,phase:e.phase,costs,runtime});
 console.log(prefix,n,e.phase,'raw',stage.methods.frozen.phrase.metrics.raw.hits,'used',stage.methods.frozen.phrase.metrics.used.hits);
}
const t=performance.now();
const {duration}=runControls(ops,rows,+seed,check);
const trace={kind,seed:+seed,source,digest,labels,stages};
const costs={kind,seed:+seed,steps:capture.phases,clocks,methods:{frozen:timings(capture.stats)},
 scoringMs:performance.now()-t,scoringPeak:process.resourceUsage().maxRSS*1024,capturePeak:capture.peak};
for(const name of names)costs.methods[name]=timings(duration[name]);
fs.writeFileSync(base+'.trace.json',JSON.stringify(trace));
fs.writeFileSync(base+'.costs.json',JSON.stringify(costs));
