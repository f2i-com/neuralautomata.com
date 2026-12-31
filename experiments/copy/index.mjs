import {net} from './weights.mjs';

export const SIZE=81, STAMP=7, STEPS=32;
const R=40, N=SIZE*SIZE;
const shapes={
  heart:[
    '.##.##.',
    '#######',
    '#######',
    '#######',
    '.#####.',
    '..###..',
    '...#...'
  ],
  boat:[
    '...#...',
    '..##...',
    '.###.#.',
    '####.##',
    '...#...',
    '#######',
    '.#####.'
  ],
  rocket:[
    '...#...',
    '..###..',
    '..#.#..',
    '..###..',
    '.#####.',
    '.#...#.',
    '...#...'
  ]
};

export function stampFor(design='heart'){
  if(!Object.hasOwn(shapes,design))throw new RangeError('Choose heart, boat or rocket');
  return Uint8Array.from(shapes[design].join(''),c=>Number(c==='#'));
}

export function logit(count){
  let result=net.bias;
  for(let j=0;j<net.w.length;j++)result+=net.v[j]*Math.tanh(net.w[j]*(count-4)+net.b[j]);
  return result;
}

// Every active site remains within 3 + 32 sites of the centre. Thus the
// outer frame stays empty and index 0 supplies a zero just beyond it.
const dirs=[[0,-1],[1,0],[0,1],[-1,0],[-1,-1],[1,-1],[1,1],[-1,1]];
const ids=new Float32Array(N*8);
for(let i=0;i<N;i++)for(let j=0;j<8;j++){
  const x=i%SIZE+dirs[j][0],y=Math.floor(i/SIZE)+dirs[j][1];
  if(x>=0&&y>=0&&x<SIZE&&y<SIZE)ids[8*i+j]=y*SIZE+x;
}

async function graph(runtime){
  const nodes=[];
  function op(name,params){
    const id=nodes.length;
    nodes.push({id,op:name,...params});
    return id;
  }
  const fixed=(shape,data)=>op('input',{shape,data});
  const mul=(a,b)=>op('matmul',{a,b});
  const cells=op('input',{shape:[N]});
  const mask=op('input',{shape:[8,1]});
  const flat=op('index_select',{a:cells,b:fixed([N*8],ids),axis:0});
  const count=mul(op('reshape',{a:flat,shape:[N,8]}),mask);
  const x=op('sub',{a:count,b:fixed([1],[4])});
  const h=net.w.length;
  const layer=op('add',{a:mul(x,fixed([1,h],net.w)),b:fixed([h],net.b)});
  const scores=op('add',{a:mul(op('tanh',{a:layer}),fixed([h,1],net.v)),b:fixed([1],[net.bias])});
  const next=op('gt',{a:scores,b:fixed([1],[0])});
  const session=await runtime.prepare({version:4,nodes,outputs:[{name:'next',id:next}]});
  const masks={4:[1,1,1,1,0,0,0,0],8:[1,1,1,1,1,1,1,1]};
  return {
    async run(a,n){
      const {outputs}=await session.run({inputs:{[cells]:new Float32Array(a),[mask]:masks[n]}});
      return new Uint8Array(outputs.next.data);
    },
    dispose(){session.dispose()}
  };
}

// The portable player can evaluate every possible neural decision once.
function portable(){
  const table=Uint8Array.from({length:9},(_,i)=>Number(logit(i)>0));
  return {
    run(a,n){
      const b=new Uint8Array(N);
      for(let i=0;i<N;i++){
        let count=0;
        for(let j=i*8;j<i*8+n;j++)count+=a[ids[j]];
        b[i]=table[count];
      }
      return b;
    },
    dispose(){}
  };
}

function anchor(x,y){return (y-3)*SIZE+x-3}

// Compare whole translated 7 × 7 windows, including the unlit pixels.
// From step 7 onwards the tested windows cannot overlap. Count every
// disagreement elsewhere on the board as well, including the old centre.
function measure(m){
  let count=0;
  for(let i=0;i<N;i++)count+=m.cells[i];
  m.count=count;
  m.ready=m.tick>=STAMP&&m.ink>0;
  if(!m.ready)return;
  let copies=0,overlap=0;
  const targets=[];
  for(let j=0;j<m.neighbours;j++){
    const x=R+dirs[j][0]*m.tick, y=R+dirs[j][1]*m.tick;
    const k=anchor(x,y);
    let match=true;
    for(let v=0;v<STAMP;v++)for(let u=0;u<STAMP;u++){
      const a=m.cells[k+v*SIZE+u],b=m.stamp[v*STAMP+u];
      if(a!==b)match=false;
      if(a&&b)overlap++;
    }
    if(match)copies++;
    targets.push({x,y,match});
  }
  const difference=count+m.neighbours*m.ink-2*overlap;
  Object.assign(m,{targets,copies,difference,exact:difference===0});
}

export async function copy(runtime=null){
  const backend=runtime?await graph(runtime):portable();
  const m={size:SIZE,reset,step,dispose(){revision++;backend.dispose()}};
  let revision=0;
  function reset({design='heart',neighbours=8,stamp=null}={}){
    if(neighbours!=='4'&&neighbours!=='8'&&neighbours!==4&&neighbours!==8)throw new RangeError('Choose 4 or 8 neighbours');
    if(stamp==null)stamp=stampFor(design);
    else{
      if(stamp.length!==STAMP*STAMP||Array.from(stamp).some(v=>v!==0&&v!==1))throw new RangeError('Use 49 binary cells');
      stamp=Uint8Array.from(stamp);
      design='custom';
    }
    const cells=new Uint8Array(N);
    for(let i=0;i<STAMP;i++)cells.set(stamp.subarray(i*STAMP,(i+1)*STAMP),anchor(R,R)+SIZE*i);
    revision++;
    Object.assign(m,{design,neighbours:Number(neighbours),cells,stamp,ink:stamp.reduce((a,b)=>a+b,0),
      tick:0,targets:[],copies:null,difference:null,exact:false});
    measure(m);
  }
  async function step(){
    if(m.tick>=STEPS)return;
    const token=revision,prev=m.cells;
    const next=await backend.run(prev,m.neighbours);
    if(token!==revision||prev!==m.cells)return;
    m.cells=next;
    m.tick++;
    measure(m);
  }
  reset();
  return m;
}
