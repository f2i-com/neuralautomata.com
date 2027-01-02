'use strict';
// Node 24. In a release checkout, run from the experiment root or this directory.
const {spawn}=require('node:child_process'),path=require('node:path');
const mode=process.argv[2]||'run',count=Number(process.env.NCA_JOBS||2);
const tasks=['kit','natural'].flatMap(k=>[11,23,47].map(s=>[k,String(s)]));
function call(script,args){
 return new Promise((resolve,reject)=>{
  const p=spawn(process.execPath,[path.resolve(__dirname,script+'.cjs'),...args],{stdio:'inherit'});
  p.on('exit',code=>code===0?resolve():reject(Error(script+' '+args+' failed '+code)));
  p.on('error',reject);
 });
}
async function worker(){
 while(tasks.length){
  const pair=tasks.shift(),prefix=pair.join('-');
  if(mode==='run'||mode==='verify')await call('capture',pair);
  if(mode==='run'||mode==='verify'||mode==='score'){
   await call('compare',pair);
   await call('correction',pair);
   await call('forget',pair);
  }
  if(mode==='run'||mode==='verify'||mode==='current'){
   await call('current',pair);
   await call('forget',[...pair,'current']);
  }
  console.log('Completed',prefix);
 }
}
(async()=>{
 if(!['run','score','current','verify','report'].includes(mode)||!Number.isInteger(count)||count<1||count>6)
  throw Error('Use run, score, current, verify or report with NCA_JOBS from 1 to 6');
 if(mode!=='report')await Promise.all(Array.from({length:count},worker));
 if(['run','verify','report'].includes(mode))await call('report',[mode]);
})().catch(e=>{console.error(e);process.exitCode=1});
