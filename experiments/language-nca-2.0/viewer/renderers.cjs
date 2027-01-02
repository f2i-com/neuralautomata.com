'use strict';
const fs=require('node:fs');require('./reader.js');require('./logic.js');
const read=f=>JSON.parse(fs.readFileSync('runs/'+f+'.json'));
const plans=read('plans'),sizes=['5m','10m','25m','50m'];
for(const s of sizes){
 const frames=read('main/'+s+'-11/frames');
 for(const p of plans){
   p.raw??={};
   const f=frames[p.action+'|'+(p.relation||'')];
   if(!f)throw Error('Unknown plan');
   p.raw[s]=Logic20.draft(p,f);
 }
}
fs.writeFileSync('runs/blind-source.json',JSON.stringify(plans));
