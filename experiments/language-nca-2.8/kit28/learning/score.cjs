'use strict'
// Predictions are an array of {id, personalAction, text}, one for each fresh single-lesson trial.
// personalAction is null if the lesson was not used, even if a generic rule chose the same action.
const fs=require('node:fs'),assert=require('node:assert/strict')
const gold=require('./labels.json'),inputs=require('./inputs.json')
const actions=new Set([null,'celebrate','empathise','acknowledge','close','greet'])
assert.deepEqual(inputs.map(i=>i.id),gold.map(g=>g.id))
function grade(rows){
 const byId=new Map(rows.map(p=>[p.id,p]))
 assert.equal(byId.size,rows.length);assert.equal(byId.size,gold.length)
 const bands={},errors=[]
 for(const g of gold){
  const p=byId.get(g.id)
  assert(p&&actions.has(p.personalAction)&&typeof p.text==='string'&&p.text.trim(),g.id+' invalid output')
  const b=bands[g.band]??={correct:0,total:0,wrongActivations:0,misses:0}
  b.total++
  if(p.personalAction===g.expectedPersonalAction)b.correct++
  else {errors.push(g.id);if(p.personalAction===null)b.misses++;else b.wrongActivations++}
 }
 return {bands,errors,scope:'Adapter use only. Review the rendered response separately.'}
}
if(process.argv[2]==='--self-test'){
 const rows=gold.map(g=>({id:g.id,personalAction:g.expectedPersonalAction,text:'test double'}))
 assert.equal(grade(rows).errors.length,0)
 assert.throws(()=>grade(rows.slice(1)))
 assert.throws(()=>grade([rows[0],...rows]))
 rows.find(x=>x.personalAction===null).personalAction='celebrate'
 rows[0].personalAction=null
 const z=grade(rows);assert.equal(z.bands.contrast.wrongActivations,1);assert.equal(z.bands.exact.misses,1)
 console.log('Checked 42 input/label matches, missing rows, duplicates, a miss and a false activation. No reader was run.')
}else{
 if(!process.argv[2])throw Error('Supply predictions.json or --self-test')
 console.log(JSON.stringify(grade(JSON.parse(fs.readFileSync(process.argv[2],'utf8'))),null,2))
}
