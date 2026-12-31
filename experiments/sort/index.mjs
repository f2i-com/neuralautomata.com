import {centred,raw} from './weights.mjs';

export const SIZES=[16,32,64], STEPS=64;
const WIDTH=64;

function initial(size,start,seed){
  const row=Uint8Array.from({length:size},(_,i)=>i+1);
  if(start==='reverse')row.reverse();
  if(start==='near'){
    row.copyWithin(0,1);
    row[size-1]=1;
  }
  if(start==='shuffle'){
    for(let j=size-1;j>0;j--){
      seed=(seed+0x6d2b79f5)>>>0;
      let s=Math.imul(seed^(seed>>>15),seed|1);
      s^=s+Math.imul(s^(s>>>7),s|61);
      const k=Math.floor(((s^(s>>>14))>>>0)*(j+1)/4294967296);
      const t=row[j];
      row[j]=row[k];
      row[k]=t;
    }
  }
  return row;
}

// The scheduler chooses pairs without reading their values. A closed or
// missing link means the site reads itself twice. There is no wraparound.
function layout(size,cut,parity){
  const pairs=new Float32Array(WIDTH*2),other=new Float32Array(WIDTH);
  for(let i=0;i<WIDTH;i++){
    let j=i+(((i+parity)&1)?-1:1);
    if(i>=size||j<0||j>=size||(cut&&Math.max(i,j)===size/2))j=i;
    pairs[2*i]=Math.min(i,j);
    pairs[2*i+1]=Math.max(i,j);
    other[i]=j;
  }
  return {pairs,other};
}

export function score(left,right,input){
  const mean=input==='centred'?(left+right)*0.5:0;
  const net=input==='centred'?centred:raw;
  return (left-mean)*net.w[0]+(right-mean)*net.w[1]+net.bias;
}

function portable(row,{pairs,other},input){
  const next=new Uint8Array(row.length);
  for(let i=0;i<row.length;i++){
    const z=score(row[pairs[2*i]],row[pairs[2*i+1]],input);
    next[i]=z>0?row[other[i]]:row[i];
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
  const source=shape=>op('input',{shape});
  const state=source([WIDTH]), pair=source([WIDTH*2]), other=source([WIDTH]);
  const coords=source([2,2]),weights=source([2,1]),bias=source([1]);
  const read=b=>op('index_select',{a:state,b,axis:0});
  const data=op('reshape',{a:read(pair),shape:[WIDTH,2]});
  const shifted=op('matmul',{a:data,b:coords});
  const dot=op('matmul',{a:shifted,b:weights});
  const logits=op('add',{a:op('reshape',{a:dot,shape:[WIDTH]}),b:bias});
  const change=op('gt',{a:logits,b:op('input',{shape:[1],data:[0]})});
  const next=op('where',{c:change,a:read(other),b:state});
  const session=await runtime.prepare({version:4,nodes,outputs:[{name:'next',id:next}]});
  return {
    async run(row,map,input){
      // Centre each pair by its own mean, or leave the coordinates intact.
      const relative=input==='centred',net=relative?centred:raw;
      const x=new Float32Array(WIDTH);
      x.set(row);
      const {outputs}=await session.run({inputs:{
        [state]:x,[pair]:map.pairs,[other]:map.other,
        [coords]:relative?[0.5,-0.5,-0.5,0.5]:[1,0,0,1],
        [weights]:net.w,[bias]:[net.bias]
      }});
      return new Uint8Array(outputs.next.data.subarray(0,row.length));
    },
    dispose(){session.dispose()}
  };
}

// Read-only diagnostics. The local update never receives these counts.
function observe(m,row){
  let inversions=0,correct=0,changed=0;
  for(let i=0;i<m.size;i++){
    if(row[i]===i+1)correct++;
    if(m.history.length&&m.row[i]!==row[i])changed++;
    for(let j=0;j<i;j++)if(row[j]>row[i])inversions++;
  }
  m.tick=m.history.length;
  m.row=row;
  m.history.push(row);
  if(!m.tick)m.initial=inversions;
  m.moved=changed/2;
  m.swaps+=m.moved;
  m.correct=correct;
  m.inversions=inversions;
  if(!inversions&&m.sorted===null)m.sorted=m.tick;
}

export async function sort(runtime=null){
  const engine=runtime?await graph(runtime):{run:portable,dispose(){}};
  const m={step,reset,dispose(){revision++;engine.dispose()}};
  let maps,revision=0;
  function reset({size=32,start='shuffle',seed=1,mode='alternate',input='centred'}={}){
    if(!SIZES.includes(size))throw new RangeError('Choose 16, 32 or 64 numbers');
    if(!['shuffle','reverse','near'].includes(start))throw new RangeError('Unknown starting order');
    if(!['alternate','fixed','cut'].includes(mode))throw new RangeError('Unknown schedule');
    if(!['centred','raw'].includes(input))throw new RangeError('Unknown comparator');
    if(!Number.isInteger(seed)||seed<1||seed>0xffffffff)throw new RangeError('Choose a positive 32-bit seed');
    maps=[0,1].map(t=>layout(size,mode==='cut',t));
    revision++;
    Object.assign(m,{size,start,seed,mode,input,history:[],swaps:0,sorted:null});
    observe(m,initial(size,start,seed));
  }
  async function step(){
    if(m.tick>=STEPS)return;
    const token=revision,row=m.row;
    const next=await engine.run(row,maps[m.mode==='fixed'?0:m.tick&1],m.input);
    if(token===revision&&m.row===row)observe(m,next);
  }
  reset();
  return m;
}
