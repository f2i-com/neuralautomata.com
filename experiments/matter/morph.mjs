import {network,twinGrids,palette,pct} from './common.mjs';
import {growth} from './morph-net.mjs';
import {samples} from './targets.mjs';

const side=65,N=side*side,centre=(N-1)/2,rows=256;
const names=['Flower','Butterfly','Jellyfish'];
const deltas=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];

// The portable player can vary its batch length on every ring. Transpose
// weights once, then read a contiguous row per neuron without padding the
// input to the largest ring or rounding three times per multiply-add.
function portable(){
  const layers=growth.map(([weights,bias])=>{
    const width=bias.length,n=weights.length/width;
    const w=Float32Array.from(weights,(_,k)=>weights[k%n*width+Math.floor(k/n)]);
    return {w,b:Float32Array.from(bias),n,width};
  });
  return {run(input){
    let x=input;
    const count=input.length/11;
    for(const {w,b,n,width} of layers){
      const out=new Float32Array(count*width);
      let dst=0;
      for(let i=0;i<x.length;i+=n){
        let j=0;
        for(let col=0;col<width;col++){
          let sum=0,k=i;
          const end=i+n;
          for(;k+7<end;k+=8,j+=8){
            sum+=x[k]*w[j]+x[k+1]*w[j+1]+x[k+2]*w[j+2]+x[k+3]*w[j+3]
              +x[k+4]*w[j+4]+x[k+5]*w[j+5]+x[k+6]*w[j+6]+x[k+7]*w[j+7];
          }
          for(;k<end;k++,j++)sum+=x[k]*w[j];
          sum+=b[col];
          out[dst++]=width===6?sum:Math.tanh(sum);
        }
      }
      x=out;
    }
    return x;
  },dispose(){}};
}

// Signals enter through the seed, which has no access to the display target.
// Each newly reached cell transmits a local displacement and a three-way tag.
async function create(runtime=null){
  const net=runtime?await network(runtime,rows,growth):portable();
  const m={tick:0,dispose(){net.dispose()},reset(opts){
    const id=Number(opts.design);
    Object.assign(m,{id,tick:0,change:opts.signal==='swap',
      target:Uint8Array.from(samples[id],Number),cells:new Uint8Array(N),
      claimed:new Uint8Array(N),front:[{i:centre,x:0,y:0,tag:id}]});
    m.claimed[centre]=1;
  },async step(){
    if(m.tick>=33)return;
    const input=new Float32Array((runtime?rows:m.front.length)*11);
    let row=0;
    for(const cell of m.front){
      const x=cell.x/32,y=cell.y/32;
      if(m.change&&m.tick===16)cell.tag=(cell.tag+1)%3;
      input.set([x,y,Math.abs(x),x*x+y*y,Math.sin(x*3*Math.PI),Math.cos(x*3*Math.PI),
        Math.sin(y*3*Math.PI),Math.cos(y*3*Math.PI)],row);
      input[row+8+cell.tag]=1;
      row+=11;
    }
    const scores=await net.run(input);
    const next=[];
    row=0;
    for(const {i,x,y,tag} of m.front){
      let best=0;
      for(let c=1;c<6;c++)if(scores[row+c]>scores[row+best])best=c;
      m.cells[i]=best;
      row+=6;
      for(const [dx,dy] of deltas){
        if(Math.abs(x+dx)>32||Math.abs(y+dy)>32)continue;
        const j=i+dx+dy*side;
        if(!m.claimed[j]){
          m.claimed[j]=1;
          next.push({i:j,x:x+dx,y:y+dy,tag});
        }
      }
    }
    m.front=next;
    m.tick++;
  }};
  return m;
}

function view(m){
  let same=0,total=0,reached=0;
  for(let i=0;i<N;i++){
    if(m.cells[i]||m.target[i]){
      total++;
      same+=Number(m.cells[i]===m.target[i]);
    }
    reached+=m.claimed[i];
  }
  return {
    pixels:twinGrids(side,4,m.target,m.cells,(v,i,s)=>s&&!m.claimed[i]?[11,23,52]:palette[v]),
    left:'Target · '+names[m.id],right:'Grown from one seed',
    legend:'One network paints each cell as the signal arrives. Dark navy is empty. Lighter navy is still waiting.',
    values:[[pct(same,total),'Right colour on either picture’s painted area'],
      [String(total-same),'Missing, extra or wrong colour'],[String(reached-m.front.length),'Of 4,225 cells']],
    finding:m.change&&m.tick>16?'At radius 16 the signal switched to '+names[(m.id+1)%3].toLowerCase()+'. The new label reaches only the outer cells. Compare the two parts of the picture.':
      m.tick<33?'Each newly reached cell passes its position and shape label to eight neighbours. The label chooses which of three pictures the same network draws.':
      'The same network saw all three patterns during training. Change the label to try another one, or switch it partway through growth.'
  };
}

export const study={
  id:'morph',title:'Seed portraits',
  description:'How much can one small change to a starting cell alter the final picture?',
  intro:'The seed sends a shape label outwards. Each new cell receives that label and its distance in two directions from the seed. One trained network uses those signals to choose a colour.',
  controls:[['design','Shape',[['0','Flower'],['1','Butterfly'],['2','Jellyfish']]],
    ['signal','Shape label',[['keep','Keep it'],['swap','Change halfway']]]],
  jumps:[1,8,16,24,33],initial:33,metrics:['Colour match','Pixels off','Cells reached'],
  example:o=>o.signal==='keep'?['Change the label halfway',{signal:'swap'},33]:['Keep one label',{signal:'keep'},33],
  create,view
};
