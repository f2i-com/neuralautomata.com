// One local JSON request and one response per line. No session or file writes.
'use strict';
const Reader=require('./reader.js');
const readline=require('node:readline');
function run(row) {
  const {text,options={},turns=[],facts,entities,events,boundaries,id,revision}=row;
  const doc=Reader.read(text,{...options,
    facts:facts??options.facts,entities:entities??options.entities,events:events??options.events,
    boundaries:boundaries??options.boundaries,id:id??options.id,revision:revision??options.revision});
  const state={};
  const plans=turns.map(t=>Reader.ask(doc,state,typeof t==='string'?t:t.question,{...options,...t.options}));
  return {doc,plans};
}
if(require.main===module) {
  const lines=readline.createInterface({input:process.stdin,crlfDelay:Infinity,terminal:false});
  lines.on('line',line=>{
    if(!line.trim())return;
    try{process.stdout.write(JSON.stringify(run(JSON.parse(line)))+'\n');}
    catch(err){process.stdout.write(JSON.stringify({error:err.message})+'\n');process.exitCode=1;}
  });
}
module.exports={run};
