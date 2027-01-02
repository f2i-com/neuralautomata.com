/* Development fixtures only. Replay 2.5 and 2.6 in separate Node processes. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const suites=['dev23','dev24','trust'];
const previous=path.resolve(__dirname,'../../../language-nca-2.5/runtime.cjs');
const current=path.resolve(__dirname,'../../runtime.cjs');
const baseline=path.resolve(__dirname,'reference25.json');
const set=xs=>Array.from(new Set(xs)).sort();
const same=(xs,ys)=>JSON.stringify(set(xs))===JSON.stringify(set(ys));

async function read(runtime) {
 const dispatch=await require(runtime).start({mini:true});
 const batches=JSON.parse(fs.readFileSync(0,'utf8'));
 const answers=[];
 for(const {text,questions} of batches){
  const {doc}=await dispatch({type:'read',text});
  const evidence=new Map(doc.facts.map(f=>[f.id,f.source?.sentence]));
  for(const question of questions){
   const {answer:a}=await dispatch({type:'ask',question});
   const cited=set((a.evidence||[]).map(id=>evidence.get(id)));
   assert(cited.every(i=>Number.isInteger(i)&&i>=1&&i<=doc.sentences.length),'Invalid evidence ID');
   answers.push([a.action,set(a.values?.length?a.values:a.value?[a.value]:[]),cited,a.text]);
  }
 }
 process.stdout.write(JSON.stringify(answers));
}

function compare(){
 const items=suites.map(name=>require('./'+name+'.json').cases);
 const input=JSON.stringify(items.flat().map(item=>({text:item.text,questions:item.turns.map(t=>t.question)})));
 const run=arg=>JSON.parse(execFileSync(process.execPath,[__filename,arg],{input}));
 const generated=process.argv.includes('--record25');
 const verify=process.argv.includes('--verify');
 const prior=fs.existsSync(previous)?run('--previous'):null;
 const actual=run('--current');
 if(generated){
  assert(!verify&&prior,'Recording requires the sibling Language NCA 2.5 experiment.');
  fs.writeFileSync(baseline,'[\n'+prior.map(x=>'  '+JSON.stringify(x)).join(',\n')+'\n]\n');
 }
 const reference=require(baseline);
 if(prior)assert.deepEqual(prior,reference,'2.5 changed from the frozen reference');
 else console.log('Using saved 2.5 answers. Install sibling 2.5 to recompute that reader.');
 assert.equal(reference.length,actual.length);
 let offset=0,changes=0;
 for(const [i,name] of suites.entries()){
  const counts=[0,0],complete=[0,0];
  let turns=0;
  const failures=[],diff=[];
  for(const {id,turns:questions} of items[i]){
   const all=[true,true];
   for(const [n,t] of questions.entries()){
    const row=id+'#'+(n+1);
    const answers=[reference[offset],actual[offset]];
    if(JSON.stringify(answers[0])!==JSON.stringify(answers[1]))diff.push(row);
    for(const [v,[action,values,cited]] of answers.entries()){
     const ok=action===t.action&&same(values,t.values)&&t.mustCite.every(x=>cited.includes(x))&&
      cited.every(x=>t.mustCite.includes(x)||t.mayCite.includes(x));
     counts[v]+=Number(ok);
     all[v]&&=ok;
     if(v===1&&!ok)failures.push({row,action,values,cited,expected:t});
    }
    turns++;offset++;
   }
   for(let v=0;v<2;v++)complete[v]+=Number(all[v]);
  }
  console.log(JSON.stringify({name,turns,passages:items[i].length,correct25:counts[0],correct26:counts[1],
    complete25:complete[0],complete26:complete[1],changed:diff,failures}));
  changes+=diff.length;
  if(verify){
   assert.equal(turns,[38,29,26][i]);
   assert.equal(complete[1],items[i].length,'Regression in '+name);
  }
 }
 assert.equal(offset,actual.length);
 if(verify)assert.equal(changes,0,'Review changed reader outputs');
}

if(process.argv[2]==='--previous'||process.argv[2]==='--current')
 read(process.argv[2]==='--previous'?previous:current).catch(e=>{console.error(e);process.exitCode=1});
else compare();
