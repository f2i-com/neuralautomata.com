import {rng,raster,blue,mint,gold,rose,white,slate,night} from '../studio.mjs';
import {kernel,model,percent,seeds,shuffle,shade} from './shared.mjs';

const W=20,H=10,N=W*H,E=N-1,SCOUTS=48,LIMIT=160;
const exchange=runtime=>kernel(runtime,[[SCOUTS,E],[SCOUTS]],
  (op,maps,partners)=>op('maximum',{a:maps,b:op('index_select',{a:maps,b:partners,axis:0})}),
  (maps,partners)=>{
    const next=maps.slice();
    for(let i=0;i<SCOUTS;i++)for(let e=0;e<E;e++)next[i*E+e]|=maps[partners[i]*E+e];
    return next;
  });

// A randomized spanning tree gives a unique reference route. Only the
// readout sees this route. Scouts get doors out of their current room.
function maze(random){
  const options=[];
  for(let i=0;i<N;i++){
    if(i%W<W-1)options.push([i,i+1]);
    if(i+W<N)options.push([i,i+W]);
  }
  const groups=Array.from({length:N},(_,i)=>i),edges=[];
  const doors=Array.from({length:N},()=>[]);
  for(const k of shuffle(options.length,random)){
    const [a,b]=options[k],from=groups[a],to=groups[b];
    if(from===to)continue;
    for(let j=0;j<N;j++)if(groups[j]===to)groups[j]=from;
    doors[a].push([b,edges.length]);
    doors[b].push([a,edges.length]);
    edges.push([a,b]);
  }
  const queue=[[0,[]]],seen=new Set([0]);
  for(const [room,route] of queue){
    if(room===N-1)return {edges,doors,route};
    for(const [next,j] of doors[room])if(!seen.has(next)){
      seen.add(next);
      queue.push([next,[...route,j]]);
    }
  }
  throw Error('Maze must be connected');
}
function initial({seed,count}){
  const random=rng(425712*Number(seed));
  const grid=maze(random);
  const positions=shuffle(N,random).slice(0,Number(count));
  return {...grid,positions,prior:[],maps:new Float32Array(SCOUTS*E),
    travelled:new Uint8Array(E),meetings:0,meeting:new Set(),leader:0,best:0,
    pooled:0,solved:null,pooledAt:null};
}
async function advance(m,engine){
  const rooms=new Map(),where=[];
  const random=rng(214748*Number(m.seed)+m.tick*374151);
  for(const [i,pos] of m.positions.entries()){
    let exits=m.doors[pos];
    if(exits.length>1)exits=exits.filter(([to])=>to!==m.prior[i]);
    const [next,edge]=exits[Math.floor(random()*exits.length)];
    where.push(next);
    m.travelled[edge]=1;
    m.maps[i*E+edge]=1;
    if(!rooms.has(next))rooms.set(next,[]);
    rooms.get(next).push(i);
  }
  m.prior=m.positions;
  m.positions=where;
  const partners=Float32Array.from({length:SCOUTS},(_,i)=>i);
  m.meeting.clear();
  if(m.share==='meet')for(const [room,group] of rooms){
    // Disjoint pairs exchange their maps simultaneously in a shared room.
    for(let j=1;j<group.length;j+=2){
      const a=group[j-1],b=group[j];
      partners[a]=b;partners[b]=a;
      m.meeting.add(room);
      m.meetings++;
    }
  }
  m.maps=await engine.run(m.maps,partners);
  m.pooled=m.route.reduce((n,e)=>n+m.travelled[e],0);
  for(let i=0;i<m.positions.length;i++){
    const score=m.route.reduce((n,e)=>n+m.maps[i*E+e],0);
    if(score>m.best){m.best=score;m.leader=i}
  }
  if(m.pooled===m.route.length)m.pooledAt??=m.tick+1;
  if(m.best===m.route.length)m.solved??=m.tick+1;
}
function view(m){
  const g=raster(400,200);
  const point=i=>[10+20*(i%W),10+20*Math.floor(i/W)];
  const main=new Set(m.route);
  m.edges.forEach(([a,b],e)=>{
    const [x,y]=point(a),[u,v]=point(b);
    const c=!m.travelled[e]?slate:m.maps[m.leader*E+e]&&main.has(e)?mint:shade(blue,.53);
    g.box(x-3,y-3,u-x+7,v-y+7,c);
  });
  for(const i of [0,N-1]){
    g.dot(...point(i),9,white);
    g.dot(...point(i),6,night);
  }
  for(const pos of m.positions){
    const here=m.meeting.has(pos);
    g.dot(...point(pos),here?6:4,night);
    g.dot(...point(pos),here?4.5:3,here?rose:gold);
  }
  const span=m.route.length;
  return {pixels:g.pixels,left:'Best map · '+m.best+' / '+span,right:'All notes · '+m.pooled+' / '+span,
    legend:'Gold scouts, pink exchanges, blue explored passages. Mint shows the best scout’s known pieces of the route between white rings.',
    values:[[percent(m.best/span),'Route in one notebook'],[percent(m.pooled/span),'Pieces across all scouts'],[m.meetings,'Pairs exchanging notes']],
    finding:m.solved!==null?'The group had all the pieces by step '+m.pooledAt+'. One scout could trace the whole route at step '+m.solved+'.':
      m.pooledAt!==null?'The scouts have crossed every required passage. No single notebook has the whole route yet.':
      (span-m.pooled)+' more route passages still need a visit. Each scout sees only the doors in its current room.'};
}
export const study={
  id:'collective',title:'Maze messengers',description:'Can passing notes in a maze turn separate journeys into one complete route?',
  intro:'Scouts wander through doors and record each passage they cross. Pairs in the same room can swap copies of their notes. Turn sharing off to replay the very same walks.',
  controls:[['share','When scouts meet',[['meet','Exchange notes'],['silent','Stay silent']]],['count','Scouts',[['48','48 scouts'],['24','24 scouts'],['12','12 scouts']]],seeds],
  jumps:[1,16,40,80,LIMIT],initial:80,metrics:['Best map','All notes','Meetings'],
  example:(opts,tick)=>opts.share==='meet'?['Repeat in silence',{share:'silent'},tick||80]:['Let scouts share',{share:'meet'},tick||80],
  async create(runtime=null){return model(study,await exchange(runtime),initial,advance)},view
};
