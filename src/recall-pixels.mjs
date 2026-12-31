import {raster,night,slate,gold,rose} from '../experiments/studio.mjs';
import * as original from '../experiments/recall/weights.mjs';
import * as updated from '../experiments/phrasing/weights.mjs';

import * as dialogue from '../experiments/conversation/weights.mjs';
import * as discourse from '../experiments/discourse/weights.mjs';

const hues={
  red:[255,77,91],blue:[68,151,255],green:[72,233,140],amber:[255,179,47],
  pink:[255,123,211],teal:[57,230,219],gold:[255,227,81],purple:[180,118,255],
  white:[239,249,255],orange:[255,126,55],grey:[151,168,192],black:[172,185,216]
};
const dictionaries=[updated,original,discourse,dialogue].map(({vocab,weights})=>vocab.map((word,t)=>{
  const vector=weights.emb.slice(t*48,t*48+48);
  const norm=Math.hypot(...vector)||1;
  return {word,t,norm,unit:Float32Array.from(vector,v=>v/norm)};
}));

// With a fixed cell vector the largest projection onto a unit embedding
// also gives the largest cosine similarity. Scale the indicator relative
// to the corresponding full embedding. This diagnostic cannot affect a read.
function signal(cells,start,letters){
  let peak=0,winner=null;
  for(const entry of letters){
    let dot=0;
    for(let k=0;k<48;k++)dot+=cells[start+k]*entry.unit[k];
    if(dot>peak){peak=dot;winner=entry}
  }
  if(!winner)return {power:0};
  return {word:winner.word,t:winner.t,power:Math.min(1,peak/winner.norm)};
}

const blend=(a,b,t)=>a.map((v,i)=>Math.round(v+(b[i]-v)*t));
const edge=[42,66,107],dark=[12,25,54],steel=[92,124,169],tint=[34,37,57];

export function picture(cells,mask,bank=-1,old=false,lex=null){
  const {pixels,box,line,dot}=raster(576,288);
  function bevel(x,y,w,h,c){
    box(x-w+2,y-h,2*w-3,2*h+1,c);
    box(x-w+1,y-h+1,2*w-1,2*h-1,c);
    box(x-w,y-h+2,2*w+1,2*h-3,c);
  }
  for(let b=0;b<16;b++){
    const x=33+34*b,selected=b===bank;
    const wire=selected?gold:edge;
    if(selected){
      bevel(x,144,16,125,gold);
      bevel(x,144,14,123,tint);
      for(let i=0;i<8;i++)box(x-7+i,6+i,15-2*i,1,gold);
    }
    for(let r=0;r<5;r++){
      const y=56+44*r,i=r*16+b;
      if(!mask?.[i]){
        if(r===0)box(x-1,26,3,y-26,wire);
        if(r===4)box(x-1,y,3,263-y,wire);
        if(r<4&&!mask?.[i+16]){
          box(x-1,y,3,44,wire);
          for(let q=0;q<2;q++){
            line(x-4,y+20+q,x,y+24+q,wire);
            line(x+4,y+20+q,x,y+24+q,wire);
          }
        }
      }
    }
    dot(x,27,4,wire);
    dot(x,261,4,wire);
    for(let r=0;r<5;r++){
      const i=r*16+b,y=56+44*r;
      if(mask?.[i]){
        bevel(x,y,12,14,[109,45,77]);
        bevel(x,y,11,13,[45,21,48]);
        for(let q=-1;q<=1;q++){
          line(x-6+q,y-6,x+6+q,y+6,rose);
          line(x+6+q,y-6,x-6+q,y+6,rose);
        }
        continue;
      }
      const {word,power}=signal(cells,i*48,dictionaries[lex?2:old?1:0]);
      const span=lex?.values[discourse.vocab.indexOf(word)-20];
      const hue=span&&Object.hasOwn(hues,span)?hues[span]:hues[word];
      if(!hue){
        bevel(x,y,12,14,power?edge:slate);
        bevel(x,y,11,13,dark);
        const n=Math.round(power*7);
        box(x-n-1,y-1,n*2+3,3,blend(edge,steel,power));
        continue;
      }
      const light=blend(slate,hue,.35+.65*power);
      bevel(x,y,12,14,blend(edge,light,.65));
      bevel(x,y,11,13,blend(night,light,.23));
      for(let j=0;j<5;j++){
        const on=Math.max(0,Math.min(1,power*5-j));
        const color=blend(dark,light,on);
        box(x-8,y+7-j*4,17,3,color);
        if(word==='black')box(x-6,y+8-j*4,13,1,[0,0,0]);
      }
    }
  }
  return pixels;
}

// Eight topic routes × eight people. Each tile has the five cells of
// a single route, youngest on the left. Labels have no effect on retrieval.
const values=dictionaries[3].filter(e=>e.t>=20&&e.t<32||e.t>=88&&e.t<140);
const palette=Object.values(hues);
export function conversationPicture(cells,mask,bank=-1,lex){
  const {pixels,box,line}=raster(576,288);
  box(0,0,576,288,night);
  for(let i=0;i<64;i++){
    const x=12+i%8*70,y=10+Math.floor(i/8)*34;
    const active=i===bank;
    const highlight=bank>=0&&(i%8===bank%8||Math.floor(i/8)===Math.floor(bank/8));
    const outline=active?gold:highlight?[61,99,158]:[28,48,84];
    box(x+3,y,56,28,outline);box(x,y+3,62,22,outline);
    box(x+1,y+1,60,26,outline);
    box(x+2,y+2,58,24,active?[45,45,57]:dark);
    for(let k=0;k<5;k++){
      const j=i+64*k,u=x+6+k*10;
      if(mask[j]){
        line(u,y+10,u+8,y+18,rose);line(u+8,y+10,u,y+18,rose);
        continue;
      }
      const {t,power}=signal(cells,j*48,values);
      const id=t<32?t-20:t-76;
      const word=lex.values[id];
      const colour=word&&Object.hasOwn(hues,word)?hues[word]:palette[id%palette.length];
      const h=Math.max(2,Math.round(18*power));
      box(u,y+5,8,18,[21,37,66]);
      box(u,y+23-h,8,h,power>.08?blend(steel,colour,power):[48,73,111]);
    }
  }
  return pixels;
}
