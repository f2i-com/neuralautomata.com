'use strict';
// Only validation rows enter threshold selection.
const fs=require('node:fs');
require('../chat/vectors.js');require('../chat/continual.js');
const {encode,dot}=Continual;
const rows=require('./validation.json'),pairs=[];
for(const [j,row] of rows.entries()){
 const source=encode(row.lessons[0],true),rival=encode(rows[(j+6)%rows.length].lessons[0],true);
 for(const [band,message] of Object.entries(row.probes)){
  const v=encode(message,true);
  for(const two of [false,true])pairs.push({y:['near','distant'].includes(band),score:dot(source,v),negative:two?dot(rival,v):-1});
 }
}
let best;
for(let i=-20;i<=100;i+=2){
 const c=i/100;let tp=0,fp=0;
 for(const row of pairs)if(Math.max(row.score,row.negative)>=c)row.score>=row.negative&&row.y?tp++:fp++;
 const utility=tp-4*fp;
 if(!best||utility>best.utility||utility===best.utility&&fp<=best.fp)best={lexical:c,tp,fp,utility};
}
console.log('Lexical validation',best);
if(process.argv.includes('--verify'))require('node:assert/strict').deepEqual(best,require('./cutoffs.json'));
else fs.writeFileSync(__dirname+'/cutoffs.json',JSON.stringify(best)+'\n');
