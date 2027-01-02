'use strict';
const fs=require('node:fs'),z=require('node:zlib'),crypto=require('node:crypto'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
process.chdir(__dirname);
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const canon=list=>JSON.stringify([...new Set(list.map(s=>String(s).normalize('NFC').toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim()))].sort());
const variants=['previous','literal','names','rules','current','seed23','seed47'];
async function infer(v){
 const runtime=require(v==='previous'?'./baseline/runtime.cjs':'./book/runtime.cjs');
 const options={policy:v.startsWith('seed')?'current':v};
 if(v.startsWith('seed')){require('./results/antecedent-'+v.slice(4)+'.js');options.weights=globalThis.AntecedentWeights}
 const {dispatch:d}=await runtime.start(options),out=[];
 for(const {text,questions} of read(0)){
  const meta=await d({type:'importBook',title:'Story',text});
  const result=[];
  for(const {question,limit} of questions){
   const scope={bookId:meta.bookId,revision:meta.revision,limit:limit??meta.committed,session:'test'};
   const a=await d({...scope,type:'askBook',question});
   const quotes=[];
   for(const e of a.evidence){
    const p=await d({...scope,type:'openEvidence',...e});
    assert.equal(p.quote,text.slice(e.start,e.end));assert(e.chapter<=scope.limit);
    quotes.push(p.quote);
   }
   const record={action:a.action,values:a.values,quotes,text:a.text,evidence:a.evidence,reason:a.reason};
   if(v==='current'){
    const c=await d({...scope,type:'characters'});
    for(const p of c.people)for(const m of p.mentions)assert(m.source.chapter<=scope.limit);
    record.characters={people:c.people,unresolved:c.unresolved,decisions:c.decisions};
   }
   result.push(record);
  }
  out.push(result);
 }
 process.stdout.write(JSON.stringify(out));
}
function run(){
 const files=['panel','stress','previous'];
 const ds=files.flatMap(set=>read(set==='previous'?'tests/previous.json':'independent/'+set+'.json').map(d=>({...d,set})));
 const input=JSON.stringify(ds.map(d=>({text:d.text,questions:d.turns.map(t=>({question:t.question,limit:d.set==='previous'?null:t.limit}))})));
 const rows=ds.map(d=>d.turns.map(({question,category,limit,action,values,quotes})=>({id:d.id,set:d.set,family:d.family||d.id,text:d.text,question,category,
  limit:d.set==='previous'?d.text.match(/^Chapter \d+/gm).length:limit,gold:{action,values,quotes}})));
 for(const v of variants){
  const result=JSON.parse(execFileSync(process.execPath,[__filename,v],{input,maxBuffer:8e7}));
  rows.forEach((group,i)=>group.forEach((r,j)=>{
   const {characters,...a}=result[i][j],g=r.gold;
   const content=a.action===g.action&&canon(a.values)===canon(g.values);
   r[v]={...a,content,correct:content&&canon(a.quotes)===canon(g.quotes)};
   if(characters)r.characters=characters;
  }));
  console.log(v,files.map(set=>rows.flat().filter(r=>r.set===set&&r[v].correct).length));
 }
 const data=Buffer.from(rows.flat().map(r=>JSON.stringify(r)+'\n').join(''));
 const file='results/comparison.jsonl.gz';
 if(process.argv.includes('--verify'))assert.equal(crypto.createHash('sha256').update(data).digest('hex'),crypto.createHash('sha256').update(z.gunzipSync(fs.readFileSync(file))).digest('hex'));
 else fs.writeFileSync(file,z.gzipSync(data,{level:9}));
}
for(const [f,h] of Object.entries(read('results/freeze.json').sha256))assert.equal(crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'),h);
if(variants.includes(process.argv[2]))infer(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1});
else run();
