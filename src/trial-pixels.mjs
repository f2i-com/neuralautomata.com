// Shared, deterministic frame renderers. The same inputs drive the web, the
// portable SoftN packages and the build-time gallery previews.
const navy=[5,12,36], mint=[100,250,218], amber=[255,191,86];
const identity=[mint,[255,135,188],[97,177,255],amber];
function raster(w,h){
  const data=new Uint8ClampedArray(w*h*4);
  function pixel(x,y,c){
    const k=4*(x+y*w);
    data[k]=c[0]; data[k+1]=c[1]; data[k+2]=c[2]; data[k+3]=255;
  }
  function rect(x,y,width,height,c){
    for(let j=y;j<y+height;j++)for(let i=x;i<x+width;i++)pixel(i,j,c);
  }
  rect(0,0,w,h,navy);
  return {pixel,rect,image:[w,h,data]};
}

export function tiles(m,glyph){
  const {image,pixel,rect}=raster(172,78);
  for(let side=0;side<2;side++){
    for(let q=0;q<4;q++){
      const x=3+98*side+35*(q%2), y=6+35*(q>>1);
      const value=side?m.answers[q]:m.cues[q];
      const ink=identity[m.cues.indexOf(value)]||[207,202,255];
      rect(x,y,31,31,[13,26,57]);
      const bits=glyph(value);
      for(let i=0;i<81;i++)if(bits[i])rect(x+2+3*(i%9),y+2+3*Math.floor(i/9),3,3,ink);
      if(side)rect(x+9,y+31,13,1,value===m.cues[q]?mint:[255,108,129]);
    }
  }
  for(let q=0;q<4;q++){
    for(let bit=0;bit<8;bit++){
      const on=(m.slots[q]>>(7-bit))&1;
      rect(74+3*bit,27+7*q,2,4,on?[170,192,255]:[39,54,94]);
    }
  }
  for(let i=0;i<6;i++){
    pixel(83+i,15+i,[126,149,207]);
    pixel(83+i,25-i,[126,149,207]);
  }
  return image;
}

export function flowers(m,showMasks){
  const image=new Uint8ClampedArray(135*65*4);
  for(let y=0;y<65;y++)for(let x=65;x<70;x++){
    const i=(y*135+x)*4;
    image[i]=5; image[i+1]=12; image[i+2]=36; image[i+3]=255;
  }
  for(let side=0;side<2;side++){
    const arm=side?m.random:m.outside;
    const frame=arm.frame();
    for(let k=0;k<4225;k++){
      const x=k%65,y=Math.floor(k/65),i=(y*135+x+side*70)*4;
      const frozen=showMasks && m.holding && arm.mask[k];
      for(let c=0;c<3;c++){
        const v=frame[k*4+c];
        image[i+c]=frozen ? .65*v+.35*([79,166,229][c]) : v;
      }
      image[i+3]=255;
    }
  }
  return [135,65,image];
}

// A time map encodes first arrival. Never give an unreached site time zero.
const ocean=[[45,51,126],[69,55,208],[62,110,255],[18,194,222],[89,253,210]];
const lag=[[32,58,122],[87,76,188],[189,77,182],[242,119,126],[255,201,97]];
function sample(palette,t){
  const s=Math.min(3.9999,4*Math.max(0,t)), i=Math.floor(s);
  return palette[i].map((value,j)=>Math.round(value+(s-i)*(palette[i+1][j]-value)));
}
const times=Array.from({length:181},(_,i)=>sample(ocean,i/135));
const delays=Array.from({length:181},(_,i)=>sample(lag,i/50));
export function routes(m,mode,trace){
  const w=81,h=51;
  const {image,pixel}=raster(w,h);
  for(let i=0;i<w*h;i++){
    if(m.walls[i])continue;
    let fill=[20,32,67];
    if(mode==='lag'){
      if(m.wave[i]>=0&&m.bfs[i]>=0)fill=delays[Math.min(180,Math.max(m.wave[i]-m.bfs[i],0))];
      else if(m.bfs[i]>=0)fill=[89,54,96];
    }else{
      const v=m[mode][i];
      if(v>=0)fill=v===m.tick ? [239,255,245] : times[Math.min(v,180)];
      if(mode==='wave'&&(m.cells[i]===1||m.cells[i]===2))fill=[173,255,244];
    }
    pixel(i%w,Math.floor(i/w),fill);
  }
  if(trace){
    for(let j=0;j<m.path.length;j+=2){
      const p=m.path[j];
      pixel(p%w,Math.floor(p/w),[251,251,255]);
    }
  }
  for(const p of [m.source,m.goal]){
    const x=p%w,y=Math.floor(p/w);
    for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
      if(Math.abs(dx)+Math.abs(dy)<=2)pixel(x+dx,y+dy,Math.abs(dx)+Math.abs(dy)===2?navy:p===m.source?[255,255,255]:amber);
    }
  }
  return image;
}
