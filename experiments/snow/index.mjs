import {net} from './weights.mjs';

export const SIZE=85, STEPS=40;
const R=42, N=SIZE*SIZE, CENTRE=R*SIZE+R;
const directions=[[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]];
const neighbours=new Uint16Array(6*N);
const rotation=new Uint16Array(N);
function index(q,r){
  // Site zero is guaranteed empty. At t <= 40 even the offset seed
  // cannot reach the outer frame, so no virtual-neighbour value is read.
  if(Math.abs(q)>R||Math.abs(r)>R)return 0;
  return CENTRE+q+r*SIZE;
}
for(let i=0;i<N;i++){
  const q=i%SIZE-R,r=Math.floor(i/SIZE)-R;
  for(let j=0;j<6;j++){
    const [a,b]=directions[j];
    neighbours[6*i+j]=index(q+a,r+b);
  }
  rotation[i]=index(-r,q+r);
}

export function logit(rule,count){
  const {w,b}=net,{v,bias}=net[rule];
  let y=bias;
  for(let j=0;j<w.length;j++)y+=v[j]*Math.tanh((count-3)*w[j]+b[j]);
  return y;
}

// The input has just seven possible values. Evaluating the learned
// classifier for each once gives the exact same decisions at every site.
function portable(){
  const labels={};
  for(const rule of ['lace','star','solid']){
    labels[rule]=Uint8Array.from({length:7},(_,k)=>Number(logit(rule,k)>0));
  }
  return {
    run(cells,rule){
      const out=cells.slice(),table=labels[rule];
      for(let i=0;i<N;i++){
        if(cells[i])continue;
        let n=0;
        for(let j=i*6;j<i*6+6;j++)n+=cells[neighbours[j]];
        out[i]=table[n];
      }
      return out;
    },
    dispose(){}
  };
}

async function graph(runtime){
  const nodes=[];
  function op(name,params){
    const id=nodes.length;
    nodes.push({id,op:name,...params});
    return id;
  }
  const fixed=(shape,data)=>op('input',{shape,data});
  const gather=(a,b)=>op('index_select',{a,b,axis:0});
  const cells=op('input',{shape:[N]});
  const hood=gather(cells,fixed([neighbours.length],Float32Array.from(neighbours)));
  const counts=op('sum',{a:op('reshape',{a:hood,shape:[N,6]}),axis:1});
  const h=net.w.length;
  const x=op('reshape',{a:op('sub',{a:counts,b:fixed([1],[3])}),shape:[N,1]});
  const projected=op('matmul',{a:x,b:fixed([1,h],net.w)});
  const hidden=op('tanh',{a:op('add',{a:projected,b:fixed([h],net.b)})});
  const head=op('input',{shape:[h,1]}),bias=op('input',{shape:[1]});
  const scores=op('add',{a:op('matmul',{a:hidden,b:head}),b:bias});
  const labels=op('gt',{a:op('reshape',{a:scores,shape:[N]}),b:fixed([1],[0])});
  const next=op('where',{c:cells,a:cells,b:labels});
  const session=await runtime.prepare({version:4,nodes,outputs:[{name:'cells',id:next}]});
  return {
    async run(state,rule){
      const inputs={[cells]:new Float32Array(state),[head]:net[rule].v,[bias]:[net[rule].bias]};
      const {outputs}=await session.run({inputs});
      return Uint8Array.from(outputs.cells.data);
    },
    dispose(){session.dispose()}
  };
}

export async function snow(runtime=null){
  const engine=runtime?await graph(runtime):portable();
  const m={size:SIZE,reset,step,dispose(){revision++;engine.dispose()}};
  let revision=0;
  function reset({rule='lace',extra=false}={}){
    if(!['lace','star','solid'].includes(rule))throw new RangeError('Unknown attachment rule');
    if(typeof extra!=='boolean')throw new TypeError('Extra seed is a boolean');
    revision++;
    const cells=new Uint8Array(N);
    cells[CENTRE]=1;
    if(extra)cells[CENTRE+1]=1;
    const born=new Int16Array(N).fill(-1);
    born[CENTRE]=0;
    if(extra)born[CENTRE+1]=0;
    Object.assign(m,{rule,extra,tick:0,cells,born,added:0,count:extra?2:1,
      edges:extra?10:6,mismatch:extra?1:0,symmetry:extra?0.5:1});
  }
  async function step(){
    if(m.tick>=STEPS)return;
    const state=m.cells,token=revision;
    const cells=await engine.run(state,m.rule);
    if(token!==revision||m.cells!==state)return;
    let added=0,edges=0,mismatch=0;
    const tick=m.tick+1;
    for(let i=0;i<N;i++){
      if(!cells[i])continue;
      if(!state[i]){m.born[i]=tick;added++}
      if(!cells[rotation[i]])mismatch++;
      for(let j=i*6;j<i*6+6;j++)edges+=1-cells[neighbours[j]];
    }
    const count=m.count+added;
    Object.assign(m,{tick,cells,added,count,edges,mismatch,symmetry:(count-mismatch)/count});
  }
  reset();
  return m;
}
