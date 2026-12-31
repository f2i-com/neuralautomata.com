// A synchronous three-colour cyclic automaton on a square with periodic edges.
export const SIDE=64, SIZE=SIDE*SIDE, STEPS=96;
export const STARTS=['pinwheel','random','pair'], THRESHOLDS=[2,3,4];
const mask=SIDE-1;

function startGrid(start,seed){
  const cells=new Uint8Array(SIZE);
  for(let i=0;i<SIZE;i++){
    if(start==='pinwheel'){
      // Three straight-edged sectors meeting between four central cells.
      const x=(i%SIDE)-(SIDE-1)/2,y=Math.floor(i/SIDE)-(SIDE-1)/2;
      cells[i]=Math.floor((Math.atan2(y,x)+Math.PI)*3/(2*Math.PI));
    }else{
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      const c=Math.floor(seed*3/4294967296);
      cells[i]=start==='pair'&&c===2?0:c;
    }
  }
  return cells;
}

function neighbours(){
  const ids=new Float32Array(SIZE*8);
  let p=0;
  for(let y=0;y<SIDE;y++)for(let x=0;x<SIDE;x++){
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      if(dx||dy)ids[p++]=((y+dy)&mask)*SIDE+((x+dx)&mask);
    }
  }
  return ids;
}

function portable(){
  const ids=neighbours();
  return {
    run(cells,threshold){
      const next=new Uint8Array(SIZE);
      for(let i=0;i<SIZE;i++){
        const target=(cells[i]+1)%3;
        let count=0;
        for(let j=i*8;j<(i+1)*8;j++)count+=cells[ids[j]]===target;
        next[i]=count>=threshold?target:cells[i];
      }
      return next;
    },
    dispose(){}
  };
}

async function graph(runtime){
  const nodes=[];
  function op(name,args){
    const id=nodes.length;
    nodes.push({id,op:name,...args});
    return id;
  }
  const cells=op('input',{shape:[SIZE]});
  const limit=op('input',{shape:[1]});
  const cycle=op('input',{shape:[3],data:[1,2,0]});
  const ids=op('input',{shape:[SIZE*8],data:neighbours()});
  const target=op('index_select',{a:cycle,b:cells,axis:0});
  const near=op('index_select',{a:cells,b:ids,axis:0});
  const matrix=op('reshape',{a:near,shape:[SIZE,8]});
  const column=op('reshape',{a:target,shape:[SIZE,1]});
  const votes=op('eq',{a:matrix,b:column});
  const count=op('sum',{a:votes,axis:1});
  const change=op('gt',{a:count,b:limit});
  const next=op('where',{c:change,a:target,b:cells});
  const session=await runtime.prepare({version:4,nodes,outputs:[{name:'next',id:next}]});
  return {
    async run(row,threshold){
      const inputs={[cells]:new Float32Array(row),[limit]:[threshold-1]};
      const {outputs}=await session.run({inputs});
      return new Uint8Array(outputs.next.data);
    },
    dispose(){session.dispose()}
  };
}

function observe(m,cells){
  let edges=0,changed=0,moved=0;
  const prev=m.cells;
  const counts=[0,0,0];
  for(let i=0;i<SIZE;i++){
    const c=cells[i];
    counts[c]++;
    if(prev[i]!==c)changed++;
    // Each orthogonal edge is counted exactly once. Whole-board colour
    // rotations preserve these edges, even when every cell changes.
    const e=(i&~mask)+((i+1)&mask), s=(i+SIDE)%SIZE;
    const right=c!==cells[e],down=c!==cells[s];
    edges+=right+down;
    if(right!==(prev[i]!==prev[e]))moved++;
    if(down!==(prev[i]!==prev[s]))moved++;
  }
  if(m.tick>0&&changed===0&&m.stopped===null)m.stopped=m.tick;
  Object.assign(m,{cells,counts,changed,edges,moved});
}

export async function chase(runtime=null){
  const engine=runtime?await graph(runtime):portable();
  let revision=0;
  const m={size:SIDE,reset,step,dispose(){revision++;engine.dispose()}};
  function reset({start='pinwheel',threshold=3,seed=1}={}){
    if(!STARTS.includes(start))throw new RangeError('Choose pinwheel, random or pair');
    if(!THRESHOLDS.includes(threshold))throw new RangeError('Choose 2, 3 or 4 neighbours');
    if(!Number.isInteger(seed)||seed<1||seed>32)throw new RangeError('Use starting grid 1–32');
    revision++;
    const initial=startGrid(start,seed);
    Object.assign(m,{initial,cells:initial,start,threshold,seed,tick:0,stopped:null});
    observe(m,initial.slice());
  }
  async function step(){
    if(m.tick>=STEPS)return;
    if(m.stopped!==null){m.tick++;return}
    const prior=m.cells,token=revision;
    const cells=await engine.run(prior,m.threshold);
    if(token===revision&&prior===m.cells){
      m.tick++;
      observe(m,cells);
    }
  }
  reset();
  return m;
}
