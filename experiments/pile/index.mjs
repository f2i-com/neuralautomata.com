// A cell can pay four grains as many times as its old height allows.
// An off-board neighbour is a sink. The two copies share only the zero sentry.
export const SIDE=33;
const N=SIDE*SIDE, MID=(N-1)/2, SINK=2*N, SIZE=SINK+1;
const doses=[512,1024,2048,4096];
const layouts=['patch','twins','point'];
function deposit(layout,grains,base){
  if(!doses.includes(grains)||!layouts.includes(layout)||![0,1,2].includes(base))
    throw new RangeError('Unsupported sandpile configuration');
  const heights=new Float32Array(SIZE);
  heights.fill(base,0,N);
  function patch(centre,dose){
    const part=Math.floor(dose/9);
    for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)heights[centre+SIDE*y+x]+=part;
    heights[centre]+=dose-9*part;
  }
  if(layout==='point')heights[MID]+=grains;
  else if(layout==='patch')patch(MID,grains);
  else {
    patch(MID-6,grains/2);
    patch(MID+6,grains/2);
  }
  heights.copyWithin(N,0,N);
  return heights;
}

function portable(heights,parity){
  const next=heights.slice(), counts=new Float32Array(SIZE);
  for(let i=0;i<SINK;i++){
    const j=i%N;
    if(heights[i]<4 || (i>=N && (j&1)!==parity))continue;
    const k=heights[i]>>2, x=j%SIDE;
    counts[i]=k;
    next[i]-=4*k;
    if(x)next[i-1]+=k;
    if(x<SIDE-1)next[i+1]+=k;
    if(j>=SIDE)next[i-SIDE]+=k;
    if(j<N-SIDE)next[i+SIDE]+=k;
  }
  return {next,counts};
}

async function graph(runtime){
  const nodes=[];
  const op=(name,args)=>{
    const id=nodes.length;
    nodes.push({id,op:name,...args});
    return id;
  };
  const input=data=>op('input',{shape:[data.length],data});
  const read=(a,b)=>op('index_select',{a,b,axis:0});
  const hood=[];
  for(let i=0;i<SINK;i++){
    const j=i%N, x=j%SIDE;
    hood.push(x?i-1:SINK,x<SIDE-1?i+1:SINK,j>=SIDE?i-SIDE:SINK,j<N-SIDE?i+SIDE:SINK);
  }
  hood.push(SINK,SINK,SINK,SINK);
  const masks=[0,1].map(parity=>Float32Array.from({length:SIZE},(_,i)=>
    i<N || (i<SINK && ((i-N)&1)===parity) ? 1:0));
  // No cell can exceed the injected mass plus all the initial background.
  const quotient=input(Array.from({length:4096+2*N+1},(_,h)=>Math.floor(h/4)));
  const state=op('input',{shape:[SIZE]}), mask=op('input',{shape:[SIZE]});
  const counts=op('mul',{a:read(quotient,state),b:mask});
  const incoming=op('sum',{a:op('reshape',{a:read(counts,input(hood)),shape:[SIZE,4]}),axis:1});
  const left=op('sub',{a:state,b:op('mul',{a:counts,b:input([4])})});
  const next=op('add',{a:left,b:incoming});
  const session=await runtime.prepare({version:4,nodes,outputs:[{name:'next',id:next},{name:'counts',id:counts}]});
  return {
    async run(heights,parity){
      const {outputs}=await session.run({inputs:{[state]:heights,[mask]:masks[parity]}});
      return {next:outputs.next.data,counts:outputs.counts.data};
    },
    dispose(){session.dispose()}
  };
}

function arm(){
  return {cells:null,odometer:new Uint32Array(N),active:0,settled:null,topples:0,lost:0};
}
function update(a,offset,tick,mass,heights,counts){
  a.cells=heights.subarray(offset,offset+N);
  a.active=0;
  let sum=0;
  for(let j=0;j<N;j++){
    const h=a.cells[j];
    sum+=h;
    if(h>=4)a.active++;
    if(counts){
      const k=counts[offset+j];
      a.odometer[j]+=k;
      a.topples+=k;
    }
  }
  a.lost=mass-sum;
  if(a.active===0 && a.settled===null)a.settled=tick;
}

export async function pile(runtime=null){
  const backend=runtime?await graph(runtime):null;
  let heights, generation=0;
  const m={reset,step,dispose,size:SIDE};
  function reset({layout='patch',grains=2048,base=0}={}){
    heights=deposit(layout,grains,base);
    generation++;
    Object.assign(m,{tick:0,mass:N*base+grains,layout,grains,base,parallel:arm(),checker:arm()});
    updateBoth();
  }
  function updateBoth(counts){
    update(m.parallel,0,m.tick,m.mass,heights,counts);
    update(m.checker,N,m.tick,m.mass,heights,counts);
    m.diff=0;
    for(let j=0;j<N;j++)if(heights[j]!==heights[N+j])m.diff++;
    m.done=m.parallel.active===0 && m.checker.active===0;
  }
  async function step(){
    if(m.done)return;
    const current=generation, parity=m.tick&1;
    const {next,counts}=backend?await backend.run(heights,parity):portable(heights,parity);
    if(current!==generation)return;
    heights=next;
    m.tick++;
    updateBoth(counts);
  }
  function dispose(){generation++;backend?.dispose()}
  reset();
  return m;
}
