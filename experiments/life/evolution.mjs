import {rng,raster,slate,mint,gold,rose,white} from '../studio.mjs';
import {axes,trace,kernel,model,seeds,shade,shuffle} from './shared.mjs';

const W=30,H=24,N=W*H,AGENTS=32,ROUND=12,GENERATIONS=10,FOOD=180;
const nearby=Array.from({length:N},(_,i)=>{
  const x=i%W,y=Math.floor(i/W);
  return [y*W+(x+1)%W,(i+W)%N,y*W+(x+W-1)%W,(i+N-W)%N];
});
const moves=2*AGENTS*4;
const controller=runtime=>kernel(runtime,[[moves,3],[moves,3]],
  (op,a,b)=>op('sum',{a:op('mul',{a,b}),axis:1}),
  (a,b)=>{
    const score=new Float32Array(moves);
    for(let k=0;k<a.length;k++)score[Math.floor(k/3)]+=a[k]*b[k];
    return score;
  });

// Both populations get exactly the same berries, initial positions, headings,
// move order and tie breakers each round. Only parent selection differs.
function field(m,round){
  const random=rng(8843*Number(m.seed)+round*57497);
  const fruit=new Uint8Array(N);
  if(m.food==='patches'){
    const centres=shuffle(N,random).slice(0,12);
    const distance=i=>Math.min(...centres.map(j=>{
      const x=Math.abs(i%W-j%W),y=Math.abs(Math.floor(i/W)-Math.floor(j/W));
      return Math.min(x,W-x)**2+Math.min(y,H-y)**2;
    }));
    const scores=Array.from(fruit,(_,i)=>distance(i)+random()*5);
    const ids=Array.from(fruit,(_,i)=>i).sort((i,j)=>scores[i]-scores[j]);
    for(const i of ids.slice(0,FOOD))fruit[i]=1;
  }else for(const i of shuffle(N,random).slice(0,FOOD))fruit[i]=1;
  const starts=shuffle(N,random).filter(i=>!fruit[i]).slice(0,AGENTS);
  const heads=starts.map(()=>Math.floor(random()*4));
  for(const team of m.teams){
    team.fruit=fruit.slice();
    team.agents=starts.map((pos,i)=>({pos,heading:heads[i],eaten:0,trail:[pos]}));
    team.harvest=0;
  }
}
function initial(opts){
  const random=rng(1587*Number(opts.seed));
  const genes=Array.from({length:AGENTS},()=>Array.from({length:3},()=>Math.floor(random()*7)-3));
  const teams=[0,1].map(()=>({genes:genes.map(row=>row.slice()),harvests:[],total:0}));
  field({...opts,teams},0);
  return {teams};
}
function breed(m){
  const random=rng(92+Number(m.seed)*372848+m.tick*522);
  const parents=Array.from({length:AGENTS},()=>Array.from({length:4},()=>Math.floor(random()*AGENTS)));
  const mutations=parents.map(()=>[Math.floor(random()*3),random()<.5?-1:1]);
  for(const [k,team] of m.teams.entries()){
    team.genes=parents.map((pool,i)=>{
      const parent=k===0?pool.reduce((a,b)=>team.agents[b].eaten>team.agents[a].eaten?b:a):pool[0];
      const row=team.genes[parent].slice();
      const [trait,delta]=mutations[i];
      if(m.mutation==='on')row[trait]=Math.max(-5,Math.min(5,row[trait]+delta));
      return row;
    });
  }
}
async function advance(m,engine){
  if(m.tick&&m.tick%ROUND===0){
    breed(m);
    field(m,m.tick/ROUND);
  }
  const x=new Float32Array(3*moves),genes=new Float32Array(3*moves);
  let p=0;
  for(const team of m.teams)for(const [i,a] of team.agents.entries()){
    for(const [d,j] of nearby[a.pos].entries()){
      genes.set(team.genes[i],p);
      x[p++]=team.fruit[j];
      x[p++]=nearby[j].reduce((n,k)=>n+team.fruit[k],0);
      x[p++]=Number(a.heading===d);
    }
  }
  const scores=await engine.run(x,genes);
  const random=rng(3957*Number(m.seed)+635487*m.tick);
  for(const i of shuffle(AGENTS,random)){
    const order=shuffle(4,random);
    for(const [k,team] of m.teams.entries()){
      const a=team.agents[i],offset=(k*AGENTS+i)*4;
      a.heading=order.reduce((d,t)=>scores[offset+t]>scores[offset+d]?t:d);
      a.pos=nearby[a.pos][a.heading];
      a.trail.push(a.pos);
      if(team.fruit[a.pos]){
        a.eaten++;team.total++;team.harvest++;
        team.fruit[a.pos]=0;
      }
    }
  }
  if((m.tick+1)%ROUND===0)for(const team of m.teams)team.harvests.push(team.harvest);
}
function view(m){
  const g=raster(400,200);
  g.box(199,4,2,192,slate);
  for(const [side,team] of m.teams.entries()){
    const x=10+200*side,c=side?rose:mint;
    const centre=i=>[x+3+(i%W)*6,8+Math.floor(i/W)*6];
    for(let i=0;i<N;i++){
      const [u,v]=centre(i);
      g.box(u-2,v-2,5,5,[10,22,50]);
      if(team.fruit[i])g.dot(u,v,1.35,gold);
    }
    for(const a of team.agents){
      a.trail.forEach((j,k)=>g.dot(...centre(j),1.7,shade(c,.18+.46*k/a.trail.length)));
    }
    for(const a of team.agents){
      g.dot(...centre(a.pos),2.5,c);
      if(a.eaten)g.dot(...centre(a.pos),.75,white);
    }
    axes(g,x,157,179,33);
    trace(g,x,157,179,33,[0,...team.harvests],GENERATIONS,c,FOOD);
  }
  const [a,b]=m.teams,lead=a.total-b.total;
  const generation=Math.max(1,Math.ceil(m.tick/ROUND));
  const urge=team=>(team.genes.reduce((s,row)=>s+row[0],0)/AGENTS).toFixed(1);
  return {pixels:g.pixels,left:'Selection · '+a.harvest+' berries',right:'Random · '+b.harvest+' berries',
    legend:'Gold berries. Mint and pink dots leave trails. Lines below show each completed harvest out of 180.',
    values:[[a.total,'Berries with selection'],[b.total,'With random parents'],[generation+' / '+GENERATIONS,'Generation']],
    finding:generation===1?'The two groups start with identical moves. After 12 steps, each group passes movement rules to its offspring.':
      (lead>0?'Selection leads by '+lead:lead<0?'Random parents lead by '+(-lead):'The groups are tied at '+a.total)+
      ' berries overall. A berry one step away adds an average of '+urge(a)+' points to a move on the left and '+urge(b)+' on the right.'};
}

export const study={
  id:'evolution',title:'Forager race',description:'Can a population learn to collect more berries just by changing who has offspring?',
  intro:'Each forager scores four moves using nearby food and its last heading. Every 12 steps, the left group inherits from the best fed of four candidates. The right group picks a parent at random.',
  controls:[['food','Berries',[['patches','In patches'],['scattered','Scattered']]],['mutation','Inheritance',[['on','Mutate one weight'],['off','Copy exactly']]],seeds],
  jumps:[1,12,36,72,120],initial:72,metrics:['Selection','Random','Generation'],
  example:(opts,tick)=>opts.food==='patches'?['Scatter the berries',{food:'scattered'},tick||72]:['Cluster the berries',{food:'patches'},tick||72],
  async create(runtime=null){return model(study,await controller(runtime),initial,advance)},view
};
