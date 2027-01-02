'use strict';
// Supplementary diagnostics, written after observing the main split. Every
// role family includes an active paraphrase, passive restatement and reversal.
const fs=require('node:fs'),assert=require('node:assert/strict'),cp=require('node:child_process');
process.chdir(__dirname);
const families=[
 ['Wren','Yuri','escorted','abandoned','celebrate'],
 ['Bela','Sora','startled','comforted','empathise'],
 ['Ivan','Faye','called','messaged','acknowledge'],
 ['Juno','Kira','invited','excluded','greet'],
 ['Pablo','Luz','dismissed','promoted','close'],
 ['Toby','Rai','recommended','discouraged','celebrate'],
 ['Hugo','Alba','criticised','commended','empathise'],
 ['Leia','Mori','photographed','interviewed','acknowledge'],
 ['Aria','Teo','welcomed','avoided','greet'],
 ['Mina','Javi','waved goodbye to','waved hello to','close']
];
const tasks=[];
for(const [x,y,verb,incompatible,primary] of families){
 const a=x+' '+verb+' '+y,b=y+' '+verb+' '+x;
 const original={phrase:a,primary},reverse={phrase:b,primary:primary==='close'?'greet':'close'};
 for(const approved of [[original],[original,reverse]]){
  for(const [band,message,target] of [
   ['event',a,primary],['near',x+' has '+verb+' '+y,primary],
   ['passive',y+' was '+verb+' by '+x,primary],
   ['reversed',b,approved[1]?.primary??null],
   ['other actor','Ava '+verb+' '+y,null],
   ['changed action',x+' '+incompatible+' '+y,null],
   ['negated',x+' has never '+verb+' '+y,null],
   ['conditional','If '+a+', I would be surprised.',null],
   ['reported','My colleague said “'+a+'”.',null],
   ['unrelated','A marker dried up on desk '+x+'.',null]
  ])tasks.push({band,message,approved,target});
 }
}
function run(name){
 const input=JSON.stringify(tasks.map(({approved,message})=>({approved,message})));
 return JSON.parse(cp.execFileSync(process.execPath,['engine.cjs',name],{input,maxBuffer:8*1024*1024}));
}
const old=run('frozen'),now=run('trial');
const rows=tasks.map((t,i)=>({...t,old:old[i].personalAction,current:now[i].personalAction,
 encoder:now[i].choices.contrast,checkedEncoder:now[i].choices.hybrid,
 action:now[i].action,text:now[i].text,oldText:old[i].text,candidates:now[i].candidates,veto:now[i].veto}));
for(const n of [1,2]){
 const all=rows.filter(r=>r.approved.length===n);
 const hits=a=>Object.fromEntries(['old','current','encoder','checkedEncoder'].map(k=>[k,a.filter(r=>r[k]===r.target).length]));
 console.log(n,'lessons',hits(all),'reversed',hits(all.filter(r=>r.band==='reversed')),'passive',hits(all.filter(r=>r.band==='passive')));
}
if(process.argv.includes('--verify'))assert.deepEqual(JSON.parse(JSON.stringify(rows)),JSON.parse(fs.readFileSync('roles.json')));
else fs.writeFileSync('roles.json',JSON.stringify(rows,null,2)+'\n');
