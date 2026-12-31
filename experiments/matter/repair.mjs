import {rng,rose,white,slate,mint,gold,night} from '../studio.mjs';
import {network,pair,mix} from './common.mjs';
import {gates} from './logic-net.mjs';

const n=16,N=n*n;
function damage(kind,seed){
  const dead=new Uint8Array(N);
  if(kind==='none')return dead;
  const random=rng(seed);
  for(let y=0;y<n;y++){
    let x=kind==='scatter'?1+Math.floor(random()*(n-2)):8;
    if(kind==='gap'&&y===7)x=3;
    dead[y*n+x]=1;
  }
  return dead;
}

async function create(runtime=null){
  const net=await network(runtime,2*n,gates);
  const m={tick:0,dispose(){net.dispose()},reset(opts){
    const dead=damage(opts.damage,Number(opts.seed));
    const bits=Uint8Array.from(opts.message,Number);
    const boards=Array.from({length:2},()=>({values:new Int8Array(N).fill(-1),source:new Int8Array(N).fill(-1)}));
    Object.assign(m,{tick:0,dead,boards,bits});
  },async step(){
    if(m.tick>=n)return;
    const col=m.tick,input=new Float32Array(2*n*5);
    for(let lane=0;lane<2;lane++){
      const {values,source}=m.boards[lane];
      for(let y=0;y<n;y++){
        const i=y*n+col;
        if(m.dead[i])continue;
        // Any live parent carries the same prefix bit. Prefer straight when possible.
        const parent=col===0?y:(lane?[y,y-1,y+1]:[y]).find(v=>v>=0&&v<n&&values[v*n+col-1]!==-1);
        if(parent===undefined)continue;
        source[i]=parent;
        const incoming=col===0?0:values[parent*n+col-1];
        input.set([m.bits[col],incoming,0,1,0],5*(lane*n+y));
      }
    }
    const output=await net.run(input);
    for(let lane=0;lane<2;lane++){
      const {values,source}=m.boards[lane];
      for(let y=0;y<n;y++){
        const i=y*n+col;
        if(source[i]!==-1)values[i]=Number(output[(lane*n+y)*6+1]>0);
      }
    }
    m.tick++;
  }};
  return m;
}

function draw(m){
  return pair(n+1,15,(art,x,y,lane)=>{
    const {values,source}=m.boards[lane];
    const cx=c=>x+15*c+15,cy=r=>y+15*r+22;
    for(let c=0;c<n;c++){
      const u=cx(c);
      const ink=c<m.tick?white:[114,139,180];
      if(m.bits[c]){
        art.box(u-1,y+3,2,8,ink);
        art.box(u-3,y+4,2,2,ink);
      }else{
        art.box(u-3,y+3,6,8,ink);
        art.box(u-1,y+5,2,4,night);
      }
      for(let r=0;r<n;r++){
        const i=r*n+c,v=cy(r);
        if(m.dead[i]){
          for(let q=-1;q<=1;q++){
            art.line(u-3+q,v-3,u+3+q,v+3,rose);
            art.line(u+3+q,v-3,u-3+q,v+3,rose);
          }
        }else if(values[i]===-1)art.dot(u,v,2,slate);
        else{
          const color=values[i]?gold:mint;
          if(c>0){
            const from=source[i];
            art.line(cx(c-1),cy(from),u,v,from===r?mix(night,color,.56):white);
          }
          art.dot(u,v,c===m.tick-1?5:3,color);
        }
      }
    }
  });
}

function view(m){
  const live=m.boards.map(({values})=>{
    let count=0;
    if(m.tick)for(let r=0;r<n;r++)count+=Number(values[r*n+m.tick-1]!==-1);
    return count;
  });
  const at=m.tick===0?'Waiting':live[1]===0?'Lost':
    m.boards[1].values.find((v,i)=>i%n===m.tick-1&&v>=0)?'Odd':'Even';
  return {
    pixels:draw(m),left:'Straight lanes',right:'Local detours',
    legend:'Gold means an odd number of ones so far. Mint means even. Pink crosses are broken cells. White links are detours.',
    values:[[live[0]+' / 16','Straight paths still active'],[live[1]+' / 16','With diagonal links'],[at,'From the right panel']],
    finding:m.tick===0?'Both grids have the same faults. The top row shows the input. Each column adds one more digit to the count.':
      !live[1]?'A full column of broken cells stops every path. Neighbour links cannot bridge a complete gap.':
      m.tick<16?'A one flips the answer between even and odd. A zero keeps it. Only the right grid can pick up the count from an adjacent lane.':
      !live[0]?'Every straight lane broke. The right grid still finished by sharing partial answers between neighbouring lanes.':
      'Every active lane finished with the same answer. Try scattering faults or drawing a wall across every path.'
  };
}

export const study={
  id:'repair',title:'Broken wires',
  description:'Can a network still finish a calculation after a cell in every row fails?',
  intro:'Read the digits from left to right. A cell remembers whether the number of ones so far is even or odd. Can the work travel around a fault if it can also move one row up or down?',
  controls:[['damage','Faults',[['scatter','Scattered'],['wall','Solid wall'],['gap','Wall with a gap'],['none','No faults']]],
    ['message','Input',[['1010110010110111','Message A'],['0010101001110010','Message B']]],
    ['seed','Scatter pattern',[['7','One'],['17','Two'],['95','Three']]]],
  jumps:[1,4,8,9,12,16],initial:16,metrics:['Straight lanes','With detours','Running answer'],
  example:o=>o.damage==='wall'?['Open one gap',{damage:'gap'},16]:['Line up the faults',{damage:'wall'},16],
  create,view
};
