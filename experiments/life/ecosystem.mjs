import {rng,raster,dense,mint,gold,rose,white,night} from '../studio.mjs';
import {model,seeds,axes,trace,shade} from './shared.mjs';

const W=48,H=18,N=W*H,LIMIT=144,MIDDLE=24;
const adjacent=Array.from({length:N},(_,i)=>[
  i%W===0?-1:i-1,i%W===W-1?-1:i+1,i<W?-1:i-W,i+W>=N?-1:i+W
]);
const total=(m,s)=>m.animals.reduce((n,v)=>n+Number(v===s),0);
function observe(m){
  const prey=total(m,1),hunters=total(m,2);
  m.prey.push(prey);
  m.hunters.push(hunters);
  m.east=m.animals.reduce((n,v,i)=>n+Number(v===2&&i%W>MIDDLE),0);
  if(m.east>0)m.arrival??=m.hunters.length-1;
}
function initial({seed,passage}){
  const r=rng(193007*Number(seed));
  const animals=new Uint8Array(N),walls=new Uint8Array(N),grass=new Uint8Array(N);
  for(let i=0;i<N;i++){
    const x=i%W,y=Math.floor(i/W),f=r();
    if(x===MIDDLE&&passage!=='open'&&(passage==='wall'||y<8||y>9))walls[i]=1;
    else if(x!==MIDDLE)animals[i]=f<.12?1:x<MIDDLE&&f<.16?2:0;
  }
  const m={walls,animals,grass,meals:new Uint8Array(N),hunger:new Uint8Array(N),prey:[],hunters:[],kills:0,arrival:null};
  observe(m);
  return m;
}
// Directions are scored from the same snapshot. Predators resolve their
// claims first, then surviving grazers. Each animal can eat at most once.
async function advance(m,engine){
  const r=rng(365209*Number(m.seed)+m.tick*348919);
  const inputs=new Float32Array(N*4*3),order=new Float32Array(N);
  const active=[[],[],[]];
  for(let i=0;i<N;i++){
    const type=m.animals[i];
    if(type)active[type].push(i);
    order[i]=r();
    for(let d=0;d<4;d++){
      const j=adjacent[i][d],q=(i*4+d)*3;
      const prey=type===2&&m.animals[j]===1;
      inputs[q]=Number(j>=0&&!m.walls[j]&&(m.animals[j]===0||prey));
      inputs[q+1]=Number(prey||(type===1&&m.grass[j]===0));
      inputs[q+2]=Math.floor(r()*1024);
    }
  }
  const score=await engine.run(inputs);
  const animals=new Uint8Array(N),meals=new Uint8Array(N),hunger=new Uint8Array(N);
  const grass=m.grass.map(t=>t?t-1:0);
  for(const type of [2,1]){
    active[type].sort((a,b)=>order[a]-order[b]);
    for(const i of active[type]){
      if(animals[i])continue;
      let to=i,best=0;
      for(let d=0;d<4;d++){
        const j=adjacent[i][d],s=score[i*4+d];
        if(s>best&&!animals[j]){best=s;to=j}
      }
      const ate=type===2?m.animals[to]===1:m.grass[to]===0;
      if(ate){
        if(type===2)m.kills++;
        else grass[to]=Number(m.regrow);
      }
      const skipped=ate?0:m.hunger[i]+1;
      if(skipped>=(type===2?6:5))continue;
      animals[to]=type;
      hunger[to]=skipped;
      meals[to]=m.meals[i]+Number(ate);
      if(to!==i&&meals[to]>=(type===2?4:5)){
        animals[i]=type;
        meals[to]=0;
      }
    }
  }
  Object.assign(m,{animals,grass,meals,hunger});
  observe(m);
}
function view(m){
  const g=raster(400,200);
  const lush=shade(mint,.26);
  for(let i=0;i<N;i++){
    const x=8+i%W*8,y=4+Math.floor(i/W)*8;
    if(m.walls[i])g.box(x+2,y,4,8,white);
    else{
      g.box(x,y,7,7,m.grass[i]?[11,25,53]:lush);
      if(m.animals[i]===1)g.dot(x+3,y+3,2,gold);
      if(m.animals[i]===2){
        g.dot(x+3,y+3,3.4,rose);
        g.dot(x+3,y+3,1,night);
      }
    }
  }
  const top=Math.max(...m.prey,...m.hunters,1);
  axes(g,8,156,383,36);
  trace(g,8,156,383,36,m.prey,LIMIT,gold,top);
  trace(g,8,156,383,36,m.hunters,LIMIT,rose,top);
  return {pixels:g.pixels,left:'Grazers · '+m.prey.at(-1),right:'Hunters · '+m.hunters.at(-1),
    legend:'Gold grazers eat green grass. Pink hunters eat grazers. Both population curves share a scale from zero to '+top+'.',
    values:[[m.prey.at(-1),'Grazers alive'],[m.hunters.at(-1),'Hunters alive'],[m.east,'Hunters on the right']],
    finding:!m.hunters.at(-1)?'The last hunter has died. Try faster grass regrowth to see how the food supply changes both populations.':
      m.arrival!==null?'Hunters first reached the right side at step '+m.arrival+'. Watch what happens to the gold population when pink rises.':
      m.passage==='wall'?'The wall separates the habitats. The right side starts with only grazers, which can still run out of grass.':
      'All hunters started on the left. Follow the first pink ring that moves into the right habitat.'};
}

export const study={
  id:'ecosystem',title:'Island food web',description:'Let hunters cross into a grazing ground and watch both populations rise and fall.',
  intro:'Animals prefer food one step away. A grazer has offspring after five meals and a hunter after four, if there is room. Hungry animals eventually die. Grass regrows after a delay.',
  controls:[['passage','Between habitats',[['gate','Narrow crossing'],['wall','Solid wall'],['open','Open land']]],['regrow','Grass returns',[['4','4 steps'],['8','8 steps'],['16','16 steps']]],seeds],
  jumps:[1,12,36,72,LIMIT],initial:72,metrics:['Grazers','Hunters','Across'],
  example:(opts,tick)=>opts.passage==='wall'?['Open a crossing',{passage:'gate'},tick||72]:['Seal the crossing',{passage:'wall'},tick||72],
  async create(runtime=null){
    // A blocked direction always scores below staying put. Food outranks
    // every empty square, with an independent integer tie breaker.
    return model(study,await dense(runtime,N*4,3,[4096,1024,1],[-2048]),initial,advance);
  },view
};
