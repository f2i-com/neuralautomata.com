'use strict';
const fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
process.chdir(require('node:path').resolve(__dirname,'..'));
const hash=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const variants=['previous','first','current','rules','learned'];
async function predict(key){
 const isPrevious=key==='previous',seed=key.match(/\d+$/)?.[0];
 const root=isPrevious?'../language-nca-2.3/routed/':key==='first'?'./viewer/':'./precision/';
 const options={policy:key.startsWith('learned')?'learned':key==='rules'?'rules':'combined'};
 if(seed){require('./viewer/scope-weights.js');require('./results/scope-'+seed+'.js')}
 const d=await require("../"+root+'runtime.cjs').start(options);
 const predictions=[];
 for(const {text,questions} of read(0)){
  const {doc}=await d({type:'read',text});
  const turns=[];
  for(const question of questions){
   const {answer:a}=await d({type:'ask',question,reader:'graph',mode:'conversation'});
   const sentences=Array.from(new Set(a.evidence.map(id=>doc.facts.find(f=>f.id===id).source.sentence))).sort((a,b)=>a-b);
   turns.push({action:a.action,values:a.values,sentences,text:a.text,reason:a.reason,subject:a.subject,relation:a.relation,inverse:a.inverse,evidence:a.evidence});
  }
  predictions.push(key==='current'?{turns,timeline:doc.timeline,sentences:doc.sentences,claims:doc.claims,rejections:doc.rejections}:{turns});
 }
 process.stdout.write(JSON.stringify(predictions));
}
function same(xs,ys){
 const norm=l=>JSON.stringify([...new Set(l.map(x=>String(x).normalize('NFC').toLowerCase()))].sort());
 return norm(xs)===norm(ys);
}
function save(name,rows,verify){
 const bytes=Buffer.from(rows.map(r=>JSON.stringify(r)+'\n').join(''));
 const output='precision/results/'+name+'.jsonl.gz';
 if(verify)assert.deepEqual(bytes,zlib.gunzipSync(fs.readFileSync(output)));
 else fs.writeFileSync(output,zlib.gzipSync(bytes,{level:9}));
}
function evaluate(){
 const verify=process.argv.includes('--verify');
 const sets=['reserve','panel','stress'];
 const docs=sets.flatMap(set=>read(set==='reserve'?'reserve/reserve.json':'independent/'+set+'.json').map(d=>({...d,set})));
 const input=JSON.stringify(docs.map(d=>({text:d.text,questions:d.turns.map(t=>t.question)})));
 const rows=docs.map(d=>d.turns.map(({question,category,...gold})=>({set:d.set,id:d.id,family:d.family,text:d.text,question,category,gold})));
 for(const variant of variants){
  const predictions=JSON.parse(execFileSync(process.execPath,[__filename,variant],{input,maxBuffer:2e7}));
  assert.equal(predictions.length,rows.length);
  rows.forEach((turns,i)=>turns.forEach((r,j)=>{
   const p=predictions[i],a=p.turns[j],g=r.gold,content=a.action===g.action&&same(a.values,g.values);
   r[variant]={...a,content,correct:content&&same(a.sentences,g.sentences)};
   if(variant==='current'){r.timeline=p.timeline;r.sentences=p.sentences}
  }));
  if(variant==='current')save('claims',predictions.map((p,i)=>({id:docs[i].id,text:docs[i].text,claims:p.claims,rejections:p.rejections})),verify);
  console.log(variant,...sets.map(s=>rows.flat().filter(r=>r.set===s&&r[variant].correct).length));
 }
 save('comparison',rows.flat(),verify);
}
for(const [p,h] of Object.entries(read('precision/results/freeze.json').sha256))assert.equal(hash(p),h,p);
if(variants.includes(process.argv[2]))predict(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1});
else evaluate();
