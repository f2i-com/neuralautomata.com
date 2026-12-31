// Small shared drawing and computation helpers for the portable studies.
export const night=[5,12,36],slate=[22,40,76],white=[236,246,255],mint=[85,236,206],
  gold=[255,191,88],rose=[254,106,142],violet=[170,143,255],blue=[88,167,255];
export function rng(seed){
  let state=Number(seed)>>>0;
  return ()=>{
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return state/4294967296;
  };
}
export function raster(w,h){
  const data=new Uint8ClampedArray(w*h*4);
  function box(x,y,width,height,c){
    x=Math.round(x);y=Math.round(y);
    const x2=Math.min(w,x+Math.round(width)),y2=Math.min(h,y+Math.round(height));
    x=Math.max(0,x);y=Math.max(0,y);
    for(let i=y;i<y2;i++){
      let p=(i*w+x)*4;
      for(let j=x;j<x2;j++){
        data[p++]=c[0];data[p++]=c[1];data[p++]=c[2];data[p++]=255;
      }
    }
  }
  function dot(x,y,r,c){
    for(let i=-Math.floor(r);i<=Math.floor(r);i++){
      const half=Math.floor(Math.sqrt(r*r-i*i));
      box(x-half,y+i,half*2+1,1,c);
    }
  }
  function line(x,y,u,v,c){
    const dx=u-x,dy=v-y,n=Math.ceil(Math.max(Math.abs(dx),Math.abs(dy)))||1;
    for(let i=0;i<=n;i++)box(x+i*dx/n,y+i*dy/n,1,1,c);
  }
  box(0,0,w,h,night);
  return {box,dot,line,pixels:[w,h,data]};
}

// Apply one shared affine map at each site. The graph is prepared once.
export async function dense(runtime,rows,inputs,weights,bias,activation='linear'){
  const width=bias.length;
  if(!width||weights.length!==width*inputs)throw Error('Inconsistent layer dimensions');
  if(!['linear','relu','tanh'].includes(activation))throw Error('Unknown activation');
  const w=Float32Array.from(weights),b=Float32Array.from(bias);
  if(!runtime){
    const f=Math.fround;
    return {async run(x){
      if(x.length!==rows*inputs)throw Error('Invalid input length');
      const out=new Float32Array(rows*width);
      for(let r=0;r<rows;r++)for(let j=0;j<width;j++){
        let s=0;
        for(let k=0;k<inputs;k++)s=f(s+f(f(x[r*inputs+k])*w[k*width+j]));
        s=f(s+b[j]);
        out[r*width+j]=activation==='tanh'?Math.tanh(s):activation==='relu'?Math.max(0,s):s;
      }
      return out;
    },dispose(){}};
  }
  const nodes=[
    {id:0,op:'input',shape:[rows,inputs]},
    {id:1,op:'input',shape:[inputs,width],data:w},
    {id:2,op:'matmul',a:0,b:1},
    {id:3,op:'input',shape:[width],data:b},
    {id:4,op:'add',a:2,b:3}
  ];
  if(activation!=='linear')nodes.push({id:5,op:activation,a:4});
  const session=await runtime.prepare({version:4,nodes,outputs:[{name:'y',id:nodes.length-1}]});
  return {async run(x){
    const {outputs}=await session.run({inputs:{0:x}});
    return new Float32Array(outputs.y.data);
  },dispose(){session.dispose()}};
}
