// One renderer for the real-time graphs, SoftN guests and PNG thumbnails.
const night=[5,12,36], blank=[15,31,64], mint=[97,252,221], lilac=[195,155,255];
const amber=[255,198,82], red=[255,100,133];
function raster(w,h){
  const data=new Uint8ClampedArray(w*h*4);
  function rect(x,y,dx,dy,c){
    for(let j=0;j<dy;j++){
      let k=4*((j+y)*w+x);
      for(let i=0;i<dx;i++){
        data[k++]=c[0];data[k++]=c[1];data[k++]=c[2];data[k++]=255;
      }
    }
  }
  rect(0,0,w,h,night);
  return {rect,image:[w,h,data]};
}

export function inkPixels(left,right){
  const {rect,image}=raster(144,72);
  for(let side=0;side<2;side++){
    const field=side?right:left;
    const edge=side?[147,98,237]:[27,189,180];
    for(let i=0;i<4096;i++){
      const x=i%64,y=i>>6;
      let c=blank;
      if(field[i]){
        // Slightly lighten the interior. Shading never enters the rule.
        const interior=field[(i+4032)%4096]&&field[(i+64)%4096]&&
          field[y*64+((x+63)%64)]&&field[y*64+((x+1)%64)];
        c=interior?(side?lilac:mint):edge;
      }
      rect(x+4+72*side,y+4,1,1,c);
    }
  }
  return image;
}

const grains=[blank,[46,87,201],mint,amber,red];
const glow=[blank,[28,50,123],[55,84,212],[40,153,246],mint,[239,255,249]];
export function pilePixels(m,view='height'){
  const {rect,image}=raster(146,74);
  const arms=[m.parallel,m.checker];
  let max=1;
  if(view==='work'){
    for(const a of arms)for(const n of a.odometer)max=Math.max(n,max);
  }
  for(let side=0;side<2;side++){
    const a=arms[side];
    for(let i=0;i<a.cells.length;i++){
      const k=a.cells[i];
      let c=grains[Math.min(k,4)];
      if(view==='diff')c=k===arms[1-side].cells[i]?blank:k>arms[1-side].cells[i]?amber:lilac;
      if(view==='work')c=glow[Math.ceil(5*Math.sqrt(a.odometer[i]/max))];
      rect(4+side*72+2*(i%m.size),4+2*Math.floor(i/m.size),2,2,c);
    }
  }
  return image;
}

export function jamPixels(m,view='motion'){
  const {rect,image}=raster(208,119);
  const occupied=[37,64,125];
  const shade=(row,i)=>{
    if(view==='gaps')return row[i]?occupied:mint;
    if(!row[i])return blank;
    return row[(i+1)%100]?red:mint;
  };
  // Top band is the current road, with site zero just after the right edge.
  rect(4,2,200,1,[65,81,120]);rect(4,10,200,1,[65,81,120]);
  for(let j=0;j<100;j++){
    rect(4+2*j,4,2,5,j===m.trail[m.tick]?amber:shade(m.row,j));
  }
  for(let t=0;t<=100;t++){
    if(t>m.tick){
      if(t%10===0)rect(4,15+t,200,1,[14,26,55]);
      continue;
    }
    const row=m.history[t];
    for(let j=0;j<100;j++)rect(4+2*j,15+t,2,1,j===m.trail[t]?amber:shade(row,j));
  }
  rect(0,14+m.tick,3,3,lilac);
  rect(205,14+m.tick,3,3,lilac);
  return image;
}
