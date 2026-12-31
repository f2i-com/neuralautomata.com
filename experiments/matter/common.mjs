import {dense,raster,night,slate,mint,rose,blue,gold,white,violet} from '../studio.mjs';

// Prepare one ZIPP graph per layer. The portable path uses the same row order.
export async function network(runtime,rows,layers,activation='tanh'){
  const ops=[];
  try{
    for(const [w,b] of layers){
      ops.push(await dense(runtime,rows,w.length/b.length,w,b,ops.length+1===layers.length?'linear':activation));
    }
    return {async run(x){
      for(const op of ops)x=await op.run(x);
      return x;
    },dispose(){for(const op of ops)op.dispose()}};
  }catch(e){for(const op of ops)op.dispose();throw e}
}

export const mix=(a,b,t)=>a.map((v,i)=>Math.round(v+(b[i]-v)*t));
export const palette=[night,mint,blue,violet,gold,rose,white,slate];
export const pct=(a,b)=>100*a/b===100?'100%':(100*a/b).toFixed(1)+'%';

export function pair(n,scale,draw){
  const width=n*scale,gap=8,h=width+2*gap;
  const art=raster(h*2,h);
  for(let side=0;side<2;side++){
    const left=h*side+gap;
    art.box(left-1,gap-1,width+2,width+2,slate);
    art.box(left,gap,width,width,night);
    draw(art,left,gap,side);
  }
  return art.pixels;
}

export function twinGrids(n,scale,left,right,colour){
  return pair(n,scale,(art,x,y,side)=>{
    const arr=side?right:left;
    for(let i=0;i<n*n;i++){
      const c=colour(arr[i],i,side);
      if(c)art.box(x+(i%n)*scale,y+Math.floor(i/n)*scale,scale,scale,c);
    }
  });
}
