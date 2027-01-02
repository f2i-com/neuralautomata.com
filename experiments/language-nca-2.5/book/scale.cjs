'use strict';
// Run with node book/scale.cjs after installing the two local kit fixtures.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {serialize}=require('node:v8');
const {execFileSync}=require('node:child_process');
const {performance}=require('node:perf_hooks');
const {start}=require('./runtime.cjs');

const configurations=[...[1000,10000,25000,50000,100000].flatMap(size=>['low','high'].map(density=>({size,density}))),
 {book:'alice'},{book:'austen'}];
function fixture({size,density,book}){
 if(book){
  const {text,probes}=require('../kit/books.cjs').fixture(book);
  return {text,probes:[probes[0],probes[4]]};
 }
 const first='Orla trusts Vera.',last='Vera lives in Perth.';
 const blocks=[];
 const name=i=>'N'+[0,1,2,3].map(n=>String.fromCharCode(97+Math.floor(i/26**n)%26)).join('');
 let distractors=0,count=0;
 for(let chapter=1;chapter<=10;chapter++){
  blocks.push('Chapter '+chapter);
  let remaining=size/10-2;
  if(chapter===1){blocks.push(first);remaining-=3}
  if(chapter===10)remaining-=4;
  while(remaining>=6){
   const i=count++,location=['meadow','river','bridge','harbour','garden'][i%5];
   if(density==='high'||i%20===0){
    const verb=['helped','trusts','assisted','follows','helps'][distractors++%5];
    blocks.push(name(2*i)+' '+verb+' '+name(2*i+1)+' beside the '+location+'.');
   }else blocks.push('Pale leaves drifted across the '+location+'.');
   remaining-=6;
  }
  if(remaining)blocks.push(['','Silence.','Rain fell.','The clouds gathered.','The sky grew dark.','The sun rose over water.'][remaining]);
  if(chapter===10)blocks.push(last);
 }
 const text=blocks.join('\n\n');
 assert.equal(text.split(/\s+/).length,size);
 const span=s=>[text.indexOf(s),text.indexOf(s)+s.length];
 const probes=[
  {question:'Who does Orla trust?',values:['Vera'],spans:[span(first)]},
  {question:'Where does the person Orla trusts live?',values:['Perth'],spans:[span(first),span(last)]}
 ];
 return {text,probes,distractors};
}
const round=x=>Math.round(x*1000)/1000;
function stats(values){
 const a=values.slice().sort((x,y)=>x-y),n=a.length;
 return {n,median:round((a[Math.floor((n-1)/2)]+a[Math.floor(n/2)])/2),p95:a[Math.ceil(.95*n)-1]};
}
const memory=()=>{const {rss,heapUsed,external}=process.memoryUsage();return {rss,heapUsed,external}};
async function sample(config){
 const {text,probes,distractors}=fixture(config);
 const session=await start();
 const request={type:'importBook',text,title:'Reading benchmark'};
 global.gc();
 const before=memory(),begin=performance.now();
 const m=await session.dispatch(request);
 const coldMs=round(performance.now()-begin),imported=memory();
 assert(m.complete&&!m.persistent);
 const asks=probes.map(p=>({type:'askBook',bookId:m.bookId,revision:m.revision,question:p.question,limit:m.committed,mode:'combined'}));
 const turns=[];
 for(let i=0;i<12;i++){
  const j=i%2,p=probes[j],t=performance.now();
  const a=await session.dispatch(asks[j]);
  const ms=round(performance.now()-t);
  const values=a.action==='ANSWER'&&JSON.stringify(a.values)===JSON.stringify(p.values);
  const spans=a.evidence.map(e=>[e.start,e.end]);
  const exact=values&&JSON.stringify(spans)===JSON.stringify(p.spans);
  turns.push({ms,values,exact});
 }
 const warm=memory(),peakRssBytes=process.resourceUsage().maxRSS*1024;
 const {index,paragraphs,text:original,...metadata}=await session.store.get(m.bookId,m.revision);
 assert.equal(original,text);
 const corpus={sha256:m.hash,whitespaceWords:text.split(/\s+/).length,indexedWords:m.words,
  utf8Bytes:Buffer.byteLength(text),chapters:m.committed,paragraphs:paragraphs.length,distractors,
  indexV8Bytes:serialize({index,metadata}).byteLength};
 session.store.close();
 return {corpus,coldMs,priming:turns.slice(0,2),turns:turns.slice(2),before,imported,warm,peakRssBytes};
}
function run(config,index){
 const samples=Array.from({length:3},()=>JSON.parse(execFileSync(process.execPath,
  ['--expose-gc',__filename,'--trial',String(index)],{encoding:'utf8'})));
 const corpus=samples[0].corpus;
 for(const s of samples){assert.deepEqual(s.corpus,corpus);delete s.corpus}
 const warm=samples.flatMap(s=>s.turns);
 const metric=xs=>({ms:stats(xs.map(x=>x.ms)),values:xs.filter(x=>x.values).length,exact:xs.filter(x=>x.exact).length});
 const result={...config,corpus,coldImportMs:stats(samples.map(s=>s.coldMs)),
  firstAsk:metric(samples.map(s=>s.priming[0])),warm:metric(warm),
  direct:metric(warm.filter((_,i)=>i%2===0)),twoHop:metric(warm.filter((_,i)=>i%2===1)),
  peakRssBytes:stats(samples.map(s=>s.peakRssBytes)),samples};
 console.log(config.book||config.size+' '+config.density,result.coldImportMs.median,result.warm.ms.median,
  result.warm.ms.p95,result.warm.exact+'/30',(result.peakRssBytes.median/1048576).toFixed(1)+' MiB');
 return result;
}
if(process.argv[2]==='--trial'){
 sample(configurations[Number(process.argv[3])]).then(r=>process.stdout.write(JSON.stringify(r))).catch(e=>{console.error(e);process.exitCode=1});
}else{
 const report={
  startedUtc:new Date().toISOString(),
  device:{platform:process.platform,release:os.release(),arch:process.arch,cpu:os.cpus()[0].model.trim(),
   logicalCpus:os.cpus().length,ramBytes:os.totalmem(),node:process.version,v8:process.versions.v8},
  method:{
   fixture:'Generated texts use ten chapters and exact whitespace word targets. One in twenty six-word filler paragraphs (low) or every such paragraph (high) contains a relation with distinct distractor names. Both novels use the verified local editions with the four kit markers inserted.',
   cold:'Three sequential fresh Node processes per configuration. performance.now times awaited importBook dispatch in milliseconds. Excludes source construction, process startup, module loading and session creation. One GC before the timer. In-memory store, no browser, disk persistence or worker messaging.',
   warm:'In each process ask one direct and one two-hop Orla question as priming, then alternate the same pair five times. Time entire combined askBook dispatch through the final chapter. First ask includes lazy preparation. No priming observations enter the 30 warm measurements.',
   scoring:'Values require ANSWER and the exact expected values. Exact also requires every expected UTF-16 citation span in order, with no extras. Repeated marker questions measure latency and retention, not independent novel comprehension.',
   distribution:'Median averages the two central values for even sample sizes. p95 uses nearest rank and is the maximum for three observations.',
   memory:'Bytes for process RSS, heap used and external memory sampled before import, after import and after the measured queries. Peak RSS is process.resourceUsage().maxRSS through the last query, converted from KiB. It includes the Node process and fixture preparation. Index size estimates the V8 serialization of committed chapter records and metadata excluding source text, query cache and model. No on-disk database size measured.'
  },
  results:configurations.map(run)
 };
 fs.writeFileSync(path.join(__dirname,'scale.json'),JSON.stringify(report,null,2)+'\n');
}
