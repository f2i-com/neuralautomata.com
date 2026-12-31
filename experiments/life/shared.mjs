import {night,slate} from '../studio.mjs';

export const seeds=['seed','Starting set',Array.from({length:8},(_,i)=>[String(i+1),'Set '+(i+1)])];
export const percent=x=>Math.round(100*x)+'%';
export const shade=(c,k)=>night.map((n,i)=>n+(c[i]-n)*k);
export function shuffle(n,random){
  const a=Array.from({length:n},(_,i)=>i);
  for(let i=n-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [a[i],a[j]]=[a[j],a[i]];
  }
  return a;
}

export function trace(g,x,y,w,h,values,limit,colour,max){
  const point=i=>[x+i*w/limit,y+h-values[i]*h/max];
  for(let i=1;i<values.length;i++)g.line(...point(i-1),...point(i),colour);
  if(values.length)g.dot(...point(values.length-1),1.5,colour);
}
export function axes(g,x,y,w,h){
  for(const f of [0,.5,1])g.box(x,y+f*h,w,1,slate);
  for(const f of [0,.25,.5,.75,1])g.box(x+f*w,y,1,h,slate);
}

// Each graph transforms a set of flat or shaped arrays in a single update.
export async function kernel(runtime,shapes,build,portable){
  if(!runtime)return {run:portable,dispose(){}};
  const nodes=[];
  function op(name,args){
    const id=nodes.length;
    nodes.push({id,op:name,...args});
    return id;
  }
  const inputs=shapes.map(shape=>op('input',{shape}));
  const id=build(op,...inputs);
  const session=await runtime.prepare({version:4,nodes,outputs:[{id,name:'next'}]});
  return {async run(...values){
    const {outputs}=await session.run({inputs:Object.fromEntries(values.map((v,i)=>[i,v]))});
    return new Float32Array(outputs.next.data);
  },dispose(){session.dispose()}};
}

// A reset replaces the entire state so an outstanding computation can only
// finish its old board. All five demos accept the same string control values.
export function model(study,engine,initial,advance){
  let current,inFlight;
  const m={reset(options={}){
    const opts={};
    for(const [key,,choices] of study.controls){
      const v=options[key]??choices[0][0];
      if(!choices.some(([s])=>s===v))throw new RangeError('Invalid '+key);
      opts[key]=v;
    }
    current={...opts,tick:0,...initial(opts)};
    Object.assign(m,current);
  },async step(){
    const state=current;
    if(!state||state.tick>=study.jumps.at(-1)||inFlight===state)return;
    inFlight=state;
    try{
      await advance(state,engine);
      if(state===current){state.tick++;Object.assign(m,state)}
    }finally{if(inFlight===state)inFlight=null}
  },dispose(){current=null;engine.dispose()}};
  m.reset();
  return m;
}
