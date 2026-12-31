import {raster,mint,blue,violet,slate,night,white,gold,rose} from '../studio.mjs';
import {gates} from './logic-net.mjs';
import {network} from './common.mjs';

const modes=['sum','xor','and','or','copy'];
const operation=['+','XOR','AND','OR',''];
const bits=n=>Uint8Array.from({length:8},(_,i)=>(n>>i)&1);
const read=row=>row.reduce((v,b,i)=>v+(b<<i),0);

async function create(runtime=null){
  const net=await network(runtime,8,gates);
  const m={tick:0,dispose(){net.dispose()},reset(opts){
    const [a,b]=opts.pair.split(',').map(Number),index=modes.indexOf(opts.op);
    const target=[a+b,a^b,a&b,a|b,a][index];
    Object.assign(m,{a,b,index,target,clock:opts.clock,tick:0,
      first:null,A:bits(a),B:bits(b),Q:bits(0),C:bits(0)});
  },async step(){
    if(m.tick>=8)return;
    const write=Number(m.clock==='open'||(m.clock==='once'&&m.tick===0));
    const input=new Float32Array(8*5);
    for(let i=0;i<8;i++)input.set([m.A[i],m.B[i],i?m.C[i-1]:0,write,m.Q[i]],i*5);
    const output=await net.run(input);
    for(let i=0;i<8;i++){
      m.Q[i]=Number(output[i*6+m.index]>0);
      m.C[i]=Number(m.index===0&&output[i*6+5]>0);
    }
    m.tick++;
    if(m.first===null&&read(m.Q)===m.target)m.first=m.tick;
  }};
  return m;
}

// Bit positions run from 128 on the left to 1 on the right. Each gold
// connection is a carry available to its neighbour on the following step.
const letters={
  0:['111','101','101','101','111'],1:['010','110','010','010','111'],
  A:['010','101','111','101','101'],B:['110','101','110','101','110'],
  Q:['111','101','101','111','001']
};
function glyph(art,x,y,ch,colour,size=2){
  letters[ch].forEach((s,v)=>{
    for(let i=0;i<3;i++)if(s[i]==='1')art.box(x+(i-1.5)*size,y+(v-2.5)*size,size,size,colour);
  });
}
function draw(m){
  const art=raster(480,240);
  const x=i=>439-53*i;
  function bit(x,y,b,c){
    art.box(x-16,y-14,32,28,b?c:slate);
    glyph(art,x,y,b,b?night:white,3);
  }
  for(const [j,y,c] of [['A',29,mint],['B',79,blue],['Q',207,gold]])glyph(art,20,y,j,c,3);
  for(let i=0;i<8;i++){
    const u=x(i),carry=m.C[i];
    // The two inputs feed the chip down separate traces.
    art.box(u-19,28,2,89,m.A[i]?mint:slate);
    art.box(u-18,28,6,2,m.A[i]?mint:slate);
    art.box(u+6,79,2,42,m.B[i]?blue:slate);
    bit(u,29,m.A[i],mint);
    bit(u,79,m.B[i],blue);
    art.box(u-1,150,2,47,m.Q[i]?gold:slate);
    art.box(u-18,118,36,35,violet);
    art.box(u-16,120,32,31,[37,32,83]);
    if(m.index===0){
      art.box(u-8,134,16,3,violet);
      art.box(u-1,128,3,15,violet);
      if(i<7){
        const c=carry?gold:slate;
        art.box(u-34,134,17,3,c);
        art.line(u-34,135,u-27,129,c);
        art.line(u-34,135,u-27,141,c);
      }
    }else{
      for(let j=0;j<4;j++){
        const a=j>>1,b=j&1;
        const on=[0,a^b,a&b,a|b,a][m.index];
        art.box(u-9+10*b,127+10*a,8,8,on?mint:slate);
      }
    }
    const enabled=m.clock==='open'||(m.clock==='once'&&m.tick===0);
    art.box(u-9,171,18,4,enabled?violet:rose);
    bit(u,207,m.Q[i],gold);
  }
  return art.pixels;
}

function view(m){
  const actual=read(m.Q);
  const problem=m.index===4?'Copy '+m.a:m.a+' '+operation[m.index]+' '+m.b;
  const carry=m.C.reduce((a,b)=>a+b,0);
  return {
    pixels:draw(m),left:problem,right:'Goal · '+m.target,
    legend:'Rows A and B feed eight purple cells. Row Q remembers the result. '+(m.index===0?'Gold arrows carry one to the left.':'The four little squares show the output for 00, 01, 10 and 11.'),
    values:[[String(actual),'Row Q read as a number'],[String(m.target),'Answer if writing stays on'],
      [m.first?'Step '+m.first:'Waiting',m.index===0?carry+' carry signals':'Each cell reads its own column']],
    finding:m.clock==='off'?'The pink bars stop writes. Every cell keeps its previous answer even when the numbers above are different.':
      m.clock==='once'&&m.tick>0?'The cells saved their first result and stopped writing. A later carry cannot change a closed register.':
      actual===m.target?'The row matches. '+(m.index===0?'All required carries have reached their neighbours. Try saving only the first step.':'Each cell could decide its own bit without waiting for another cell.'):
      m.index===0?'Start at the right. A carry travels just one place per step. Adding one to 127 needs all eight cells before the answer is complete.':
      'Each purple cell follows the same small truth table. One step is enough when no carry has to cross a wire.'
  };
}

export const study={
  id:'circuits',title:'Carry chain',
  description:'Can eight cells that learned single bits add two numbers?',
  intro:'Each column knows only two input bits, its saved bit and a carry from the right. When writing is on, the cell saves a fresh answer. Watch how long a carry takes to cross the row.',
  controls:[['op','Operation',[['sum','Add'],['xor','Different · XOR'],['and','Both · AND'],['or','Either · OR'],['copy','Copy A']]],
    ['pair','Inputs',[['127,1','127 and 1'],['85,51','85 and 51'],['19,37','19 and 37']]],
    ['clock','Save the answer',[['open','Every step'],['once','First step only'],['off','Never']]]],
  jumps:[1,2,4,8],initial:8,metrics:['Stored value','Goal','First match'],
  example:o=>o.clock==='open'?['Save the first step only',{clock:'once'},8]:['Save every step',{clock:'open'},8],
  create,view
};
