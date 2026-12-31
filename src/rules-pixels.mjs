import {raster} from './neighbour-pixels.mjs';
const slate=[18,35,67],rule=[44,65,104],mint=[86,234,202],gold=[255,183,82],violet=[151,132,255];
export function stamps(m){
  const {box,pixels}=raster(360,178);
  box(179,7,1,164,slate);
  for(let i=0;i<49;i++)box(24+(i%7)*19,23+Math.floor(i/7)*19,17,17,m.stamp[i]?mint:slate);
  box(189,8,162,162,[12,24,52]);
  for(let i=0;i<m.cells.length;i++){
    if(m.cells[i])box(189+(i%m.size)*2,8+Math.floor(i/m.size)*2,2,2,m.exact?mint:[188,166,255]);
  }
  for(const t of m.targets){
    const x=181+t.x*2,y=t.y*2,c=t.match?[54,152,149]:[213,153,78];
    // Four corners are annotations only. Leave neighbouring stamp pixels intact.
    for(const a of [0,1])for(const b of [0,1]){
      box(x+13*a,y+17*b,5,1,c);
      box(x+17*a,y+13*b,1,5,c);
    }
  }
  return pixels;
}
const ramp=[[103,238,215],[70,175,255],[117,112,255],[207,125,250],[255,124,136],[255,204,87]];
function colour(n,size){
  const t=(n-1)/(size-1)*(ramp.length-1),i=Math.min(ramp.length-2,Math.floor(t));
  return ramp[i].map((v,j)=>Math.round(v+(ramp[i+1][j]-v)*(t-i)));
}
export function bars(m){
  const {box,pixels}=raster(560,276);
  const width=256/m.size,colours=Array.from({length:m.size},(_,i)=>colour(i+1,m.size));
  for(let y=0;y<=4;y++)box(12,10+64*y,256,1,rule);
  for(let i=0;i<m.size;i++){
    const n=m.row[i],h=n*width;
    box(12+i*width,266-h,width-1,h,colours[n-1]);
  }
  box(292,8,256,260,slate);
  const dy=256/Math.max(m.size,m.tick);
  for(let t=0;t<=m.tick;t++){
    const y=8+Math.round(t*dy);
    for(let i=0;i<m.size;i++){
      box(292+i*width,y,width,t===m.tick?4:8+Math.round((t+1)*dy)-y,colours[m.history[t][i]-1]);
    }
  }
  if(m.mode==='cut')for(const x of [139,419])box(x,7,2,262,[255,255,255]);
  return pixels;
}
const cycle=[mint,gold,violet];
export function waves(m){
  const {box,pixels}=raster(280,140);
  for(let i=0;i<m.cells.length;i++){
    const x=6+2*(i%m.size),y=6+2*Math.floor(i/m.size);
    box(x,y,2,2,cycle[m.initial[i]]);
    box(x+140,y,2,2,cycle[m.cells[i]]);
  }
  return pixels;
}
