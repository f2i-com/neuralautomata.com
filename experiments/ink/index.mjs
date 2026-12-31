// The exact threshold at each site compares occupancy in two concentric
// regions. Multiplying by 2,100 keeps all intermediate totals integral.
export const SIDE=64, SIZE=SIDE*SIDE;
const MASK=SIDE-1, LAST=SIZE-1;

function noise(seed){
  let x=seed>>>0;
  const a=new Uint8Array(SIZE);
  for(let i=0;i<SIZE;i++){
    x=(x+0x6d2b79f5)>>>0;
    let v=Math.imul(x^(x>>>15),x|1);
    v^=v+Math.imul(v^(v>>>7),v|61);
    a[i]=(v^(v>>>14))>>>31;
  }
  return a;
}

async function graph(runtime){
  const nodes=[];
  function op(name,attr){
    const id=nodes.length;
    nodes.push({id,op:name,...attr});
    return id;
  }
  const disk=[],ring=[];
  for(let y=-5;y<=5;y++)for(let x=-5;x<=5;x++){
    const d=x*x+y*y;
    if(d<=25)(d<=5?disk:ring).push([x,y]);
  }
  const taps=disk.concat(ring);
  const weights=taps.map((_,i)=>i<disk.length?100:-35);
  const flat=weights.map(w=>w<0?0:w);
  const ids=new Float32Array(SIZE*taps.length);
  let n=0;
  for(let y=0;y<SIDE;y++)for(let x=0;x<SIDE;x++){
    for(const [dx,dy] of taps)ids[n++]=((x+dx)&MASK)+SIDE*((y+dy)&MASK);
  }
  const cells=op('input',{shape:[SIZE]});
  const indices=op('input',{shape:[ids.length],data:ids});
  const kernel=op('input',{shape:[taps.length,1]});
  const offset=op('input',{shape:[1]});
  const zero=op('input',{shape:[1],data:[0]});
  const gather=op('index_select',{a:cells,b:indices,axis:0});
  const patches=op('reshape',{a:gather,shape:[SIZE,taps.length]});
  const sums=op('matmul',{a:patches,b:kernel});
  const score=op('add',{a:op('reshape',{a:sums,shape:[SIZE]}),b:offset});
  const positive=op('gt',{a:score,b:zero});
  const tie=op('eq',{a:score,b:zero});
  const next=op('where',{c:tie,a:cells,b:positive});
  const session=await runtime.prepare({version:4,nodes,outputs:[{name:'next',id:next}]});
  return {
    async run(a,bias,inhibit){
      const {outputs}=await session.run({inputs:{
        [cells]:new Float32Array(a),[kernel]:inhibit?weights:flat,[offset]:[21*bias-(inhibit?0:1050)]
      }});
      return new Uint8Array(outputs.next.data);
    },
    dispose(){session.dispose()}
  };
}

// Reuse horizontal sums across neighbouring disks in the portable VM.
function portable(){
  const row=()=>new Uint8Array(SIZE);
  const r1=row(),r2=row(),r3=row(),r4=row(),r5=row();
  return {
    run(a,bias,inhibit){
      const b=row(),offset=21*bias;
      for(let j=0;j<SIZE;j+=SIDE)for(let x=0;x<SIDE;x++){
        const i=j+x;
        r1[i]=a[i]+a[j+((x-1)&MASK)]+a[j+((x+1)&MASK)];
        r2[i]=r1[i]+a[j+((x-2)&MASK)]+a[j+((x+2)&MASK)];
        if(!inhibit)continue;
        r3[i]=r2[i]+a[j+((x-3)&MASK)]+a[j+((x+3)&MASK)];
        r4[i]=r3[i]+a[j+((x-4)&MASK)]+a[j+((x+4)&MASK)];
        r5[i]=r4[i]+a[j+((x-5)&MASK)]+a[j+((x+5)&MASK)];
      }
      for(let i=0;i<SIZE;i++){
        const near=r2[i]+r2[(i-SIDE)&LAST]+r2[(i+SIDE)&LAST]
          +r1[(i-2*SIDE)&LAST]+r1[(i+2*SIDE)&LAST];
        const far=inhibit?r5[i]+r4[(i-SIDE)&LAST]+r4[(i+SIDE)&LAST]
          +r4[(i-2*SIDE)&LAST]+r4[(i+2*SIDE)&LAST]+r4[(i-3*SIDE)&LAST]+r4[(i+3*SIDE)&LAST]
          +r3[(i-4*SIDE)&LAST]+r3[(i+4*SIDE)&LAST]+a[(i-5*SIDE)&LAST]+a[(i+5*SIDE)&LAST]-near:30;
        const score=100*near-35*far+offset;
        b[i]=score===0?a[i]:+(score>0);
      }
      return b;
    },
    dispose(){}
  };
}

function edges(a){
  let count=0;
  for(let i=0;i<SIZE;i++){
    count+=a[i]^a[(i+SIDE)&LAST];
    count+=a[i]^a[(i&~MASK)+((i+1)&MASK)];
  }
  return count;
}

// Flood fill crosses both seams, but cannot jump a diagonal gap.
function components(a){
  const todo=a.slice(),stack=new Uint16Array(SIZE);
  let found=0,n=0;
  function visit(i){
    if(todo[i]){
      todo[i]=0;
      stack[n++]=i;
    }
  }
  for(let i=0;i<SIZE;i++){
    if(!todo[i])continue;
    found++;
    visit(i);
    while(n){
      const v=stack[--n], row=v&~MASK;
      visit((v-SIDE)&LAST);
      visit((v+SIDE)&LAST);
      visit(row+((v+1)&MASK));
      visit(row+((v-1)&MASK));
    }
  }
  return found;
}

export async function ink(runtime=null){
  const backend=runtime?await graph(runtime):portable();
  let state;
  function reset({seed=1,bias=0,inhibit=true}={}){
    if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw new RangeError('Use a 32-bit unsigned seed');
    if(!Number.isInteger(bias)||Math.abs(bias)>20)throw new RangeError('Use an integer bias from −20 to 20');
    const start=noise(seed);
    let count=0;
    for(let i=0;i<SIZE;i++)count+=start[i];
    state={start,cells:start.slice(),seed,bias,inhibit,tick:0,changed:0,count,fixed:false};
  }
  async function step(){
    const prior=state;
    if(prior.fixed){prior.tick++;return}
    const cells=await backend.run(prior.cells,prior.bias,prior.inhibit);
    if(prior!==state)return;
    let count=0,changed=0;
    for(let i=0;i<SIZE;i++){
      count+=cells[i];
      changed+=cells[i]^prior.cells[i];
    }
    state={...prior,cells,tick:prior.tick+1,count,changed,fixed:changed===0,islands:undefined,edges:undefined};
  }
  reset();
  return {
    reset,step,dispose(){state=null;backend.dispose()},
    get tick(){return state.tick},get seed(){return state.seed},
    get bias(){return state.bias},get inhibit(){return state.inhibit},
    get cells(){return state.cells},get start(){return state.start},
    get count(){return state.count},get changed(){return state.changed},
    get coverage(){return state.count/SIZE},
    get edges(){return state.edges??=edges(state.cells)},
    get islands(){return state.islands??=components(state.cells)}
  };
}
