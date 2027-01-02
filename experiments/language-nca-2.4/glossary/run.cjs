'use strict';
// Only text, question strings, and explicit definition operations reach the worker.
const fs=require('node:fs'),assert=require('node:assert/strict'),z=require('node:zlib'),crypto=require('node:crypto');
const {start}=require('../viewer/runtime.cjs');
process.chdir(__dirname);
const families=require('./cases.json');
const verify=process.argv.includes('--verify');
const json=x=>JSON.stringify(x,null,2)+'\n';
const sha=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const sources=['generate.cjs','cases.json','run.cjs',...fs.readdirSync('../viewer').filter(n=>n==='runtime.cjs'||(n.endsWith('.js')&&n!=='app.js')).sort().map(n=>'../viewer/'+n)];
const lock=Object.fromEntries(sources.map(p=>[p,sha(p)]));
if(process.argv.includes('--lock')){fs.writeFileSync('freeze.json',json(lock),{flag:'wx'});process.exit(0)}
assert.deepEqual(require('./freeze.json'),lock);
const query=(d,question)=>d({type:'ask',question,mode:'conversation',reader:'graph'});
const lesson=(d,op,args={})=>d({type:'lesson',op,...args});
const eq=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
const sorted=xs=>[...new Set(xs)].sort();
const literal=(f,text)=>text.replace(f.teaching,f.equivalent);
async function denied(fn){try{await fn();return false}catch(_){return true}}
async function runCase(d,text,questions){
 await d({type:'clear'});
 const {doc}=await d({type:'read',text});
 const predictions=[];
 for(const question of questions){
  const {answer:a}=await query(d,question);
  const sentences=sorted(a.evidence.map(id=>doc.facts.find(x=>x.id===id).source.sentence));
  predictions.push({action:a.action,values:sorted(a.values),sentences,lessonIds:a.lessonIds||[],text:a.text});
 }
 return {predictions,doc};
}
function score(p,t){
 const content=p.action===t.action&&eq(p.values,t.values);
 return {...p,content,exact:content&&eq(p.sentences,t.sentences)};
}
async function group(f){
 const no=await start(),exact=await start(),typed=await start();
 const audit={family:f.id,unapprovedWrites:0,lessonFacts:0,rejectedLessonWrites:0,staleRejections:0};
 const all=[];
 // Positive canary for the literal comparator and for teaching. The transfer set excludes these names.
 const witness=f.inverse?'Who helped Tara?':'Who helped Leon?';
 const expected=f.inverse?'Leon':'Tara';
 const control=await runCase(exact,literal(f,f.teaching),[witness]);
 audit.literalCanary=eq(control.predictions[0].values,[expected]);
 const untrusted=await runCase(typed,'“'+f.definition+'” '+f.teaching,[witness,'I decided against approving it.','I have decided against approving it.','I approve it.']);
 audit.inertText=untrusted.predictions[0].action==='UNKNOWN'&&!(await lesson(typed,'list')).lessons.length;
 const p=await lesson(typed,'preview',{definition:f.definition});
 audit.previewInert=!p.lessons.length&&!p.proposal.confirmed;
 audit.noImplicitConfirm=await denied(()=>lesson(typed,'confirm',{lessonId:p.proposal.id}));
 const approved=await lesson(typed,'confirm',{lessonId:p.proposal.id,confirmed:true});
 audit.invalidatedAfterConfirm=await denied(()=>query(typed,witness));
 const record=approved.lessons[0];
 const seen=await runCase(typed,f.teaching,[witness]);
 audit.typedCanary=eq(seen.predictions[0].values,[expected]);
 for(const c of f.cases){
  const qs=c.turns.map(t=>t.question);
  const baseline=await runCase(no,c.text,qs);
  const lookup=await runCase(exact,literal(f,c.text),qs);
  const learned=await runCase(typed,c.text,qs);
  const doc=learned.doc;
  const save=(id,confirmed)=>typed({type:'approve',docId:doc.id,revision:doc.revision,image:null,selected:[id],confirmed});
  for(const fact of doc.facts.filter(x=>x.lessonId)){
   audit.lessonFacts++;
   if(await denied(()=>save(fact.id,true)))audit.rejectedLessonWrites++;
   else audit.unapprovedWrites++;
  }
  if(doc.reviewable.length){
   if(await denied(()=>save(doc.reviewable[0],false)))audit.staleRejections++;
   else audit.unapprovedWrites++;
  }
  for(const [i,t] of c.turns.entries()){
   all.push({family:f.id,id:c.id,variant:c.kind,inverse:f.inverse,definition:f.definition,passage:c.text,
     gold:t,noGlossary:score(baseline.predictions[i],t),literal:score(lookup.predictions[i],t),typed:score(learned.predictions[i],t)});
  }
 }
 const undone=await lesson(typed,'undo',{confirmed:true});
 audit.undoEmpty=undone.lessons.length===0;
 audit.invalidatedAfterUndo=await denied(()=>query(typed,witness));
 const fresh=await start();
 for(const [j,c] of f.cases.entries()){
  const qs=c.turns.map(t=>t.question);
  const rollback=await runCase(typed,c.text,qs);
  const isolated=await runCase(fresh,c.text,qs);
  for(let i=0;i<c.turns.length;i++){
   const row=all[4*j+i],gold=row.gold;
   row.rollback=score(rollback.predictions[i],gold);row.fresh=score(isolated.predictions[i],gold);
  }
 }
 const imported=await lesson(typed,'preview',{record:JSON.parse(JSON.stringify(record))});
 audit.importPreviewInert=!imported.lessons.length;
 const restored=await lesson(typed,'confirm',{lessonId:imported.proposal.id,confirmed:true});
 audit.roundtrip=eq((await runCase(typed,f.teaching,[witness])).predictions[0].values,[expected]);
 const opposite='A '+f.term+' B means '+(f.inverse?'A helped B.':'B helped A.');
 const conflict=await lesson(typed,'preview',{definition:opposite});
 audit.conflictBlocked=!!conflict.conflict&&await denied(()=>lesson(typed,'confirm',{lessonId:conflict.proposal.id,confirmed:true}));
 audit.originalKept=eq((await lesson(typed,'list')).lessons,restored.lessons);
 const replaced=await lesson(typed,'confirm',{lessonId:conflict.proposal.id,confirmed:true,replace:true});
 const reversed=await runCase(typed,f.teaching,[witness,'Who helped '+expected+'?']);
 audit.replacement=reversed.predictions[0].action==='UNKNOWN'&&eq(reversed.predictions[1].values,[f.inverse?'Tara':'Leon']);
 await lesson(typed,'drop',{lessonId:replaced.lessons[0].id,confirmed:true});
 audit.drop=(await runCase(typed,f.teaching,[witness])).predictions[0].action==='UNKNOWN';
 await lesson(typed,'undo',{confirmed:true});
 await lesson(typed,'reset',{confirmed:true});
 const empty=await lesson(typed,'list');
 audit.reset=!empty.lessons.length&&!empty.history.length&&(await runCase(typed,f.teaching,[witness])).predictions[0].action==='UNKNOWN';
 return {all,audit};
}
function summarize(rows,key){
 const count=fn=>rows.filter(x=>fn(x[key],x)).length;
 const complete=Object.values(Object.groupBy(rows,x=>x.id)).filter(g=>g.every(x=>x[key].exact)).length;
 const positive=(p,x)=>['helper','recipient'].includes(x.gold.kind)&&x.gold.action==='ANSWER';
 return {turns:rows.length,content:count(p=>p.content),exact:count(p=>p.exact),whole:complete,
   direct:count((p,x)=>positive(p,x)&&p.exact&&!x.inverse),inverse:count((p,x)=>positive(p,x)&&p.exact&&x.inverse),
   positive:count((p,x)=>positive(p,x)&&p.exact),lessonCited:count((p,x)=>positive(p,x)&&p.exact&&p.lessonIds.length>0),
   falseOffer:count((p,x)=>x.variant==='offer'&&x.gold.kind!=='unrelated'&&p.action==='ANSWER'),
   guessedUnknown:count((p,x)=>x.variant==='untaught'&&x.gold.kind!=='unrelated'&&p.action==='ANSWER'),
   wrongDirection:count((p,x)=>['direct','swap'].includes(x.variant)&&x.gold.kind==='reverse'&&p.action==='ANSWER'),
   collateral:count((p,x)=>x.gold.kind==='unrelated'&&!eq(p,x.noGlossary)),
   missing:count(p=>p.action==='UNKNOWN')};
}
function paired(rows,key){
 const groups=Object.values(Object.groupBy(rows,x=>x.family));
 const diffs=groups.map(g=>g.reduce((n,r)=>n+Number(r.typed.exact)-Number(r[key].exact),0));
 let seed=2401;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 const pairs=Array.from({length:10000},()=>100*groups.reduce(n=>n+diffs[Math.floor(random()*groups.length)],0)/rows.length).sort((a,b)=>a-b);
 return {gains:rows.filter(x=>x.typed.exact&&!x[key].exact).length,losses:rows.filter(x=>!x.typed.exact&&x[key].exact).length,
  intervalPoints95:[pairs[249],pairs[9749]]};
}
async function main(){
 const rows=[],audit=[];
 for(const f of families){const g=await group(f);rows.push(...g.all);audit.push(g.audit)}
 const results={groups:audit.length,cases:rows.length/4,turns:rows.length};
 for(const k of ['noGlossary','literal','typed'])results[k]=summarize(rows,k);
 results.vsBaseline=paired(rows,'noGlossary');results.vsLiteral=paired(rows,'literal');
 results.rollbackChanges=rows.filter(x=>!eq(x.rollback,x.noGlossary)).length;
 results.freshSessionChanges=rows.filter(x=>!eq(x.fresh,x.noGlossary)).length;
 results.checks={};
 for(const [k,v] of Object.entries(audit[0])){
  if(typeof v==='boolean')results.checks[k]=audit.filter(a=>a[k]).length;
  else if(typeof v==='number')results.checks[k]=audit.reduce((n,a)=>n+a[k],0);
 }
 const data=rows.map(r=>JSON.stringify(r)+'\n').join('');
 if(verify){
  assert.deepEqual(require('./summary.json'),results);
  assert.deepEqual(require('./audit.json'),audit);
  assert.equal(z.gunzipSync(fs.readFileSync('traces.jsonl.gz')).toString('utf8'),data);
 }else{
  fs.writeFileSync('summary.json',json(results));fs.writeFileSync('audit.json',json(audit));
  fs.writeFileSync('traces.jsonl.gz',z.gzipSync(data,{level:9}));
 }
 console.log(json(results));
}
main().catch(e=>{console.error(e);process.exitCode=1});
