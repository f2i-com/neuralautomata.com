import {rng,raster,mint,gold,rose,white} from '../studio.mjs';
import {model,seeds,percent,kernel,axes,trace,shade} from './shared.mjs';

const AGENTS=6,TOPICS=3,BATCH=48,LIMIT=96,HALF=AGENTS*9;
const cap=12;
const reinforce=runtime=>kernel(runtime,[[2*HALF],[2*BATCH],[2*BATCH],[2*BATCH],[1]],
  (op,weights,indices,topics,guesses,gain)=>{
    const c=x=>op('input',{shape:[1],data:[x]});
    const success=op('eq',{a:topics,b:guesses});
    const signed=op('sub',{a:op('mul',{a:success,b:c(2)}),b:c(1)});
    const delta=op('mul',{a:signed,b:gain});
    const sum=op('index_add',{a:weights,b:delta,c:indices,axis:0});
    return op('minimum',{a:op('maximum',{a:sum,b:c(-cap)}),b:c(cap)});
  },(weights,indices,topics,guesses,[gain])=>{
    const next=weights.slice();
    for(let i=0;i<indices.length;i++)next[indices[i]]+=(topics[i]===guesses[i]?1:-1)*gain;
    return next.map(v=>Math.min(cap,Math.max(-cap,v)));
  });

// Epsilon-greedy policies with uniform tie breaking. Each actor learns
// only the score of its own action and hears just success or failure.
function distribution(w,row){
  const a=w.subarray(row,row+TOPICS);
  const max=Math.max(...a),n=a.reduce((s,x)=>s+(x===max),0);
  return Array.from(a,v=>.03+(v===max ? .91/n : 0));
}
function choose(prob,f){
  return f<prob[0]?0:f<prob[0]+prob[1]?1:2;
}
function policy(w,start){
  const avg=Array.from({length:3},()=>[0,0,0]);
  for(let i=0;i<AGENTS;i++)for(let row=0;row<3;row++){
    distribution(w,start+9*i+3*row).forEach((p,j)=>avg[row][j]+=p/AGENTS);
  }
  return avg;
}
function observe(m){
  m.send=policy(m.weights,0);
  m.read=policy(m.weights,HALF);
  let p=0;
  for(let t=0;t<3;t++)for(let s=0;s<3;s++)p+=m.send[t][s]*m.read[s][t]/3;
  m.clear=p;
  m.accuracy=m.channel==='clear'?p:1/3;
  m.history.push(m.accuracy);
}
function initial({seed,channel}){
  const s={random:rng(14557*Number(seed)),weights:new Float32Array(2*HALF),history:[],channel,correct:0};
  observe(s);
  return s;
}
async function advance(m,engine){
  const ids=new Float32Array(BATCH*2),topics=new Float32Array(BATCH*2),guesses=new Float32Array(BATCH*2);
  const r=m.random;
  for(let i=0;i<BATCH;i++){
    const t=Math.floor(r()*3),sender=9*Math.floor(r()*AGENTS)+3*t;
    const sent=choose(distribution(m.weights,sender),r());
    const noise=Math.floor(r()*3);
    const heard=m.channel==='clear'?sent:noise;
    const receiver=HALF+9*Math.floor(r()*AGENTS)+3*heard;
    const guess=choose(distribution(m.weights,receiver),r());
    topics[i]=topics[i+BATCH]=t;
    guesses[i]=guesses[i+BATCH]=guess;
    ids[i]=sender+sent;
    ids[i+BATCH]=receiver+guess;
    m.correct+=t===guess;
  }
  m.weights=await engine.run(m.weights,ids,topics,guesses,[Number(m.feedback==='on')]);
  observe(m);
}

const palette=[mint,gold,rose];
function glyph(g,x,y,k,c){
  g.dot(x,y,15,[14,31,66]);
  if(k===0)g.dot(x,y,8,c);
  if(k===1)g.box(x-7,y-7,15,15,c);
  if(k===2)for(let i=0;i<=16;i++)g.box(x-i/2,y-9+i,i+1,1,c);
  if(k===3){g.box(x-10,y-2,21,5,c);g.box(x-2,y-10,5,21,c)}
  if(k===4){for(const d of [-1,1])for(let i=-8;i<=8;i++)g.dot(x+i,y+d*i,2,c)}
  if(k===5){g.box(x-9,y-6,19,4,c);g.box(x-9,y+3,19,4,c)}
}
function view(m){
  const g=raster(400,200);
  const row=i=>28+49*i;
  function flow(x1,y1,x2,y2,p,c){
    const thick=Math.round(4*p);
    for(let i=-thick;i<=thick;i++)g.line(x1,y1+i,x2,y2+i,shade(c,.14+.92*p));
  }
  const links=[];
  for(let t=0;t<3;t++)for(let s=0;s<3;s++){
    links.push([34,row(t),164,row(s),m.send[t][s],palette[t]]);
    links.push([236,row(s),366,row(t),m.read[s][t],palette[t]]);
  }
  for(const link of links.sort((a,b)=>a[4]-b[4]))flow(...link);
  for(let i=0;i<3;i++){
    for(let j=0;j<3;j++)if(i===j||m.channel!=='clear')flow(164,row(i),236,row(j),m.channel==='clear'?1:1/3,white);
  }
  for(let i=0;i<3;i++){
    for(const x of [34,366])glyph(g,x,row(i),i,palette[i]);
    for(const x of [164,236])glyph(g,x,row(i),i+3,white);
  }
  axes(g,12,156,375,34);
  for(let x=12;x<388;x+=6)g.box(x,179,3,1,gold);
  trace(g,12,156,375,34,m.history,LIMIT,mint,1);
  const names=['Circle','Square','Triangle'],signs=['+','×','='];
  const labels=m.send.map(row=>Math.max(...row)>.5?signs[row.indexOf(Math.max(...row))]:'?');
  const agreed=labels.filter(s=>s!=='?').length;
  const note=m.channel==='noise'?'A random replacement breaks the link between shape and signal. Expected accuracy stays at one in three.':
    m.feedback==='off'?'No points are awarded. All three choices stay equally likely.':
    labels.map((s,i)=>names[i]+' → '+s).join(' · ')+'. '+(agreed===3?'Each player still picks at random 9% of the time. Try another starting set to see if the code changes.':'A question mark means no single signal is more than 50% likely.');
  return {pixels:g.pixels,left:'Shape → signal',right:'Signal → guess',
    legend:'Thicker lines mean likelier choices. The lower line tracks expected accuracy from 0 to 100%. Dashes mark chance.',
    values:[[percent(m.accuracy),'Next guess, on average'],[agreed+' / 3','Shapes with a majority signal'],[m.tick?percent(m.correct/(m.tick*BATCH)):'—','All guesses so far']],
    finding:note};
}
export const study={
  id:'language',title:'Signal game',description:'Can two groups invent meanings for three unfamiliar signals?',
  intro:'A sender sees a shape and sends a symbol so a listener can guess the shape. Choices start tied and earn a point for a match or lose one for a miss. Each step plays 48 games.',
  controls:[['channel','Signal',[['clear','Delivered intact'],['noise','Replaced at random']]],['feedback','Scoring',[['on','Reward and penalty'],['off','No feedback']]],seeds],
  jumps:[1,8,24,48,LIMIT],initial:48,metrics:['Expected match','Agreements','Hit rate'],
  example:(opts,tick)=>opts.channel==='clear'?['Scramble every signal',{channel:'noise'},tick||48]:['Reconnect the groups',{channel:'clear'},tick||48],
  async create(runtime=null){return model(study,await reinforce(runtime),initial,advance)},view
};
