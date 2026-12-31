import {dense,rose,mint,white,gold,blue} from '../studio.mjs';
import {smooth} from './terrain-net.mjs';
import {twinGrids,mix} from './common.mjs';

const chunk=40,side=chunk*2,radius=8;
const rows=(side+2*radius)**2+4*(chunk+2*radius)**2;

function hash(x,y,seed){
  let q=Math.imul(x,0x5bd1e995)^Math.imul(y,0x1b873593)^Math.imul(seed,0x9e3779b9);
  q=Math.imul(q^(q>>>16),0x7feb352d);
  q=Math.imul(q^(q>>>15),0x846ca68b);
  return (q^(q>>>16))>>>24;
}
function height(x,y,seed){
  const u=Math.floor(x/16),v=Math.floor(y/16),dx=x/16-u,dy=y/16-v;
  const row=j=>hash(u,j,seed+1)*(1-dx)+hash(u+1,j,seed+1)*dx;
  const hills=row(v)*(1-dy)+row(v+1)*dy;
  return Math.round(.61*hash(x,y,seed)+.39*hills);
}

function piece(x0,y0,width,halo,seed){
  const n=width+2*halo;
  const cells=Uint8Array.from({length:n*n},(_,i)=>
    height(x0+(i%n)-halo,y0+Math.floor(i/n)-halo,seed));
  return {cells,n,halo,width};
}

// Each piece has its own clamped boundary, with no links to the other pieces.
async function create(runtime=null){
  const layer=await dense(runtime,rows,5,smooth,[0]);
  const m={tick:0,dispose(){layer.dispose()},reset(opts){
    const [x,y]=opts.origin.split(',').map(Number);
    const halo=Number(opts.halo),seed=Number(opts.seed);
    const pieces=[piece(x,y,side,radius,seed)];
    for(const dy of [0,chunk])for(const dx of [0,chunk]){
      pieces.push(piece(x+dx,y+dy,chunk,halo,seed));
    }
    Object.assign(m,{pieces,halo,tick:0});
  },async step(){
    if(m.tick>=radius)return;
    const input=new Float32Array(rows*5);
    let k=0;
    for(const {n,cells:a} of m.pieces){
      for(let i=0;i<a.length;i++){
        input[k++]=a[i];
        input[k++]=a[i%n?i-1:i];input[k++]=a[i%n===n-1?i:i+1];
        input[k++]=a[i>=n?i-n:i];input[k++]=a[i<a.length-n?i+n:i];
      }
    }
    const output=await layer.run(input);
    k=0;
    for(const {cells} of m.pieces)for(let i=0;i<cells.length;i++)cells[i]=Math.round(output[k++]);
    m.tick++;
  }};
  return m;
}

function crop({n,cells,halo,width},into,x,y){
  for(let v=0;v<width;v++){
    const a=(v+halo)*n+halo;
    into.set(cells.subarray(a,a+width),(y+v)*side+x);
  }
}
const stops=[[0,[9,14,54]],[78,[20,32,98]],[113,[44,109,190]],[118,blue],
  [119,gold],[123,[252,215,135]],[124,mint],[143,[27,141,139]],
  [150,[16,104,108]],[151,[87,83,157]],[167,[165,154,221]],[172,white],[255,white]];
const colours=Array.from({length:256},(_,h)=>{
  const index=stops.findIndex(([a])=>a>=h);
  if(index===0)return stops[0][1];
  const [a,c]=stops[index-1],[b,d]=stops[index];
  return mix(c,d,(h-a)/(b-a));
});

export function compare(m){
  const whole=new Uint8Array(side*side),tiles=new Uint8Array(side*side);
  crop(m.pieces[0],whole,0,0);
  for(let j=0;j<4;j++)crop(m.pieces[j+1],tiles,j%2*chunk,Math.floor(j/2)*chunk);
  let errors=0,peak=0;
  for(let i=0;i<tiles.length;i++){
    const diff=Math.abs(tiles[i]-whole[i]);
    if(diff)errors++;
    peak=Math.max(peak,diff);
  }
  return {whole,tiles,errors,peak};
}

function view(m){
  const {whole,tiles,errors,peak}=compare(m);
  return {
    pixels:twinGrids(side,3,whole,tiles,(v,i,s)=>s&&v!==whole[i]?rose:colours[v]),
    left:'One continuous map',right:'Four separate pieces',
    legend:'Blue water, sandy shores and green hills. Pink marks any height that changed when made separately.',
    values:[[String(errors),'Of 6,400 visible heights'],[String(peak),'Largest height difference'],[String(m.halo),'Extra cells on each side']],
    finding:errors?'Some cells could see past the edge in the whole map, but ran out of neighbours in a separate piece. A wider border can prevent this.':
      m.tick===0?'The same coordinates start at the same height, even if you visit the places in a different order.':
      'All four pieces match the full map. Each step can use one more cell beyond the edge. A border as wide as the step count guarantees agreement.'
  };
}

export const study={
  id:'worlds',title:'Shared shores',
  description:'Can four maps drawn independently meet without a seam?',
  intro:'Each cell estimates its height from its own value and four neighbours. Generate a little extra land beyond each piece, then trim it away. Compare every height with one large map.',
  controls:[['halo','Extra border',[['8','8 cells'],['2','2 cells'],['0','None']]],
    ['origin','Visit',[['0,0','Home'],['40,0','East'],['-40,-40','Northwest']]],
    ['seed','World',[['7','One'],['11','Two'],['56','Three']]]],
  jumps:[1,2,4,8],initial:8,metrics:['Different cells','Largest gap','Border width'],
  example:o=>o.halo==='8'?['Remove the border',{halo:'0'},8]:['Restore the border',{halo:'8'},8],
  create,view
};
