'use strict'
const path=require('node:path')
const {empty,step}=require(process.argv[2]?path.resolve(process.argv[2]):'./reference.cjs')
const inputs=require('./inputs.json'),gold=require('./expected.json')
const assert=require('node:assert/strict')
async function main(){
  assert.equal(gold.length,inputs.length)
  let passed=0,turns=0,correct=0,falseFires=0,misses=0,positive=0
  const failures=[]
  for(const [i,x] of inputs.entries()){
    let state=await empty(),ok=true
    const y=gold[i]
    assert.equal(x.id,y.id);assert.equal(x.turns.length,y.expect.length)
    for(const [j,t] of x.turns.entries()){
      const o=await step(structuredClone(state),structuredClone(t))
      if(!o||o.state===undefined)throw Error('Expected a serialisable conditional-state object')
      state=JSON.parse(JSON.stringify(o.state))
      const a={decision:o.decision,status:o.status,ask:o.ask,evidence:o.evidence}
      const e=y.expect[j]
      turns++;positive+=Number(e.ask)
      if(e.ask&&!o.ask)misses++
      if(!e.ask&&o.ask)falseFires++
      try {assert.deepEqual(a,e);correct++}
      catch {ok=false;failures.push({scenario:x.id,turn:t.id,got:a,want:e})}
    }
    passed+=Number(ok)
  }
  const report={engine:process.argv[2]?'supplied adapter':'isolated reference only',passed,scenarios:inputs.length,correct,turns,positive,falseFires,misses,failures}
  console.log(JSON.stringify(report,null,2))
  if(passed!==inputs.length)process.exitCode=1
}
main().catch(e=>{console.error(e.message);process.exitCode=2})
