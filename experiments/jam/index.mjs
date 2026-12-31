import {net} from './weights.mjs';

export const N=100, STEPS=100;
const width=net.b.length;

// Put a packed group across the seam so we can watch a car near the
// front join and leave the queue. Any non-empty setup begins at site 0
// except a shuffled start, where we track the first occupied site.
function setup(cars,start,seed){
  const row=new Uint8Array(N);
  if(start==='even'){
    for(let j=0;j<cars;j++)row[Math.floor(j*N/cars)]=1;
  }else if(start==='packed'){
    for(let j=0;j<cars;j++)row[(j+N-Math.floor(2*cars/3))%N]=1;
  }else{
    row.fill(1,0,cars);
    for(let i=N-1;i>0;i--){
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      const k=Math.floor((i+1)*seed/4294967296);
      const old=row[k];
      row[k]=row[i];
      row[i]=old;
    }
  }
  return row;
}

export function logit(left,self,right){
  const {w,b,v,bias}=net;
  let score=bias;
  for(let j=0;j<width;j++){
    score+=v[j]*Math.tanh(b[j]+w[j]*left+w[j+width]*self+w[j+width*2]*right);
  }
  return score;
}

function portable(row){
  const next=new Uint8Array(N);
  for(let j=0;j<N;j++){
    next[j]=Number(logit(row[(j+N-1)%N],row[j],row[(j+1)%N])>0);
  }
  return next;
}

async function graph(runtime){
  const nodes=[];
  function op(name,args){
    const id=nodes.length;
    nodes.push({id,op:name,...args});
    return id;
  }
  const weights=(shape,data)=>op('input',{shape,data});
  const index=Array.from({length:3*N},(_,i)=>(Math.floor(i/3)+(i%3)+N-1)%N);
  const row=op('input',{shape:[N]});
  const gather=op('index_select',{a:row,b:weights([3*N],index),axis:0});
  const x=op('reshape',{a:gather,shape:[N,3]});
  function layer(a,input,output,w,b){
    const z=op('matmul',{a,b:weights([input,output],w)});
    return op('add',{a:z,b:weights([output],b)});
  }
  const h=op('tanh',{a:layer(x,3,width,net.w,net.b)});
  const score=layer(h,width,1,net.v,[net.bias]);
  const next=op('gt',{a:score,b:weights([1],[0])});
  const session=await runtime.prepare({version:4,nodes,outputs:[{name:'next',id:next}]});
  return {
    async run(state){
      const {outputs}=await session.run({inputs:{[row]:new Float32Array(state)}});
      return new Uint8Array(outputs.next.data);
    },
    dispose(){session.dispose()}
  };
}

// Count the moves *enabled* in the displayed row, before its next update.
// The probe car is a passive annotation and never enters the learned rule.
function observe(m,row,probe){
  let moving=0;
  for(let j=0;j<N;j++)if(row[j]&&!row[(j+1)%N])moving++;
  m.tick=m.history.length;
  m.row=row;
  m.moving=moving;
  m.stopped=m.cars-moving;
  m.flow=moving/N;
  m.speed=moving/m.cars;
  if(m.flow===m.peak && m.settled===null)m.settled=m.tick;
  m.history.push(row);
  m.flows.push(m.flow);
  m.trail.push(probe);
}

export async function jam(runtime=null){
  const engine=runtime?await graph(runtime):{run:portable,dispose(){}};
  const m={reset,step,dispose(){revision++;engine.dispose()}};
  let revision=0;
  function reset({cars=65,start='packed',seed=1}={}){
    if(!Number.isInteger(cars)||cars<1||cars>=N)throw new RangeError('Choose 1 to 99 cars');
    if(!['packed','even','random'].includes(start))throw new RangeError('Choose packed, even or random');
    if(!Number.isSafeInteger(seed)||seed<1)throw new RangeError('Use a positive integer seed');
    const row=setup(cars,start,seed);
    revision++;
    Object.assign(m,{cars,start,seed,history:[],flows:[],trail:[],settled:null,
      peak:Math.min(cars,N-cars)/N});
    observe(m,row,row.indexOf(1));
  }
  async function step(){
    if(m.tick>=STEPS)return;
    const token=revision,row=m.row,probe=m.trail[m.tick],ahead=(probe+1)%N;
    const next=await engine.run(row);
    if(token===revision && row===m.row)observe(m,next,row[ahead]?probe:ahead);
  }
  reset();
  return m;
}
