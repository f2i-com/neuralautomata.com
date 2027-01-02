/* Read only the passage and question strings in isolated Node processes. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
process.chdir(__dirname);
function hash(p){return createHash('sha256').update(fs.readFileSync(p)).digest('hex')}
function read(p){return JSON.parse(fs.readFileSync(p,'utf8'))}
const frozen=read('results/freeze.json');
for(const [p,h] of Object.entries(frozen.sha256))assert.equal(hash(p),h,p);
const route=process.argv.includes('--routed');
const variants=route?['preview','current','routed','lexical']:['preview','current','rules','raw','seed2303','seed2305'];
async function replay(variant){
 const prev=variant==='preview';
 const runner=['routed','lexical'].includes(variant)?'./routed':prev?'../language-nca-2.2/runs/preview':'./viewer';
 if(prev){
  const build=read('../language-nca-2.2/results/preview-build.json');
  for(const [file,sha] of Object.entries(build.sources))if(!['net.js','logic.js','app.js'].includes(file))assert.equal(hash(path.join(runner,file)),sha,file);
 }
 const runtime=require(runner+'/runtime.cjs');
 const options={mini:true,rules:variant==='rules'||variant==='lexical',raw:variant==='raw'};
 if(variant.startsWith('seed')){
  require('./viewer/event-weights.js');
  require('./results/weights-'+variant.slice(4)+'.js'); options.weights=globalThis.EventWeights;
 }
 const d=await runtime.start(options);
 const docs=read(0),out=[];
 for(const {text,questions} of docs){
  const {doc}=await d({type:'read',text});
  const answers=[];
  for(const question of questions){
   const {answer:a}=await d({type:'ask',question,reader:'graph',mode:'conversation'});
   const ids=a.evidence.map(id=>doc.facts.find(f=>f.id===id).source.sentence);
   const sentences=[...new Set(ids)].sort((a,b)=>a-b);
   answers.push({action:a.action,values:a.values,sentences,text:a.text,reason:a.reason});
  }
  out.push({answers,timeline:variant==='current'?doc.timeline:undefined,sentences:variant==='current'?doc.sentences:undefined});
 }
 process.stdout.write(JSON.stringify(out));
}
function same(a,b){
 const norm=l=>JSON.stringify([...new Set(l.map(x=>String(x).normalize('NFC').toLowerCase()))].sort());
 return norm(a)===norm(b);
}
function score(a,g){
 const content=a.action===g.action&&same(a.values,g.values);
 const correct=content&&same(a.sentences,g.sentences);
 return {...a,content,correct};
}
function evaluate(){
 const includeReserve=route&&!process.argv.includes('--practice');
 if(includeReserve){
  for(const [p,h] of Object.entries(read('routed/results/freeze.json').sha256))assert.equal(hash(p),h,p);
 }
 const docs=(includeReserve?['panel','stress','reserve']:['panel','stress']).flatMap(set=>read(set==='reserve'?'reserve/reserve.json':'independent/'+set+'.json').map(d=>({...d,set})));
 const input=JSON.stringify(docs.map(d=>({text:d.text,questions:d.turns.map(t=>t.question)})));
 const rows=docs.map((d,i)=>d.turns.map(({question,category,...gold},j)=>({set:d.set,id:d.id,family:d.family,text:d.text,question,category,gold})));
 for(const variant of variants){
  const predictions=JSON.parse(execFileSync(process.execPath,[__filename,variant,...(route?['--routed']:[])],{input,maxBuffer:50e6}));
  assert.equal(predictions.length,rows.length);
  rows.forEach((turns,i)=>turns.forEach((r,j)=>{
   r[variant]=score(predictions[i].answers[j],r.gold);
   if(variant===(route?'routed':'current')){
    r.timeline=predictions[i].timeline;r.sentences=predictions[i].sentences;
   }
  }));
  console.log(variant, ...['panel','stress','reserve'].map(set=>rows.flat().filter(r=>r.set===set&&r[variant].correct).length));
 }
 const buffer=Buffer.from(rows.flat().map(r=>JSON.stringify(r)+'\n').join(''));
 if(process.argv.includes('--practice'))return;
 const output=(route?'routed/':'')+'results/comparison.jsonl.gz';
 if(process.argv.includes('--verify'))assert.deepEqual(buffer,zlib.gunzipSync(fs.readFileSync(output)));
 else fs.writeFileSync(output,zlib.gzipSync(buffer,{level:9}));
}
if(variants.includes(process.argv[2]))replay(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1});
else evaluate();
