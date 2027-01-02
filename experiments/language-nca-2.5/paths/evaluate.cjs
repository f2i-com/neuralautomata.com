'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),zip=require('node:zlib'),{createHash}=require('node:crypto');
const path=require('node:path'),{execFileSync}=require('node:child_process');
process.chdir(path.resolve(__dirname,'..'));
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const hash=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const variants=['baseline','previous','current','rules','learned'];
const norm=a=>JSON.stringify([...new Set(a.map(x=>String(x).normalize('NFC').toLowerCase()))].sort());
async function predict(variant){
 const source=variant==='baseline'?'../../language-nca-2.4/':variant==='previous'?'../viewer/':'./';
 const d=await require(source+'runtime.cjs').start({speechPolicy:['rules','learned'].includes(variant)?variant:'combined'});
 const results=[];
 for(const {text,questions} of read(0)){
  const {doc}=await d({type:'read',text});
  const facts=new Map(doc.facts.map(f=>[f.id,f]));
  const turns=[];
  for(const question of questions){
   const {answer:a}=await d({type:'ask',question,reader:'graph',mode:'conversation'});
   const sentences=[...new Set(a.evidence.map(id=>facts.get(id).source.sentence))].sort((a,b)=>a-b);
   turns.push({action:a.action,values:a.values,sentences,text:a.text,reason:a.reason,relation:a.relation,evidence:a.evidence});
  }
  if(variant==='current'){
   for(const id of doc.reviewable)assert.notEqual(facts.get(id).method,'discourse');
   results.push({turns,sentences:doc.sentences,discourse:doc.discourse,timeline:doc.timeline,reviewable:doc.reviewable});
  }else results.push({turns});
 }
 process.stdout.write(JSON.stringify(results));
}
function run(){
 const verify=process.argv.includes('--verify');
 for(const set of ['reserve','panel','stress']){
  const output='paths/'+set+'.jsonl.gz';
  const docs=read((set==='reserve'?'reserve/':'independent/')+set+'.json');
  const input=JSON.stringify(docs.map(d=>({text:d.text,questions:d.turns.map(t=>t.question)})));
  const rows=docs.map(d=>d.turns.map(({question,category,...gold})=>({set,id:d.id,family:d.family,text:d.text,question,category,gold})));
  for(const variant of set==='reserve'?variants:['current']){
   if(variant==='baseline'&&verify&&!fs.existsSync('../language-nca-2.4/runtime.cjs')){
    const saved=zip.gunzipSync(fs.readFileSync(output)).toString().trim().split('\n').map(JSON.parse);
    rows.flat().forEach((r,i)=>r.baseline=saved[i].baseline);
    console.log('Using archived 2.4 predictions.');continue;
   }
   const results=JSON.parse(execFileSync(process.execPath,[__filename,variant],{input,maxBuffer:3e7}));
   rows.forEach((group,i)=>group.forEach((r,j)=>{
    const p=results[i],a=p.turns[j],g=r.gold;
    const content=a.action===g.action&&norm(a.values)===norm(g.values);
    r[variant]={...a,content,correct:content&&norm(a.sentences)===norm(g.sentences)};
    if(variant==='current'){
     for(const key of ['sentences','discourse','timeline','reviewable'])r[key]=p[key];
    }
   }));
   console.log(set,variant,rows.flat().filter(r=>r[variant].correct).length);
  }
  const bytes=Buffer.from(rows.flat().map(r=>JSON.stringify(r)+'\n').join(''));
  if(verify)assert.deepEqual(bytes,zip.gunzipSync(fs.readFileSync(output)));
  else fs.writeFileSync(output,zip.gzipSync(bytes,{level:9}));
 }
}
for(const lock of ['results/freeze.json','paths/lock.json'])for(const [p,h] of Object.entries(read(lock).sha256))assert.equal(hash(p),h,p);
if(variants.includes(process.argv[2]))predict(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1});
else run();
