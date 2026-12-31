import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {INPUT,OUTPUT,N,circuit,edges,nodes,point,bridges} from './network.mjs'

assert.equal(nodes.length,102)
assert.equal(new Set(nodes).size,nodes.length)
assert.equal(edges.length,103)
const links=Array.from({length:N},()=>[])
for(const {a,b,bridge} of edges) {
  const p=point(a),q=point(b)
  assert.equal(p.reduce((d,x,i)=>d+Math.abs(x-q[i]),0),1)
  assert.equal(Boolean(bridge),p[2]!==q[2])
  links[a].push([b,bridge])
  links[b].push([a,bridge])
}

// Independent shortest weighted path. Planar edges always take one step.
// With alternating writes every interlayer connection takes two steps.
function reference(model) {
  const visited=new Set()
  const cost=new Array(N).fill(Infinity)
  cost[INPUT]=0
  while(true) {
    let best=-1, distance=Infinity
    for(const i of nodes) if(!visited.has(i)&&cost[i]<distance) {
      best=i
      distance=cost[i]
    }
    if(best===-1) return -1
    if(best===OUTPUT) return distance
    visited.add(best)
    for(const [i,bridge] of links[best]){
      if(model.blocked[i] || (bridge&&!model.enabled[bridge-1]))continue
      const dt=model.phased&&bridge ? 2 : 1
      cost[i]=Math.min(cost[i],distance+dt)
    }
  }
}

const lines=['alternating,direct,outer,arrival_step,last_step,fired,route_edges,single_cuts_no_route_of_100']
const model=circuit()
let trials=0
for(const phased of [true,false]){
  for(const direct of [true,false]){
    for(const outer of [true,false]){
      let disconnected=0
      for(const cut of [-1,...nodes.filter(i=>i!==INPUT&&i!==OUTPUT)]){
        model.reset()
        model.enabled[0]=direct
        model.enabled[1]=outer
        model.phased=phased
        if(cut>=0)model.blocked[cut]=1
        model.send()
        const predicted=reference(model)
        while(!model.done) {
          model.step()
          assert.ok(model.tick<=N*2)
        }
        assert.equal(model.arrival[OUTPUT],predicted)
        if(predicted<0 && cut>=0)disconnected++
        let length=0
        for(const i of nodes) {
          if(model.arrival[i]<0||i===INPUT) continue
          const src=model.parent[i]
          assert.ok(links[i].some(([j])=>j===src))
          assert.equal(model.blocked[i],0)
          const diff=model.arrival[i]-model.arrival[src]
          const vertical=point(i)[2]!==point(src)[2]
          assert.equal(diff,phased&&vertical ? 2 : 1)
          if(model.route[i])length++
        }
        assert.equal(model.fired,model.arrival.filter(i=>i>=0).length)
        if(cut===-1) {
          assert.equal(predicted,direct ? 32+2*phased : outer ? 54+2*phased : -1)
          lines.push([+phased,+direct,+outer,predicted,model.tick,model.fired,length].join(','))
        }
        trials++
      }
      lines[lines.length-1]+=','+disconnected
      console.log({phased,direct,outer,disconnected})
    }
  }
}
model.reset()
for(let i=1;i<=9;i++)model.step()
const [a,b]=bridges[0]
assert.equal(model.arrival[a],8)
assert.equal(model.pending[b],a)
assert.equal(model.arrival[b],-1)
model.step()
assert.equal(model.arrival[b],10)
assert.equal(model.pending[b],-1)
const csv=lines.join('\n')+'\n'
const url=new URL('./measurements.csv',import.meta.url)
if(process.argv.includes('--record'))writeFileSync(url,csv)
assert.equal(csv,readFileSync(url,'utf8').replaceAll('\r\n','\n'))
console.log('Relay brain verified',trials,'configurations and the buffered vertical hop.')
