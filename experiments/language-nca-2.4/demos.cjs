'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
process.chdir(__dirname);
(async()=>{
 const d=await require('./viewer/runtime.cjs').start();
 async function run(label,text,questions,expected){
  const {doc}=await d({type:'read',text});const turns=[];
  for(const [i,question] of questions.entries()){
   const {answer:a}=await d({type:'ask',question});
   const sentences=[...new Set(a.evidence.map(id=>doc.facts.find(f=>f.id===id).source.sentence))].sort();
   const [values,sources]=expected[i];
   assert.deepEqual(a.values,values);assert.deepEqual(sentences,sources);
   assert.equal(a.action,values.length?'ANSWER':'UNKNOWN');
   turns.push({question,action:a.action,values:a.values,sentences,text:a.text});
  }
  return {label,text,turns};
 }
 const output=[];
 const q=['Who helped Vera?','Who offered to help Vera?','Where does the person Orla trusts live?','Which city does that person want to visit?'];
 const sample=w=>'Orla trusts Vera. Vera lives in Sydney. Vera wants to visit Hobart. Noor '+w+' to help Vera. Otis helped Vera.';
 const remaining=[[['Sydney'],[1,2]],[['Hobart'],[1,3]]];
 output.push({name:'Offer or success?',variants:[
  await run('Offered',sample('offered'),q,[[['Otis'],[5]],[['Noor'],[4]],...remaining]),
  await run('Managed',sample('managed'),q,[[['Noor','Otis'],[4,5]],[[],[]],...remaining])]});
 const cities=['Where did Vera live in 2019?','Where does Vera live now?'];
 output.push({name:'Reverse chronology',variants:[
  await run('Chronological','In 2018, Vera moved to Perth. In 2024, Vera moved to Sydney.',cities,[[['Perth'],[1]],[['Sydney'],[2]]]),
  await run('Flashback','In 2024, Vera moved to Sydney. In 2018, Vera moved to Perth.',cities,[[['Perth'],[2]],[['Sydney'],[1]]])]});
 const s='Iris daxed Ben. Ada offered to dax Ben. Leo lives in Rome.',requests=['Who helped Ben?','Where does Leo live?'];
 const none=[[[],[]],[['Rome'],[3]]],variants=[await run('Before',s,requests,none)];
 const p=await d({type:'lesson',op:'preview',definition:'A daxed B means A helped B.'});
 await d({type:'lesson',op:'confirm',lessonId:p.proposal.id,confirmed:true});
 variants.push(await run('Taught',s,requests,[[['Iris'],[1]],[['Rome'],[3]]]));
 await d({type:'lesson',op:'undo',confirmed:true});
 variants.push(await run('Undo',s,requests,none));
 output.push({name:'Session definition',variants});
 if(process.argv.includes('--verify'))assert.deepEqual(require('./results/demos.json'),output);
 else fs.writeFileSync('results/demos.json',JSON.stringify(output,null,2)+'\n');
 console.log('Passed',output.flatMap(x=>x.variants.flatMap(v=>v.turns)).length,'recorded example turns');
})().catch(e=>{console.error(e);process.exitCode=1});
