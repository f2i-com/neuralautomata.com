'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
process.chdir(__dirname+'/..');
const {start}=require('../chat/runtime.cjs');
assert.equal(crypto.createHash('sha256').update(fs.readFileSync('eval/transfer.json')).digest('hex'),'227816f1c6004d20eef8c7331369c77cdd655324248d518c58dabecb80da6aa6');
async function score(rows){
 const result=[];
 for(const {lesson,action,examples,test,foil} of rows){
  const app=await start({indexedDB:null}),d=app.dispatch;
  assert.equal(new Set([lesson,...examples,test,foil].map(Continual.key)).size,7);
  const id=(await d({type:'lesson',lesson:{phrase:lesson,primary:action}})).lessons[0].id;
  const attempts=[],measurements=[];
  for(const n of [1,3,5]){
   if(n>1)for(const text of examples.slice(n-3,n-1)){
    try{await d({type:'teachMeaning',id,text,same:true});attempts.push({text,accepted:true})}
    catch(e){if(!e.message.includes('scope'))throw e;attempts.push({text,accepted:false,reason:e.message})}
   }
   const run=async message=>{
    await d({type:'new'});
    const {history}=await d({type:'ask',message,semantic:true});
    const a=history.at(-1);
    return {text:a.text,used:!!a.plan.adapter?.used,proposed:!!a.plan.adapter?.primary,final:a.primary,reason:a.plan.adapter?.reason||a.plan.selectedBy};
   };
   measurements.push({n,approved:1+attempts.filter(t=>t.accepted).length,test:await run(test),foil:await run(foil)});
  }
  result.push({lesson,action,examples,test,foil,attempts,measurements});
  app.close();
 }
 return result;
}
(async()=>{
 const rows=await score(require('./transfer.json')),summary=[];
 for(let i=0;i<3;i++){
  const m=rows.map(t=>t.measurements[i]),sum=f=>m.filter(f).length;
  summary.push({offered:m[0].n,total:rows.length,approved:m.reduce((n,r)=>n+r.approved,0),proposed:sum(a=>a.test.proposed),used:sum(a=>a.test.used),falseUses:sum(a=>a.foil.used)});
 }
 const report=JSON.parse(JSON.stringify({summary,rows}));
 console.log(summary);
 const path='results/transfer.json';
 if(process.argv.includes('--verify'))assert.deepEqual(report,JSON.parse(fs.readFileSync(path)));
 else fs.writeFileSync(path,JSON.stringify(report,null,2)+'\n');
})();
