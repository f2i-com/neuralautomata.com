'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {batch,key}=require('./review-key.json');
const names=['template','retrieval','learned','decoder'];
function score(data){
 assert.equal(data.batch,batch);
 assert.equal(data.ratings.length,key.length);
 let complete=0,ties=0,none=0;
 const totals=Object.fromEntries(names.map(n=>[n,{relevance:0,naturalness:0,compliant:0,preferred:0,solePreference:0}]));
 for(const [i,r] of data.ratings.entries()){
  const {writers}=key[i];
  assert.equal(r.marks.length,writers.length);
  if(!r.preference||!r.marks.every(m=>m.every(Boolean)))continue;
  const winner=writers.findIndex((x,j)=>r.preference==='Reply '+String.fromCharCode(65+j));
  if(winner===-1){
   assert(['Tie','None'].includes(r.preference));
   if(r.preference==='Tie')ties++;else none++;
  }
  complete++;
  for(const [j,[a,b,c]] of r.marks.entries()){
   assert(/^[1-5]$/.test(a)&&/^[1-5]$/.test(b)&&['Yes','No'].includes(c));
   for(const id of writers[j]){
    const item=totals[id];
    item.relevance+=Number(a);item.naturalness+=Number(b);item.compliant+=+(c==='Yes');
    item.preferred+=+(j===winner);item.solePreference+=+(j===winner&&writers[j].length===1);
   }
  }
 }
 for(const v of Object.values(totals)){
  for(const id of ['relevance','naturalness'])v[id]=complete?+(v[id]/complete).toFixed(3):null;
 }
 return {complete,unrated:key.length-complete,ties,none,totals};
}
if(process.argv[2]==='--self-test'){
 const data={batch,ratings:key.map(({writers})=>({marks:writers.map(()=>['','','']),preference:''}))};
 assert.equal(score(data).complete,0);
 data.ratings[0].preference='Tie';
 assert.equal(score(data).complete,0);
 data.ratings[0].marks.fill(['2','3','Yes']);
 const sample=score(data);
 assert.equal(sample.ties,1);
 assert.equal(sample.complete,1);
 assert.equal(sample.totals.decoder.relevance,2);
 assert.equal(sample.totals.template.naturalness,3);
 console.log('Review scorer passed synthetic checks. No human ratings recorded.');
}else{
 const filename=process.argv[2];
 assert(filename,'Pass a ratings JSON file downloaded from review.html.');
 console.log(JSON.stringify(score(JSON.parse(fs.readFileSync(filename,'utf8'))),null,2));
}
