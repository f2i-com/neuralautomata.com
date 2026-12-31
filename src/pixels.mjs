import {N} from '../experiments/afterimage/index.mjs';
import {WIDTH,HEIGHT,PALETTE,WALL_COLOR,SOURCE_COLOR} from '../experiments/pulse/shared.mjs';

// False colour encodes position only. The automaton evolves one visible sign.
const wing=Array.from({length:N*N},(_,i)=>{
  const x=Math.abs(i%N-31.5), y=Math.floor(i/N);
  const p=Math.min(.999,(x*.62+y*.78)/64)*4;
  const palette=[[238,253,255],[76,253,229],[50,158,255],[164,94,255],[255,131,202]];
  const lo=Math.floor(p);
  return palette[lo].map((v,j)=>Math.round(v+(palette[lo+1][j]-v)*(p-lo)));
});
export function mothPixels(visible,offset=0){
  const out=new Uint8ClampedArray(4*N*N);
  for(let i=0;i<N*N;i++){
    const value=visible[i+offset];
    out.set(value>0 ? wing[i] : value===0 ? [35,48,85] : [5,12,36],4*i);
    out[i*4+3]=255;
  }
  return out;
}
const colour=hex=>[1,3,5].map(start=>parseInt(hex.slice(start,start+2),16)).concat(255);
const colours=PALETTE.map(colour), wall=colour(WALL_COLOR), source=colour(SOURCE_COLOR);
export function wavePixels({cells,walls,sources},paced=true){
  const out=new Uint8ClampedArray(WIDTH*HEIGHT*4);
  for(let i=0;i<cells.length;i++)out.set(walls[i] ? wall : colours[cells[i]],4*i);
  if(paced)for(const [x,y] of sources){
    const centre=x+y*WIDTH;
    if(!walls[centre])for(const k of [centre,centre-1,centre+1,centre-WIDTH,centre+WIDTH])if(!walls[k])out.set(source,4*k);
  }
  return out;
}
