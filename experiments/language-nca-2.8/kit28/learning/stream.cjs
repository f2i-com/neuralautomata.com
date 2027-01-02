'use strict'
const assert=require('node:assert/strict')
const args=process.argv.slice(2),seed=Number(args[0]??11)
assert(Number.isInteger(seed)&&seed>0&&seed<2**32)
let state=seed
function rand(n){
 state=(Math.imul(state,1664525)+1013904223)>>>0
 return Math.floor(state*n/4294967296)
}
function shuffle(a){
 for(let i=a.length-1;i>0;i--){const j=rand(i+1);[a[i],a[j]]=[a[j],a[i]]}
 return a
}
const colours='silver amber green copper violet black crimson gold blue white'.split(' ')
const objects='bell lamp gate buoy clock kettle train harp drum kite'.split(' ')
const verbs='sings falls flashes rattles hums shines turns rises sways stops'.split(' ')
const acts=['celebrate','empathise','acknowledge','greet','close']
const phrases=[]
for(const a of colours)for(const b of objects)for(const c of verbs)phrases.push('The '+a+' '+b+' '+c)
shuffle(phrases)
const assignment=shuffle(phrases.map((_,i)=>acts[i%5]))
assert.equal(new Set(phrases).size,1000)
const items=phrases.map((phrase,i)=>({id:'l'+(i+1),phrase,action:assignment[i]}))
const ops=[]
for(const [i,row] of items.entries()){
 ops.push({op:'teach',...row})
 if(![10,100,1000].includes(i+1))continue
 const n=i+1
 ops.push({op:'evaluate',at:n,phase:'original'})
 const changes=items.slice(0,n/10)
 for(const r of changes)ops.push({op:'revise',id:r.id,action:acts[(acts.indexOf(r.action)+1)%acts.length]})
 ops.push({op:'evaluate',at:n,phase:'revised'})
 for(const r of [...changes].reverse())ops.push({op:'undo',id:r.id})
 ops.push({op:'evaluate',at:n,phase:'restored'})
}
const active=new Map()
for(const x of ops){
 if(x.op==='teach')active.set(x.id,x.action)
 if(x.op==='revise'){assert(active.has(x.id));active.set(x.id,x.action)}
 if(x.op==='undo')active.set(x.id,assignment[Number(x.id.slice(1))-1])
 if(x.op==='evaluate'){
  assert.equal(active.size,x.at)
  const changed=items.slice(0,x.at).filter(r=>active.get(r.id)!==r.action).length
  assert.equal(changed,x.phase==='revised'?x.at/10:0)
 }
}
if(args.includes('--check'))console.log({seed,unique:active.size,events:ops.length,checks:ops.filter(x=>x.op==='evaluate').length})
else for(const x of ops)console.log(JSON.stringify(x))
