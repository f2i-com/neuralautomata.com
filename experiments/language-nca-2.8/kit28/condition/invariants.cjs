'use strict'
const assert=require('node:assert/strict')
const {empty,step}=require('./reference.cjs')
let checked=0,fires=0
const user=(id,text)=>({id,role:'user',text})
for(let n=0;n<=10;n++)for(let k=0;k<=10;k++){
 const a=user('a','The old build got '+n+' out of 10. If the score drops, ask which test slipped.')
 const b=user('b','I scored '+k+'/10.')
 const armed=step(empty(),a)
 assert.equal(armed.status,'pending')
 const tea=step(armed.state,user('tea','I made 3 cups of tea.'))
 assert.equal(tea.ask,false)
 const x=step(armed.state,b)
 const y=step(JSON.parse(JSON.stringify(tea.state)),b)
 assert.equal(x.ask,k<n);assert.equal(y.ask,x.ask)
 assert.deepEqual(y.evidence,k<n?['a','b']:[])
 assert.equal(step(y.state,b).ask,false)
 checked++;fires+=Number(y.ask)
}
console.log(JSON.stringify({engine:'isolated reference only',comparisons:checked,fires,nonFires:checked-fires}))
