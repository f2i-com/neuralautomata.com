// Corrected contract: limit caps answer cardinality. The panel specifies the whole story.
/* Frozen book study. Only passage text and questions enter the dispatcher. */
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {start}=require('./runtime.cjs');
process.chdir(__dirname);
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const norm=l=>JSON.stringify([...new Set(l.map(x=>x.normalize('NFC').toLowerCase()))].sort());
const verify=process.argv.includes('--verify');
function save(file,result){
 const data=JSON.stringify(result,null,2)+'\n';
 if(verify)assert.equal(hash(fs.readFileSync(file)),hash(data),file);
 else fs.writeFileSync(file,data);
}
async function ask(d,m,question,limit,mode,text){
 const key={bookId:m.bookId,revision:m.revision,limit};
 const a=await d({...key,type:'askBook',session:'eval-'+mode,mode,question});
 if(a.action!=='ANSWER')assert(!a.values.length&&!a.evidence.length);
 const quotes=[];
 for(const e of a.evidence){
  const result=await d({...key,...e,type:'openEvidence'});
  assert.equal(result.quote,text.slice(e.start,e.end));assert(e.chapter<=limit);
  assert.equal(e.chapter,result.chapter);quotes.push(result.quote);
 }
 assert(a.top.every(p=>p.chapter<=limit));
 return {action:a.action,values:a.values,text:a.text,evidence:a.evidence,reason:a.reason,claims:a.claims,top:a.top,quotes};
}
async function panel(){
 const cases=require('./holdout/cases.json'),rows=[],scores={};
 const {dispatch:d}=await start();
 assert.equal(cases.length,10);
 for(const {id,text,turns} of cases){
  const m=await d({type:'importBook',text,title:id});assert(m.complete);
  for(const turn of turns){
   const r={id,...turn,throughChapter:m.committed};
   for(const mode of ['combined','graph','reset','search']){
    const a=await ask(d,m,turn.question,m.committed,mode,text);
    const content=turn.action===a.action&&norm(turn.values)===norm(a.values);
    a.exact=content&&norm(turn.quotes)===norm(a.quotes);
    a.content=content;
    a.recall=[1,3,5].map(k=>turn.quotes.length?turn.quotes.every(s=>a.top.slice(0,k).some(p=>text.slice(p.start,p.end).includes(s))):null);
    r[mode]=a;
   }
   rows.push(r);
  }
 }
 assert.equal(rows.length,60);
 for(const mode of ['combined','graph','reset','search']){
  const count=f=>rows.filter(r=>f(r[mode],r)).length;
  const categories=Object.fromEntries([...new Set(rows.map(r=>r.category))].map(c=>[c,[count((a,r)=>r.category===c&&a.exact),count((a,r)=>r.category===c)]]));
  scores[mode]={n:rows.length,exact:count(a=>a.exact),content:count(a=>a.content),answered:count(a=>a.action==='ANSWER'),
   unsupported:count((a,r)=>a.action==='ANSWER'&&r.action==='UNKNOWN'),missing:count((a,r)=>r.action==='UNKNOWN'),
   wrongAssertions:count(a=>a.action==='ANSWER'&&!a.content),fullyCorrect:cases.filter(d=>rows.filter(r=>r.id===d.id).every(r=>r[mode].exact)).length,
   recall:[0,1,2].map(i=>count(a=>a.recall[i]===true)),supported:count((a,r)=>r.action==='ANSWER'),categories,
   gained:count((a,r)=>r.combined.exact&&!a.exact),lost:count((a,r)=>!r.combined.exact&&a.exact)};
  console.log(mode,scores[mode].exact, 'of',rows.length);
 }
 save('holdout/full.json',{scores,rows});
}
(async()=>{
 for(const [p,h] of Object.entries(require('./freeze.json').sha256))assert.equal(hash(fs.readFileSync('../'+p)),h);
 await panel();

})().catch(e=>{console.error(e);process.exitCode=1});
