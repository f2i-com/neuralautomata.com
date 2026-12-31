import {raster,slate,mint,gold,rose,blue,white,violet} from '../studio.mjs';
import {influence} from './cue.mjs';
import {knots,scores} from './gate.mjs';

// Piecewise linear fit through paired performance at each training distance.
// Truncating the schedule is a learned decision made once from the marker
// position. The gate never reads the withheld symbols or either test result.
export function choose(distance,cost){
  let k=0;
  while(k<knots.length-2&&distance>knots[k+1])k++;
  const t=(distance-knots[k])/(knots[k+1]-knots[k]);
  const predicted=scores[k].map((p,i)=>p+(scores[k+1][i]-p)*t);
  let cap=0;
  for(let i=1;i<4;i++)if(predicted[i]-predicted[cap]>(i-cap)*cost/100)cap=i;
  return cap;
}

async function create(runtime=null){
  const all=await influence(runtime),gate=await influence(runtime);
  const m={all,gate,tick:0,
    async reset({distance='21',cost='15',seed='1'}={}){
      const d=Number(distance),p=Number(cost),id=Number(seed);
      if(!Number.isInteger(p)||p<0||p>100)throw new RangeError('Choose a percentage from 0 to 100');
      const cap=choose(d,p);
      await all.reset({distance:d,seed:id});
      await gate.reset({distance:d,seed:id,cap});
      Object.assign(m,{cap,distance:d,cost:p,seed:id,tick:0});
    },
    async step(){
      if(m.tick>=10)return;
      await all.step();
      await gate.step();
      m.tick=all.tick;
    },
    dispose(){all.dispose();gate.dispose()}
  };
  await m.reset();
  return m;
}

function view(m){
  const {pixels,box,dot}=raster(448,216);
  const levels=[[16,34,66],[41,59,124],[55,76,177],[70,110,240],[59,163,230],[54,219,221],mint,white];
  const a=m.all,b=m.gate,tick=m.tick,reads=Math.floor(tick/3),used=Math.min(reads,m.cap);
  for(const [i,arm] of [a,b].entries()){
    const x=17+224*i;
    const marker=x+(63-m.distance)*3+1;
    dot(marker,9,3,gold);
    for(let t=0;t<=10;t++){
      const y=18+13*t;
      if(t>0&&t%3===0)dot(x-9,y+5,3,t<=arm.cap*3?(t<=tick?gold:slate):[28,45,71]);
      if(t>tick){
        box(x,y,192,11,[10,21,44]);
        continue;
      }
      for(let col=0;col<64;col++){
        const v=arm.history[t].effects[col];
        box(x+3*col,y,3,11,levels[v?Math.min(7,1+Math.floor(7*Math.sqrt(v))):0]);
      }
    }
    for(const [j,side] of [arm.a,arm.b].entries()){
      const y=171+j*20;
      dot(x-9,y+5,3,side.hit?mint:rose);
      box(x,y,192,11,slate);
      box(x,y,Math.round(192*side.probs[side.cue]),11,j?violet:blue);
    }
  }
  const change=arm=>Math.round(100*arm.tv)+'% prediction change';
  const observation=tick<3?'The marked letter is too far away for local updates. Step 3 is the first chance for a long link.':
    used===reads?'Both sides have made exactly the same reads so far.':
    'The gate has skipped '+(reads-used)+' of '+reads+' long reads so far. '+(b.hits===a.hits?'The scores still match.':'This changed how many letters came back correctly.');
  return {pixels,left:'Every link · '+reads+' used',right:'Gate · '+used+' used',
    legend:'Gold · cue and long reads     Bright · predictions differ',
    values:[[a.hits+' / 2',change(a)],[b.hits+' / 2',change(b)],[m.cap+' / 3','Planned long reads']],
    finding:'At distance '+m.distance+', the gate budgets '+m.cap+' of 3 long reads. '+observation+
      ' Each lower bar shows the chance assigned to one correct letter.'};
}

export const study={
  id:'selective',title:'Selective links',
  description:'Can a trained gate skip costly long links and still remember a distant letter?',
  intro:'Two sequences differ at the gold marker. Each cell reads two places back. Every third step the whole row can also read earlier letters. Compare using every chance with a gate trained to choose how many to use.',
  controls:[
    ['distance','Letter distance',[21,27,32,38,43,48,54,58,63].map(n=>[String(n),n+' places'])],
    ['cost','Price per long read',[15,0,5,20,30,50].map(n=>[String(n),n+' accuracy points'])],
    ['seed','Letter pair',Array.from({length:16},(_,i)=>[String(i+1),'Pair '+(i+1)])]
  ],
  jumps:[1,3,6,9,10],initial:10,metrics:['All links correct','Gate correct','Gate budget'],
  example:opts=>opts.distance==='21'?['Move the letter to the far end',{distance:'63'},10]:['Move the letter closer',{distance:'21'},10],
  create,view
};
