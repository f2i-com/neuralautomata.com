// The locked scoring script drops the routed metadata in its child process.
// Attach the timeline on a second pass and verify identical predictions.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),z=require('node:zlib');
process.chdir(__dirname);
(async()=>{
 const rows=z.gunzipSync(fs.readFileSync('results/comparison.jsonl.gz')).toString().trim().split('\n').map(JSON.parse);
 const d=await require('./runtime.cjs').start();
 let previous='',doc;
 for(const r of rows){
  if(r.id!==previous){
   ({doc}=await d({type:'read',text:r.text}));
   previous=r.id;
  }
  const {answer:a}=await d({type:'ask',question:r.question,reader:'graph',mode:'conversation'});
  const s=[...new Set(a.evidence.map(id=>doc.facts.find(f=>f.id===id).source.sentence))].sort((a,b)=>a-b);
  for(const k of ['action','values','text','reason'])assert.deepEqual(a[k],r.routed[k]);
  assert.deepEqual(s,r.routed.sentences);
  r.sentences=doc.sentences;
  r.timeline=doc.timeline;
 }
 const buf=Buffer.from(rows.map(r=>JSON.stringify(r)+'\n').join(''));
 const output='results/annotated.jsonl.gz';
 if(process.argv.includes('--verify'))assert.deepEqual(buf,z.gunzipSync(fs.readFileSync(output)));
 else fs.writeFileSync(output,z.gzipSync(buf,{level:9}));
 console.log('Checked and annotated',rows.length,'turns.');
})().catch(e=>{console.error(e);process.exitCode=1});
