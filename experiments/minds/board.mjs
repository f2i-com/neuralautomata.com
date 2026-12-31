import {raster,slate,mint,gold,rose,white,blue,violet} from '../studio.mjs';
import {PROBE,STEPS,memory} from './memory.mjs';

export const sets=['seed','Data set',Array.from({length:16},(_,i)=>[String(i+1),'Set '+(i+1)])];
export const fraction=(name,levels)=>['percent',name,levels.map(n=>[String(n),n+'%'])];
export const score=n=>n+' / 64';
export const addresses='White frames mark one readout in each of 64 squares.';
export const common=id=>({
  id,create:runtime=>memory(id,runtime),jumps:[1,2,4,6,12],initial:6
});

export function board(m){
  const {box,line,dot,pixels}=raster(544,274);
  const graft=m.id==='transplant';
  const colour=graft?gold:mint;
  for(const [side,arm] of [m.L,m.R].entries()){
    const origin=16+side*272;
    for(let k=0;k<64;k++){
      const x=origin+30*(k%8),y=6+30*Math.floor(k/8);
      box(x,y,27,27,[12,25,51]);
      for(let t=0;t<16;t++){
        const i=16*k+t,byte=arm.bytes[i];
        const X=x+2+6*(t%4),Y=y+2+6*Math.floor(t/4);
        const good=m.id==='adaptive'&&side?blue:mint;
        const fill=byte<0?slate:byte===m.original[k]?good:graft&&byte===m.other[k]?gold:rose;
        if(t===PROBE)box(X-1,Y-1,7,7,white);
        box(X,Y,5,5,fill);
      }
    }
    // Readout scores from step zero. Both traces share the full 0..64 scale.
    const x=t=>origin+2+19*t,y=n=>269-Math.round(n*20/64);
    box(origin,247,237,24,[12,25,51]);
    line(origin,259,origin+236,259,slate);
    for(let t=0;t<=STEPS;t++)box(x(t),249,1,20,[19,35,64]);
    for(let t=1;t<=m.tick;t++){
      const c=side?colour:graft?violet:blue;
      for(let j=0;j<2;j++)line(x(t-1),y(arm.history[t-1])+j,x(t),y(arm.history[t])+j,c);
    }
    dot(x(m.tick),y(arm.history[m.tick]),3,white);
  }
  return pixels;
}
