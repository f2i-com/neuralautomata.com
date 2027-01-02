'use strict';
const fs=require('node:fs'),{execFileSync}=require('node:child_process'),assert=require('node:assert/strict');
process.chdir(__dirname);
const mode=process.argv[2];
if(!mode){
 const out={};
 for(const k of ['preview','mini','disabled','routed'])out[k]=JSON.parse(execFileSync(process.execPath,[__filename,k],{maxBuffer:5000000}));
 console.table(Object.entries(out).flatMap(([build,rows])=>rows.map(r=>({build,change:r.change,helpers:r.answers[0].values.join(','),source:r.answers[0].sentences.join(',')}))));
 const buf=require('node:zlib').gzipSync(JSON.stringify(out),{level:9});
 fs.writeFileSync('results/baseline.json.gz',buf);
}else(async()=>{
 const prev='../language-nca-2.2/',root=mode==='routed'?'../language-nca-2.3/routed/':mode==='mini'?prev+'viewer/':prev+'runs/preview/';
 if(mode==='preview'){
  const manifest=require(prev+'results/preview-build.json');
  for(const [p,h] of Object.entries(manifest.sources))assert.equal(require('node:crypto').createHash('sha256').update(fs.readFileSync(root+p)).digest('hex'),h);
 }
 const d=await require(root+'runtime.cjs').start({mini:true,noVerifier:mode==='disabled'});
 const rows=[];
 for(const change of ['helped','offered to help','managed to help','failed to help','promised to help','repeated','conditional']){
  const text=change==='repeated'?'Noor offered to help Vera. Later, Noor helped Vera.':change==='conditional'?'If Noor helped Vera, Otis would be happy.':'Orla trusts Vera. Vera lives in Sydney. Vera wants to visit Hobart. Noor '+change+' Vera. Otis helped Vera.';
  const {doc}=await d({type:'read',text}),answers=[];
  for(const question of ['Who helped Vera?','Who offered to help Vera?','Where does the person Orla trusts live?','Which city does that person want to visit?']){
   const {answer:a}=await d({type:'ask',question});
   answers.push({question,action:a.action,values:a.values,sentences:a.evidence.map(id=>doc.facts.find(f=>f.id===id).source.sentence),text:a.text});
  }
  rows.push({change,text,answers,facts:doc.facts,verification:doc.verification,proposals:doc.proposals,semantic:doc.semantic,rejected:doc.rejected});
 }
 process.stdout.write(JSON.stringify(rows));
})();
