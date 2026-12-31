const night=[5,12,36],dark=[17,34,66],mint=[95,242,212],gold=[255,194,85],rose=[255,102,139],purple=[180,150,255];
export function raster(w,h){
  const data=new Uint8ClampedArray(w*h*4);
  function box(x,y,dx,dy,c){
    for(let j=0;j<dy;j++){
      let i=((y+j)*w+x)*4;
      for(let k=0;k<dx;k++){
        data[i++]=c[0];data[i++]=c[1];data[i++]=c[2];data[i++]=255;
      }
    }
  }
  box(0,0,w,h,night);
  return {box,pixels:[w,h,data]};
}
const ice=[[235,252,255],[184,244,255],[123,226,255],[75,199,255],[78,174,252],[102,147,251],[125,122,255],[163,144,254]];
export function crystals(a,b,diff=false){
  const {box,pixels}=raster(356,158);
  const mid=(a.size-1)/2;
  for(let i=0;i<a.cells.length;i++){
    if(!a.cells[i]&&!b.cells[i])continue;
    const r=Math.floor(i/a.size)-mid,q=i%a.size-mid;
    // Rows are staggered by exactly one half-cell. Round the two boundaries
    // independently so a filled hexagon has neither cracks nor overlaps.
    const x=88+2*q+r,y=78+Math.round(r*Math.sqrt(3)),h=78+Math.round((r+1)*Math.sqrt(3))-y;
    const split=diff&&a.cells[i]!==b.cells[i];
    if(a.cells[i])box(x,y,2,h,split?gold:ice[Math.floor(a.born[i]*7/40)]);
    if(b.cells[i])box(x+178,y,2,h,split?gold:ice[Math.floor(b.born[i]*7/40)]);
  }
  return pixels;
}

export function ballots(m){
  const {box,pixels}=raster(160,80);
  for(let i=0;i<m.start.length;i++){
    const x=4+2*(i%m.size),y=4+2*Math.floor(i/m.size);
    const blank=m.start[i]?mint:dark;
    box(x,y,2,2,m.five.cells[i]?rose:blank);
    box(x+80,y,2,2,m.three.cells[i]?rose:blank);
  }
  return pixels;
}

const phases=[mint,purple,gold,[98,165,255]];
export function lights(m){
  const {box,pixels}=raster(276,132);
  for(let i=0;i<m.cells.length;i++){
    const x=9+10*(i%12),y=8+10*Math.floor(i/12);
    // Relative phase keeps the colours still once the clocks agree.
    const c=phases[(m.cells[i]-m.tick)&3];
    box(x+1,y,5,7,c);box(x,y+1,7,5,c);box(x+2,y+2,2,2,[229,251,255]);
  }
  if(m.mode==='wall'||m.mode==='gate'){
    box(66,5,2,62,[230,240,255]);
    box(66,m.mode==='wall'?67:76,2,m.mode==='wall'?60:51,[230,240,255]);
  }
  const x=t=>144+Math.round(125*t/160),y=v=>120-Math.round(v*108);
  box(142,10,130,112,dark);
  for(let j=0;j<5;j++)box(142,y(j/4),130,1,[40,64,111]);
  const base=y(m.history[0]);
  for(let i=144;i<270;i+=5)box(i,base,2,1,purple);
  for(let i=1;i<=m.tick;i++){
    const u=y(m.history[i-1]),v=y(m.history[i]);
    box(x(i),Math.min(u,v),1,Math.abs(u-v)+1,mint);
  }
  box(x(m.tick)-2,y(m.agreement)-2,5,5,gold);
  return pixels;
}
