// Isolate learned status by supplying the two mention strings to the tokenizer.
// Obtain the unguarded lexical comparator from the frozen viewer in a test-only context.
'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
process.chdir(__dirname);
const data=require('./clauses.json');
require('../viewer/reader.js');require('../viewer/weights.js');require('../viewer/order.js');
require('../viewer/event-weights.js');require('../viewer/events.js');
const s=fs.readFileSync('../viewer/events.js','utf8');
const scope={Reader20};
vm.runInNewContext(s.replace('root.Events23={apply','root.Events23={ruleStatus,apply'),scope);
const w={seed2301:EventWeights};
for(const seed of [2303,2305]){
 const src=fs.readFileSync('../results/weights-'+seed+'.js','utf8');
 w['seed'+seed]=JSON.parse(src.split('=')[1].trim().slice(0,-1));
}
assert.equal(new Set(data.map(x=>x.text)).size,64);
const predictions=data.map(({subject,value,text})=>{
 assert.ok(text.includes(subject)&&text.includes(value));
 const tokens=Events23.tokensFor(text,[{name:subject},{name:value}]);
 return {tokens,rules:scope.Events23.ruleStatus(text),...Object.fromEntries(Object.entries(w).map(([key,weights])=>[key,Events23.predict(tokens,weights).status]))};
});
const tally=idx=>Object.fromEntries(['rules',...Object.keys(w)].map(k=>[k,idx.filter(i=>predictions[i][k]===data[i].label).length]));
const all=Array.from(data.keys());
const report={n:data.length,correct:tally(all),label:{}};
for(const label of EventWeights.labels){
 const ix=all.filter(i=>data[i].label===label); assert.equal(ix.length,8);report.label[label]=tally(ix);
}
console.log(report);
report.predictions=data.map((x,i)=>({...x,...predictions[i]}));
if(process.argv.includes('--verify'))assert.deepEqual(require('./results.json'),report);
else fs.writeFileSync('results.json',JSON.stringify(report,null,2)+'\n');
