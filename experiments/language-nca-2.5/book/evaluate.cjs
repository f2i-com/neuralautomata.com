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
   const r={id,...turn};
   for(const mode of ['combined','graph','reset','search']){
    const a=await ask(d,m,turn.question,turn.limit,mode,text);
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
 save('holdout/results.json',{scores,rows});
}
async function novels(){
 const fixtures=require('../kit/books.cjs'),rubric=require('../kit/rubric.json');
 const {dispatch:d}=await start(),out={};
 for(const name of ['alice','austen']){
  const {plain,text,probes,natural}=fixtures.fixture(name);
  const marked=await d({type:'importBook',text,title:name+' markers'});
  const result=out[name]={hash:hash(plain),markers:[],natural:[],review:[]};
  for(const probe of probes){
   const a=await ask(d,marked,probe.question,marked.committed,'combined',text);
   const spans=a.evidence.map(p=>[p.start,p.end]);
   assert.deepEqual(spans,probe.spans);assert.equal(a.action,probe.action);assert.deepEqual(a.values,probe.values);
   const reset=await ask(d,marked,probe.question,marked.committed,'reset',text);
   result.markers.push({question:probe.question,values:a.values,spans,reset:reset.action,resetValues:reset.values});
  }
  const m=await d({type:'importBook',text:plain,title:name});
  assert.equal(m.committed,rubric.books[name].chapters);
  for(const question of natural){
   const {quotes,...r}=await ask(d,m,question,m.committed,'combined',plain);
   result.natural.push({question,...r});
  }
  for(const t of rubric.questions.filter(t=>t.book===name)){
   const {quotes,...r}=await ask(d,m,t.question,t.throughChapter,'combined',plain);
   const overlap=t.anchors.map(x=>r.evidence.some(e=>e.start===x.start&&e.end===x.end));
   result.review.push({id:t.id,limit:t.throughChapter,question:t.question,...r,expectedAction:t.action,overlap});
  }
  console.log(name,result.markers.length,'markers verified,',result.natural.length,'exploratory,',result.review.length,'review items');
  if(name==='austen'){
   const conversation=[];
   for(const [limit,question,expect] of [[34,'Who does Elizabeth Bennet marry?','UNKNOWN'],[61,'Who does Elizabeth Bennet marry?','Mr. Darcy'],[61,'Why did she refuse him the first time?','Wickham']]){
    const {quotes,...r}=await ask(d,m,question,limit,'combined',plain);
    if(expect==='UNKNOWN')assert.equal(r.action,expect);
    else assert(r.text.includes(expect));
    if(expect==='Wickham')assert(r.evidence.every(p=>p.chapter===34)&&r.claims.length===3);
    conversation.push({limit,question,...r});
   }
   result.conversation=conversation;
  }
 }
 save('novels.json',out);
}
(async()=>{
 for(const [p,h] of Object.entries(require('./freeze.json').sha256))assert.equal(hash(fs.readFileSync('../'+p)),h);
 await panel();
 if(process.argv.includes('--novels'))await novels();
})().catch(e=>{console.error(e);process.exitCode=1});
