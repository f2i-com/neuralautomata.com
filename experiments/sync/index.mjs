// Four-state firefly automaton. An oscillator ahead of a blinking
// neighbour waits one step. Other oscillators advance together.
export const SIDE=12, SIZE=SIDE*SIDE, STEPS=160;
export const MODES=['grid','gate','wall','off'];
const MID=SIDE/2;

function initial(seed){
  let s=seed;
  const a=new Uint8Array(SIZE);
  for(let i=0;i<SIZE;i++){
    s=(s+0x6d2b79f5)>>>0;
    let v=Math.imul(s^(s>>>15),s|1);
    v^=v+Math.imul(v^(v>>>7),v|61);
    a[i]=(v^(v>>>14))>>>30;
  }
  return a;
}

function neighbours(mode){
  // A missing neighbour reads the site itself. No site is both
  // blinking (phase 1) and eligible to pause (phase 2 or 3).
  const ids=new Float32Array(4*SIZE);
  for(let i=0;i<SIZE;i++){
    const x=i%SIDE,y=Math.floor(i/SIDE), on=mode!=='off';
    const open=mode==='grid'||(mode==='gate'&&y===MID);
    ids[4*i]=on&&x>0&&(open||x!==MID)?i-1:i;
    ids[4*i+1]=on&&x<SIDE-1&&(open||x!==MID-1)?i+1:i;
    ids[4*i+2]=on&&y>0?i-SIDE:i;
    ids[4*i+3]=on&&y<SIDE-1?i+SIDE:i;
  }
  return ids;
}

function portable(cells,ids){
  const next=new Uint8Array(SIZE);
  for(let i=0;i<SIZE;i++){
    const a=cells[i],j=4*i;
    const wait=a>1&&(cells[ids[j]]===1||cells[ids[j+1]]===1||
      cells[ids[j+2]]===1||cells[ids[j+3]]===1);
    next[i]=wait?a:(a+1)&3;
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
  const cells=op('input',{shape:[SIZE]});
  const ids=op('input',{shape:[4*SIZE]});
  const zero=op('input',{shape:[1],data:[0]});
  const one=op('input',{shape:[1],data:[1]});
  const clock=op('input',{shape:[4],data:[1,2,3,0]});
  const blinking=op('eq',{a:cells,b:one});
  const links=op('index_select',{a:blinking,b:ids,axis:0});
  const matrix=op('reshape',{a:links,shape:[SIZE,4]});
  const count=op('sum',{a:matrix,axis:1});
  const signal=op('gt',{a:count,b:zero});
  const ahead=op('gt',{a:cells,b:one});
  const wait=op('mul',{a:ahead,b:signal});
  const advance=op('index_select',{a:clock,b:cells,axis:0});
  const next=op('where',{c:wait,a:cells,b:advance});
  const session=await runtime.prepare({version:4,nodes,outputs:[{name:'next',id:next}]});
  return {
    async run(row,links){
      const inputs={[cells]:new Float32Array(row),[ids]:links};
      const {outputs}=await session.run({inputs});
      return new Uint8Array(outputs.next.data);
    },
    dispose(){session.dispose()}
  };
}

function observe(m,cells){
  const counts=[0,0,0,0];
  let paused=0;
  for(let i=0;i<SIZE;i++){
    counts[cells[i]]++;
    if(m.cells&&m.cells[i]===cells[i])paused++;
  }
  m.cells=cells;
  m.counts=counts;
  m.paused=paused;
  m.tick=m.history.length;
  m.largest=Math.max(...counts);
  m.agreement=m.largest/SIZE;
  m.history.push(m.agreement);
  if(m.locked===null&&m.largest===SIZE)m.locked=m.tick;
}

export async function sync(runtime=null){
  const engine=runtime?await graph(runtime):{run:portable,dispose(){}};
  const m={size:SIDE,step,reset,dispose(){revision++;engine.dispose()}};
  let ids,revision=0;
  function reset({seed=1,mode='grid'}={}){
    if(!Number.isInteger(seed)||seed<1||seed>0xffffffff)throw new RangeError('Use a positive 32-bit seed');
    if(!MODES.includes(mode))throw new RangeError('Choose grid, gate, wall or off');
    revision++;
    ids=neighbours(mode);
    Object.assign(m,{seed,mode,history:[],cells:null,locked:null});
    observe(m,initial(seed));
  }
  async function step(){
    if(m.tick>=STEPS)return;
    const previous=m.cells,token=revision;
    const next=await engine.run(previous,ids);
    if(token===revision&&previous===m.cells)observe(m,next);
  }
  reset();
  return m;
}
