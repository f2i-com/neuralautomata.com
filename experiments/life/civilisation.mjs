import {rng,raster,mint,gold,slate,white,blue,night} from '../studio.mjs';
import {kernel,model,percent,seeds,shade,shuffle,axes,trace} from './shared.mjs';

const W=13,N=W*W,MAX=5,LIMIT=48;
const distance=(i,j)=>Math.abs(i%W-j%W)+Math.abs(Math.floor(i/W)-Math.floor(j/W));
const neighbours=Array.from({length:N},(_,i)=>Array.from({length:N},(_,j)=>j)
  .filter(j=>j!==i&&distance(i,j)<=MAX));
const K=Math.max(...neighbours.map(a=>a.length));
const indices=Float32Array.from({length:2*N*K},(_,p)=>{
  const i=Math.floor(p/K),side=i>=N?N:0;
  return side+(neighbours[i-side][p%K]??(i-side));
});

// A village spends two units of its own harvest per meal. It trades one
// unit away for its missing ingredient and eats the other with that import.
// Broadcast offers are +1 or −1 depending on crop, or zero for no surplus.
// A product of −1 means this pair can feed both villages by exchanging.
const offers=runtime=>kernel(runtime,[[2*N],[2*N]],
  (op,stock,crop)=>{
    const ready=op('ge',{a:stock,b:op('input',{shape:[1],data:[2]})});
    const own=op('mul',{a:ready,b:crop});
    const ids=op('input',{shape:[indices.length],data:indices});
    const other=op('index_select',{a:own,b:ids,axis:0});
    return op('mul',{a:op('reshape',{a:own,shape:[2*N,1]}),b:op('reshape',{a:other,shape:[2*N,K]})});
  },(stock,crop)=>{
    const own=crop.map((v,i)=>stock[i]>=2?v:0);
    return indices.map((j,p)=>own[Math.floor(p/K)]*own[j]);
  });

function initial({seed,land}){
  const r=rng(23471*Number(seed));
  const crop=new Float32Array(2*N);
  for(let y=0;y<W;y++){
    const boundary=6+Math.round(1.8*Math.sin(y*.58)+r());
    for(let x=0;x<W;x++){
      const i=y*W+x;
      crop[i+N]=crop[i]=x<boundary?-1:1;
    }
  }
  if(land==='mosaic'){
    const ids=shuffle(N,r),copy=crop.slice();
    for(let i=0;i<N;i++)crop[i+N]=crop[i]=copy[ids[i]];
  }
  const towns=()=>({previous:new Int16Array(N).fill(-1),times:new Uint16Array(N),
    trades:[],history:[],repeat:0,total:0});
  return {crop,stock:new Float32Array(2*N),worlds:[towns(),towns()],produced:0};
}
async function advance(m,engine){
  const r=rng(839873*Number(m.seed)+486521*m.tick);
  for(let i=0;i<N;i++){
    const yieldNow=r()<(m.climate==='dry'&&m.crop[i]===1 ? .28 : .78)?2:0;
    m.stock[i]+=yieldNow;
    m.stock[i+N]+=yieldNow;
    m.produced+=yieldNow;
  }
  const match=await engine.run(m.stock,m.crop);
  const order=shuffle(N,r),rank=shuffle(N,r);
  for(const [side,world] of m.worlds.entries()){
    const offset=side*N,reach=side?Number(m.reach):1;
    const paired=new Uint8Array(N);
    world.trades=[];
    for(const i of order){
      if(paired[i])continue;
      let partner=-1,best=-1;
      for(const [k,j] of neighbours[i].entries()){
        if(paired[j]||match[(offset+i)*K+k]!==-1)continue;
        const d=distance(i,j);
        if(d>reach)continue;
        // Prefer a familiar trading partner, then short routes. A common
        // daily lottery breaks ties in both copies of the same region.
        const score=(Number(world.previous[i]===j)*MAX+MAX-d)*N+rank[j];
        if(score>best){best=score;partner=j}
      }
      if(partner<0)continue;
      world.trades.push([i,partner]);
      world.total++;
      if(world.previous[i]===partner&&world.previous[partner]===i)world.repeat++;
      for(const v of [i,partner]){
        m.stock[offset+v]-=2;
        world.times[v]++;
        paired[v]=1;
      }
      world.previous[i]=partner;
      world.previous[partner]=i;
    }
    world.history.push(world.trades.length);
  }
}
function view(m){
  const g=raster(400,200);
  g.box(199,6,2,188,slate);
  for(const [side,world] of m.worlds.entries()){
    const pos=i=>[22+i%W*13+200*side,8+Math.floor(i/W)*13];
    for(let i=0;i<N;i++){
      const [x,y]=pos(i);
      const c=m.crop[i]===1?gold:mint;
      g.box(x-6,y-6,12,12,shade(c,.12+.35*world.times[i]/Math.max(1,m.tick)));
      g.dot(x,y,2,c);
    }
    for(const [i,j] of world.trades)g.line(...pos(i),...pos(j),white);
    for(const [i,j] of world.trades)for(const v of [i,j]){
      g.dot(...pos(v),4,night);
      g.dot(...pos(v),3,m.crop[v]===1?gold:mint);
    }
    axes(g,16+side*200,175,168,19);
    trace(g,16+side*200,175,168,19,[0,...world.history],LIMIT,blue,Math.floor(N/2));
  }
  const [a,b]=m.worlds;
  const fed=w=>m.tick?percent(2*w.total/N/m.tick):'—';
  return {pixels:g.pixels,left:'Next door · '+a.trades.length+' trades',right:'Within '+m.reach+(m.reach==='1'?' step':' steps')+' · '+b.trades.length+' trades',
    legend:'Two colours mark two crops. White lines join today’s trading partners. Brighter land means more meals. Blue tracks daily trades.',
    values:[[fed(a),'Meal coverage on left'],[fed(b),'Meal coverage on right'],[b.total?percent(b.repeat/b.total):'—','Right-hand trades renewing a pair']],
    finding:m.tick?'Out of '+(N*m.tick)+' possible meals, the left side made '+2*a.total+' and the right made '+2*b.total+'. Each trade feeds two villages.':
      'Both maps start with the same crops. Each village needs one unit of each crop for a meal.'};
}

export const study={
  id:'civilisation',title:'Trading posts',description:'Watch trade routes form between villages that each grow just one of two crops.',
  intro:'Each village trades one unit of its crop for the missing ingredient in a meal. Villages prefer their last partner. Compare next-door offers on the left with longer-range offers on the right.',
  controls:[['reach','Right-hand offers',[['5','Up to 5 steps'],['3','Up to 3 steps'],['1','Next door only']]],['land','Farms',[['banks','Separate regions'],['mosaic','Mixed crops']]],['climate','Harvest',[['equal','Equal chances'],['dry','Gold crop drought']]],seeds],
  jumps:[1,6,12,24,LIMIT],initial:24,metrics:['Local meals','Test meals','Repeat trades'],
  example:(opts,tick)=>opts.land==='banks'?['Mix the two crops',{land:'mosaic'},tick||24]:['Separate the farms',{land:'banks'},tick||24],
  async create(runtime=null){return model(study,await offers(runtime),initial,advance)},view
};
