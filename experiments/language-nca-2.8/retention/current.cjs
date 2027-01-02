'use strict';
// Evaluate the new route on the very same weights. The frozen store never sees these probes.
const fs=require('node:fs'),v8=require('node:v8'),assert=require('node:assert/strict');
const {sha,corpus}=require('./data.cjs');
const {respond}=require('../chat/runtime.cjs');
const [kind,seed]=process.argv.slice(2);
const {base,prefix,rows,digest}=corpus(kind,+seed);
const {labels,active,gated,samples,encode}=Continual;
assert.equal(typeof ChatContrast.filter,'function');
const {stages,digest:target}=JSON.parse(fs.readFileSync(base+'.trace.json'));
assert.equal(target,digest);
const code=s=>s==null?'-':labels.includes(s)?String(labels.indexOf(s)):'x';
const learn=ChatLearning.learn;
const checks=[],timing=[];
for(const {n,phase,target,methods} of stages){
 const memory=v8.deserialize(fs.readFileSync(base+'.'+n+'.'+phase+'.bin'));
 const d=[...memory.values()][0],examples=samples(active(d.lessons));
 const s={owner:d.owner,workspace:d.workspace,sessionId:d.sessionId,profile:d.profiles[0],history:[],patterns:[],memories:[],
          lessons:d.lessons,adaptive:d.adaptive,conditions:[],behavior:null,revision:d.generation};
 const r={n,phase};
 for(const field of ['phrase','alt','decoy']){
  let raw='',gatedLabels='',used='',final='',fallback='',method='',support=0;
  for(let i=0;i<n;i++){
   const message=rows[i][field],net=d.adaptive,t=performance.now();
   ChatLearning.learn=()=>({...gated(net.social,encode(message),message,examples),active:n,norm:net.stats.norm,updates:net.stats.updates});
   const a=respond(s,{message});
   ChatLearning.learn=learn;
   timing.push(performance.now()-t);
   if(!i||i===n-1){
    const b=respond(s,{message});
    assert.equal(a.primary,b.primary);assert.equal(a.text,b.text);
    assert.deepEqual(a.plan.adapter,b.plan.adapter);
   }
   const z=a.plan.adapter;
   if(z?.method) support++;
   raw+=code(z?.raw);
   gatedLabels+=code(z?.beforeWording);
   used+=code(z?.used?z.primary:null);
   final+=code(a.primary);
   fallback+=code(z?.recovered?z.primary:null);
   method+=z?.method==='wording'?'p':z?.method==='weights'?'w':'-';
  }
  assert.equal(support,n,'Expected contrast routing for all probes');
  assert.equal(raw,methods.frozen[field].raw);
  assert.equal(gatedLabels,methods.frozen[field].gated);
  const hits=str=>Array.from(str).reduce((s,c,i)=>s+ +(c===target[i]),0);
  const count=str=>str.replaceAll('-','').length;
  r[field]={used,final,fallback,method,metrics:{personalHits:field==='decoy'?null:hits(used),
   finalHits:field==='decoy'?null:hits(final),activations:count(used),recovered:count(fallback),wording:[...method].filter(m=>m==='p').length}};
 }
 checks.push(r);
 console.log(prefix,n,phase,'2.8 personal',r.phrase.metrics.personalHits,'alt',r.alt.metrics.personalHits);
}
timing.sort((a,b)=>a-b);
fs.writeFileSync(base+'.current.json',JSON.stringify(checks));
fs.writeFileSync(base+'.current.costs.json',JSON.stringify({n:timing.length,peak:process.resourceUsage().maxRSS*1024,
 p50:timing[Math.ceil(.5*timing.length)-1],p95:timing[Math.ceil(.95*timing.length)-1]}));
