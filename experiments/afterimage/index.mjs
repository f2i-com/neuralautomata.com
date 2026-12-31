import weights from './rule.json' with {type:'json'};

export const N=64;
const area=N*N;
const near=Array.from({length:area},(_,k)=>[
  k%N ? k-1:-1, k%N<N-1 ? k+1:-1, k>=N ? k-N:-1, k<area-N ? k+N:-1
]);
export function stamp(name='moth'){
  const pixels=new Int8Array(area).fill(-1);
  for(let i=0;i<area;i++){
    const u=i%N-31.5, x=Math.abs(u), y=(i>>6)-31.5;
    let ink=false;
    if(name==='moth'){
      const a=x*.82-y*.57,b=x*.57+y*.82;
      const top=((a-18)/17)**2+((b+1)/10)**2;
      const bot=((x-12)/11)**2+((y-10-.52*(x-12))/13)**2;
      const eye=Math.hypot(x-18,y+12), spot=Math.hypot(x-14,y-13);
      ink=(top<1 && !(eye<5 && eye>2) && !(top>.67 && top<.8))
        || (bot<1 && !(spot>1.6 && spot<4) && !(bot>.61 && bot<.75))
        || (x<2 && Math.abs(y)<15) || (y<-9 && y>-22 && Math.abs(x-.09*(y+10)**2)<.85);
    }else if(name==='orbit'){
      const r=Math.hypot(u,y),ring=Math.hypot(u*.94-y*.34,(u*.34+y*.94)*3.65);
      ink=(r<17 && Math.abs(y+u*.34-3)>1.25) || (ring>26 && ring<32)
        || Math.hypot(u+17,y+18)<3 || Math.hypot(u-20,y-16)<4;
    }else if(name==='lace'){
      const rad=Math.hypot(x,y),theta=Math.atan2(y,x);
      ink=rad<29 && Math.cos(rad*1.6+3*Math.sin(theta*6))>.1;
    }
    if(ink)pixels[i]=1;
  }
  return pixels;
}

export function randomMask(seed,rate=.35){
  let s=seed>>>0;
  return Uint8Array.from({length:area},()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)<rate);
}
export function disc(x,y,r){
  return Uint8Array.from({length:area},(_,i)=>(i%N-x)**2+((i>>6)-y)**2<=r*r);
}
export const all=new Uint8Array(area).fill(1);

// Network approximates a specified priority rule. Keep an exact comparator in the tests.
export async function localRule(runtime,count){
  const nodes=[];
  function node(op,props){
    const id=nodes.length;
    nodes.push({id,op,...props});
    return id;
  }
  const param=(shape,key)=>node('input',{shape,data:weights[key]});
  const x=node('input',{shape:[count,3]});
  function linear(a,m,n,key){
    const b=param([n,m],key+'.weight');
    const product=node('matmul',{a,b,transposed:true});
    return node('add',{a:product,b:param([n],key+'.bias')});
  }
  const h=node('relu',{a:linear(x,3,16,'0')});
  const id=linear(h,16,1,'2');
  const session=await runtime.prepare({version:4,nodes,outputs:[{name:'value',id}]});
  return {
    async run(features){
      const {outputs}=await session.run({inputs:{[x]:features}});
      return Int8Array.from(outputs.value.data,v=>v>.5 ? 1 : v<-.5 ? -1 : 0);
    },
    dispose:()=>session.dispose()
  };
}

// Each site stores its own sign and the four signs last seen at adjacent sites.
// Read copies back from the opposite channel of each neighbour, one tick later.
export async function afterimage(runtime){
  const rule=await localRule(runtime,area*2);
  const visible=new Int8Array(area*2), memory=new Int8Array(area*8);
  const features=new Float32Array(area*6), nextMemory=new Int8Array(area*8);
  let original, echoes, tick;
  function reset(image=stamp(),keepCopies=true){
    original=image.slice();
    echoes=keepCopies;
    tick=0;
    for(let side=0;side<2;side++){
      visible.set(image,side*area);
      for(let i=0;i<area;i++)for(let j=0;j<4;j++)
        memory[(i+side*area)*4+j]=echoes ? image[near[i][j]]||0 : 0;
    }
  }
  function erase(mask,deep=true){
    for(let k=0;k<visible.length;k++)if(mask[k%area]){
      visible[k]=0;
      if(deep)memory.fill(0,4*k,4*k+4);
    }
  }
  async function step(){
    for(let k=0;k<visible.length;k++){
      const i=k%area, offset=k-i;
      let echo=0, neighbours=0;
      for(let j=0;j<4;j++){
        const index=near[i][j];
        if(index<0)continue;
        const p=index+offset;
        echo+=memory[p*4+(j^1)];
        neighbours+=visible[p];
        nextMemory[k*4+j]=echoes ? visible[p] : 0;
      }
      features[3*k]=visible[k];
      features[3*k+1]=echo;
      features[3*k+2]=neighbours;
    }
    visible.set(await rule.run(features));
    memory.set(nextMemory);
    // The comparison side receives one eighth of the original on each step.
    for(let i=0;i<area;i++)if(((i%N+3*(i>>6))&7)===(tick&7))visible[area+i]=original[i];
    tick++;
  }
  function score(side){
    let union=0,match=0;
    for(let i=0;i<area;i++){
      const a=original[i]>0, b=visible[i+side*area]>0;
      if(a||b)union++;
      if(a&&b)match++;
    }
    return union ? match/union : 1;
  }
  reset();
  return {reset,step,erase,score,visible,dispose:()=>rule.dispose()};
}
