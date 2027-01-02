// Development replay only. The conversation overlay was written after inspection.
'use strict';
const fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict');
process.chdir(__dirname);
const canonical=a=>JSON.stringify([...new Set(a.map(x=>String(x).normalize('NFC').toLowerCase()))].sort());
async function main(){
 const d=await require('../runtime.cjs').start(),summary={},traces=[];
 for(const set of ['panel','stress','reserve']){
  const rows=zlib.gunzipSync(fs.readFileSync('../paths/'+set+'.jsonl.gz')).toString().trim().split('\n').map(JSON.parse);
  let doc,id;
  const scores=summary[set]={n:rows.length,paths:0,main:0,gained:0,lost:0,unsupported:0,byCategory:{}};
  for(const r of rows){
   if(id!==r.id){
    id=r.id;
    ({doc}=await d({type:'read',text:r.text}));
    assert(doc.entities.every(e=>e.name?.trim()));
    const ids=new Set(doc.reviewable);
    assert(!doc.facts.some(f=>f.method==='discourse'&&ids.has(f.id)));
   }
   const {answer:a}=await d({type:'ask',question:r.question});
   const sentences=[...new Set(a.evidence.map(id=>doc.facts.find(f=>f.id===id).source.sentence))].sort((a,b)=>a-b);
   const correct=a.action===r.gold.action&&canonical(a.values)===canonical(r.gold.values)&&canonical(sentences)===canonical(r.gold.sentences);
   const count=scores.byCategory[r.category]??={n:0,main:0,paths:0};
   count.n++;count.main+=Number(correct);count.paths+=Number(r.current.correct);
   scores.main+=Number(correct);scores.paths+=Number(r.current.correct);
   scores.unsupported+=Number(a.action==='ANSWER'&&r.gold.action==='UNKNOWN');
   scores.gained+=Number(correct&&!r.current.correct);scores.lost+=Number(!correct&&r.current.correct);
   traces.push({set,id,question:r.question,action:a.action,values:a.values,sentences,correct});
  }
  console.log(set,scores.paths,'to',scores.main,'of',scores.n,'gains',scores.gained,'losses',scores.lost);
 }
 const data=JSON.stringify({exposed:true,summary,traces},null,2)+'\n';
 if(process.argv.includes('--verify'))assert.equal(data,fs.readFileSync('study.json','utf8'));
 else fs.writeFileSync('study.json',data);
}
main().catch(e=>{console.error(e);process.exitCode=1});
