'use strict';
// Original exploratory queries. No quotations or book bodies are archived.
const fs=require('node:fs'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const paths={routed23:'../../language-nca-2.3/routed/runtime.cjs',main24:'../../language-nca-2.4/runtime.cjs',main25:'../runtime.cjs'};
process.chdir(__dirname);
async function run(arm){
 const d=await require(paths[arm]).start();
 const result=[];
 for(const book of ['alice','austen']){
  const {plain,natural}=require('./books.cjs').fixture(book);
  const {doc}=await d({type:'read',text:plain});
  const chars=[...plain];
  for(const question of natural){
   const {answer:a}=await d({type:'ask',question});
   const evidence=a.evidence.map(id=>doc.facts.find(f=>f.id===id).source.span.map(n=>chars.slice(0,n).join('').length));
   result.push({book,question,action:a.action,values:a.values,reason:a.reason,evidence});
  }
 }
 process.stdout.write(JSON.stringify(result));
}
if(paths[process.argv[2]])run(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1});
else{
 const verify=process.argv.includes('--verify'),out={};
 for(const [key,p] of Object.entries(paths)){
  if(!fs.existsSync(p)&&verify){out[key]=require('./natural.json')[key];continue}
  out[key]=JSON.parse(execFileSync(process.execPath,[__filename,key]));
  assert.equal(out[key].length,18);console.log(key,'positive answers',out[key].filter(r=>r.action==='ANSWER').length);
 }
 if(verify)assert.deepEqual(out,require('./natural.json'));
 else fs.writeFileSync('natural.json',JSON.stringify(out,null,2)+'\n');
}
