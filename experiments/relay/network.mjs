// A three-layer lattice. Only explicitly wired nearest neighbours communicate.
export const X=11, Y=7, Z=3, N=X*Y*Z
export const at=(x,y,z)=>z*X*Y+y*X+x
export const point=id=>[id%X,Math.floor(id/X)%Y,Math.floor(id/(X*Y))]
export const INPUT=at(0,6,0), OUTPUT=at(10,0,2)
export const nodes=[], edges=[], links=Array.from({length:N},()=>[])
function link(a,b,bridge=0) {
  if (links[a].indexOf(b)>=0) return
  for (const id of [a,b]) if (!links[id].length) nodes.push(id)
  links[a].push(b)
  links[b].push(a)
  edges.push({a,b,bridge})
}
function wire(z,turns) {
  let [x,y]=turns[0]
  for (const [tx,ty] of turns) {
    while (x!==tx || y!==ty) {
      const a=at(x,y,z)
      x+=Math.sign(tx-x)
      y+=Math.sign(ty-y)
      link(a,at(x,y,z))
    }
  }
}

wire(0,[[0,6],[2,6],[2,4],[4,4],[4,6]])
wire(0,[[0,6],[0,1],[3,1],[3,0],[7,0],[7,2],[6,2]])
wire(0,[[4,4],[8,4],[8,6],[10,6]])
wire(1,[[4,6],[5,6],[5,5],[8,5],[8,3],[10,3]])
wire(1,[[6,2],[4,2],[4,0],[1,0],[1,3],[3,3],[3,5],[5,5]])
wire(1,[[4,0],[8,0],[8,1],[10,1]])
wire(2,[[10,3],[10,5],[7,5],[7,2],[9,2],[9,0],[10,0]])
wire(2,[[7,5],[7,6],[2,6],[2,3],[0,3],[0,0],[4,0],[4,2],[7,2]])

export const bridges=[
  [at(4,6,0),at(4,6,1)],
  [at(6,2,0),at(6,2,1)],
  [at(10,3,1),at(10,3,2)]
]
for(let i=0;i<bridges.length;i++) link(bridges[i][0],bridges[i][1],i+1)
const parity=new Uint8Array(N)
for(const id of nodes) {
  const [x,y]=point(id)
  parity[id]=(x+y)&1
}

export function circuit() {
  const blocked=new Uint8Array(N)
  const arrival=new Int16Array(N), parent=new Int16Array(N), pending=new Int16Array(N)
  const route=new Uint8Array(N)
  const enabled=[true,true,true]
  const state={
    blocked,enabled,arrival,parent,pending,route,phased:true,tick:0,fired:0,waiting:0,done:false,
    reset() {
      blocked.fill(0)
      enabled.fill(true)
      state.phased=true
      state.send()
    },
    send() {
      arrival.fill(-1)
      pending.fill(-1)
      parent.fill(-1)
      route.fill(0)
      state.tick=0
      state.done=false
      state.fired=1
      state.waiting=0
      arrival[INPUT]=0
    },
    step() {
      if (state.done) return
      // Read the previous frontier only. A waiting input keeps its first sender.
      for (const {a,b,bridge} of edges) {
        if (bridge && !enabled[bridge-1]) continue
        if (arrival[a]===state.tick && arrival[b]<0 && pending[b]<0 && !blocked[b]) pending[b]=a
        if (arrival[b]===state.tick && arrival[a]<0 && pending[a]<0 && !blocked[a]) pending[a]=b
      }
      // Commit buffered writes together. A vertical hop preserves planar
      // parity, so it waits one additional tick under the two-phase clock.
      state.tick++
      let advanced=0
      state.waiting=0
      for (const id of nodes) {
        if (pending[id]<0) continue
        if (state.phased && parity[id] !== (state.tick&1)) {
          state.waiting++
          continue
        }
        parent[id]=pending[id]
        pending[id]=-1
        arrival[id]=state.tick
        advanced++
      }
      state.fired+=advanced
      if (arrival[OUTPUT]>=0) {
        state.done=true
        for (let id=OUTPUT;id>=0;id=parent[id]) route[id]=1
      } else if (advanced===0 && state.waiting===0) state.done=true
    }
  }
  state.reset()
  return state
}
