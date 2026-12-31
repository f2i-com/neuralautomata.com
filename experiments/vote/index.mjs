import {five,three} from './weights.mjs';

export const SIDE=36,SIZE=SIDE*SIDE,STEPS=64;

function pattern(shape,side,seed){
  const n=side*side;
  const a=new Uint8Array(SIZE);
  if(shape==='scatter'){
    a.fill(1,0,n);
    // Fixed-count shuffle. The two arms always share this initial state.
    for(let i=SIZE-1;i>0;i--){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const j=Math.floor((i+1)*seed/4294967296);
      const t=a[i];a[i]=a[j];a[j]=t;
    }
    return a;
  }
  const width=shape==='square'?side:SIDE;
  const rows=n/width,x0=(SIDE-width)/2,y0=Math.floor((SIDE-rows)/2);
  for(let y=y0;y<y0+rows;y++){
    a.fill(1,y*SIDE+x0,y*SIDE+x0+width);
  }
  if(shape==='cut'){
    // Open a single gap but retain every displaced error. Keep the new
    // cap to the west of the gap so the cut column remains entirely empty.
    const slit=SIDE/2;
    for(let j=0;j<rows;j++){
      a[(y0+j)*SIDE+slit]=0;
      a[(y0-1)*SIDE+slit-rows+j]=1;
    }
  }
  return a;
}

function portable(a,neuron){
  const {w,bias}=neuron,next=new Uint8Array(SIZE);
  for(let i=0;i<SIZE;i++){
    const x=i%SIDE;
    const e=x===SIDE-1?i+1-SIDE:i+1;
    let z=bias+w[0]*a[i]+w[1]*a[(i+SIZE-SIDE)%SIZE]+w[2]*a[e];
    if(w.length===5){
      const west=x===0?i-1+SIDE:i-1;
      z+=w[3]*a[(i+SIDE)%SIZE]+w[4]*a[west];
    }
    next[i]=Number(z>0);
  }
  return next;
}

async function graph(runtime){
  const nodes=[];
  function op(name,params){
    const id=nodes.length;
    nodes.push({id,op:name,...params});
    return id;
  }
  const constant=(shape,data)=>op('input',{shape,data});
  function arm({w,bias}){
    const taps=[[0,0],[0,-1],[1,0],[0,1],[-1,0]].slice(0,w.length);
    const indices=[];
    for(let y=0;y<SIDE;y++)for(let x=0;x<SIDE;x++){
      for(const [dx,dy] of taps){
        indices.push(((y+dy+SIDE)%SIDE)*SIDE+(x+dx+SIDE)%SIDE);
      }
    }
    const input=op('input',{shape:[SIZE]});
    const neighbours=op('index_select',{a:input,b:constant([indices.length],indices),axis:0});
    const x=op('reshape',{a:neighbours,shape:[SIZE,w.length]});
    const dot=op('matmul',{a:x,b:constant([w.length,1],w)});
    const output=op('gt',{a:dot,b:constant([1],[-bias])});
    return {input,output};
  }
  const left=arm(five),right=arm(three);
  const session=await runtime.prepare({version:4,nodes,outputs:[
    {name:'five',id:left.output},{name:'threeVotes',id:right.output}
  ]});
  return {
    async run(a,b){
      const {outputs}=await session.run({inputs:{
        [left.input]:new Float32Array(a),[right.input]:new Float32Array(b)
      }});
      return [new Uint8Array(outputs.five.data),new Uint8Array(outputs.threeVotes.data)];
    },
    dispose(){session.dispose()}
  };
}

function measure(arm,next,tick){
  let errors=0,changed=0;
  for(let i=0;i<SIZE;i++){
    changed+=next[i]^arm.cells[i];
    errors+=next[i];
  }
  arm.cells=next;
  arm.errors=errors;
  arm.changed=changed;
  if(errors===0&&arm.cleared===null)arm.cleared=tick;
}

export async function vote(runtime=null){
  const backend=runtime?await graph(runtime):null;
  const m={size:SIDE,reset,step,dispose};
  let revision=0;
  function reset({shape='square',side=18,seed=1}={}){
    if(!['square','band','cut','scatter'].includes(shape))throw new RangeError('Unsupported shape');
    if(![12,18,24].includes(side))throw new RangeError('Choose a side of 12, 18 or 24');
    if(!Number.isInteger(seed)||seed<1||seed>0xffffffff)throw new RangeError('Use a positive 32-bit seed');
    const start=pattern(shape,side,seed);
    const arm=()=>({cells:start.slice(),errors:side*side,changed:0,cleared:null});
    revision++;
    Object.assign(m,{shape,side,seed,start,tick:0,initial:side*side,five:arm(),three:arm()});
  }
  async function step(){
    if(m.tick>=STEPS)return;
    if(m.tick>0&&!m.five.changed&&!m.three.changed){m.tick++;return}
    const prev=m.tick,token=revision;
    const a=m.five.cells,b=m.three.cells;
    const [na,nb]=backend?await backend.run(a,b):[portable(a,five),portable(b,three)];
    if(token!==revision||m.tick!==prev)return;
    m.tick++;
    measure(m.five,na,m.tick);
    measure(m.three,nb,m.tick);
  }
  function dispose(){revision++;backend?.dispose()}
  reset();
  return m;
}
