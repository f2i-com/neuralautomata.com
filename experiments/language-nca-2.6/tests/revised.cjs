// Exploratory replay of the shipped reader. The preregistered reader is in results/frozen.
'use strict';
const fs=require('node:fs'),z=require('node:zlib'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {start}=require('../book/runtime.cjs');
process.chdir(require('node:path').join(__dirname,'..'));
const canon=list=>JSON.stringify([...new Set(list.map(s=>String(s).normalize('NFC').toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim()))].sort());
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const first=process.argv.includes('--first');
if(first)require('../results/frozen/first-revision.js');
async function main(){
 const {dispatch:d}=await start();
 const rows=z.gunzipSync(fs.readFileSync('results/comparison.jsonl.gz')).toString().trim().split('\n').map(s=>JSON.parse(s));
 const path='tests/continuity.json';
 assert.equal(hash(path),'1b723d471a53ff14e1461ac4d0c107547b0b351d74325d1fafdb20d2f2496237');
 const result={sha256:hash(first?'results/frozen/first-revision.js':'book/identity.js'),sets:{},changed:[],continuity:[]};
 let last=null,b;
 for(const r of rows){
  if(last!==r.id){b=await d({type:'importBook',title:'Reading',text:r.text});last=r.id}
  const {bookId,revision}=b;
  const {action,values,evidence,text}=await d({type:'askBook',bookId,revision,limit:r.limit,question:r.question,session:'test'});
  const quotes=evidence.map(p=>{assert(p.chapter<=r.limit);return r.text.slice(p.start,p.end)});
  const content=r.gold.action===action&&canon(values)===canon(r.gold.values);
  const correct=content&&canon(quotes)===canon(r.gold.quotes);
  const data=result.sets[r.set]??={n:0,content:0,exact:0,gains:0,losses:0,wrongAnswers:0};
  data.n++;data.content+=+content;data.exact+=+correct;data.wrongAnswers+=+(!content&&action==='ANSWER');
  if(correct&&!r.current.correct)data.gains++;
  if(!correct&&r.current.correct)data.losses++;
  if(r.current.text!==text||canon(quotes)!==canon(r.current.quotes)||action!==r.current.action||canon(values)!==canon(r.current.values))
   result.changed.push({id:r.id,question:r.question,previous:r.current.correct,correct,content,action,values,text,quotes});
 }
 console.log(result.sets);
 for(const r of JSON.parse(fs.readFileSync(path))){
  const {bookId,revision,committed:limit}=await d({type:'importBook',title:'Reading',text:r.text});
  const {action,values,evidence,text}=await d({type:'askBook',bookId,revision,limit,question:r.question,session:'continuity'});
  const quotes=evidence.map(p=>{assert(p.chapter<=limit);return r.text.slice(p.start,p.end)});
  const content=r.action===action&&canon(values)===canon(r.values);
  result.continuity.push({question:r.question,action,values,quotes,text,content});
 }
 console.log('Short stories, action and values:',result.continuity.filter(x=>x.content).length,'of',result.continuity.length);
 const file=first?'results/first-revision.json':'results/revised.json';
 if(process.argv.includes('--verify'))assert.deepEqual(result,JSON.parse(fs.readFileSync(file)));
 else fs.writeFileSync(file,JSON.stringify(result,null,2)+'\n');
}
main().catch(e=>{console.error(e);process.exitCode=1});
