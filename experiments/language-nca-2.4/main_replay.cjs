/* Replay the final reader against the frozen inputs and measure the post-freeze fixes. */
'use strict';
const {start}=require('./runtime.cjs'),fs=require('node:fs'),assert=require('node:assert/strict'),z=require('node:zlib');
process.chdir(__dirname);
const same=(a,b)=>JSON.stringify([...new Set(a)].sort())===JSON.stringify([...new Set(b)].sort());
(async()=>{
 const d=await start();
 const results={},records=[];
 async function run(set,rows){
  const key=results[set]??={correct:0,n:0,answerable:0,falseAssertions:0,wrongAnswers:0,abstained:0};
  for(const x of rows){
   const {doc}=await d({type:'read',text:x.text});
   for(const t of x.turns){
    const {answer:a}=await d({type:'ask',question:t.question});
    const gold=t.gold||t;
    const ss=[...new Set(a.evidence.map(id=>doc.facts.find(f=>f.id===id).source.sentence))].sort((u,v)=>u-v);
    const content=a.action===gold.action&&same(a.values,gold.values),ok=content&&same(ss,gold.sentences);
    key.n++;key.correct+=+ok;key.answerable+=+(gold.action==='ANSWER');
    key.falseAssertions+=+(a.action==='ANSWER'&&gold.action==='UNKNOWN');
    key.wrongAnswers+=+(a.action==='ANSWER'&&!content);
    key.abstained+=+(a.action!=='ANSWER'&&gold.action==='ANSWER');
    records.push({set,id:x.id||x.group+'-'+x.variant,question:t.question,action:a.action,values:a.values,sentences:ss,correct:ok});
   }
  }
 }
 for(const name of ['panel','stress','reserve'])await run(name,require('./'+(name==='reserve'?'reserve':'independent')+'/'+name+'.json'));
 const temporal=require('./time/cases.cjs')();
 for(const row of temporal)await run(row.variant==='probe'?'timeProbes':'time',[row]);
 for(const family of require('./glossary/cases.json')){
  await d({type:'lesson',op:'reset',confirmed:true});
  const {proposal}=await d({type:'lesson',op:'preview',definition:family.definition});
  await d({type:'lesson',op:'confirm',lessonId:proposal.id,confirmed:true});
  await run('glossary',family.cases);
  await d({type:'lesson',op:'undo',confirmed:true});
 }
 const buffer=Buffer.from(records.map(r=>JSON.stringify(r)).join('\n')+'\n');
 console.table(results);
 if(process.argv.includes('--verify')){
  assert.deepEqual(require('./results/main.json'),results);
  assert.deepEqual(z.gunzipSync(fs.readFileSync('results/main.jsonl.gz')),buffer);
 }else{
  fs.writeFileSync('results/main.json',JSON.stringify(results,null,2)+'\n');
  fs.writeFileSync('results/main.jsonl.gz',z.gzipSync(buffer,{level:9}));
 }
})().catch(e=>{console.error(e);process.exitCode=1});
