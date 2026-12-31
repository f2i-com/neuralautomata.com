import {night,blue,mint,gold,white} from '../studio.mjs';
import {network,twinGrids,mix} from './common.mjs';
import {packed} from './residual-net.mjs';

const side=129,N=side*side,stride=8,rows=64*side;
const ramps=[night,[20,41,105],blue,mint,gold,white];
const colours=Array.from({length:256},(_,i)=>{
  const z=i/255*5,k=Math.min(4,Math.floor(z));
  return mix(ramps[k],ramps[k+1],z-k);
});

function originals(scene){
  return Uint8Array.from({length:N},(_,i)=>{
    const x=i%side/64-1,y=Math.floor(i/side)/64-1;
    const r=Math.hypot(x+.18,y-.13);
    let value;
    if(scene==='tiles')value=(Math.sin(11*x)*Math.cos(8*y+.4)>0?210:30)+20*Math.cos(y*12);
    else if(scene==='cloth')value=121+85*Math.cos(12*x+2.2*Math.sin(4*y))+46*Math.sin(11*y+3*x);
    else value=119+83*Math.cos(12*r+2.6*Math.sin(y*3))+46*Math.sin(x*4-y*2);
    return Math.round(Math.min(255,Math.max(0,value)));
  });
}

// Self-contained payload. The decoder knows the architecture, never the scene.
export function encode(image,method){
  const weights=method==='neural'?packed.flat(2):[];
  const bytes=new Uint8Array(8+2*weights.length+17*17);
  bytes.set([67,1,side,0,stride,weights.length?1:0,weights.length,0]);
  const data=new DataView(bytes.buffer);
  let p=8;
  for(const w of weights){
    data.setInt16(p,w,true);
    p+=2;
  }
  for(let y=0;y<side;y+=stride)for(let x=0;x<side;x+=stride)bytes[p++]=image[y*side+x];
  return bytes;
}

export function unpack(bytes){
  const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(data.getUint8(0)!==67||data.getUint8(1)!==1||data.getUint16(2,true)!==side||
     data.getUint8(4)!==stride||![0,1].includes(bytes[5])||data.getUint16(6,true)!==bytes[5]*49||
     bytes.length!==297+98*bytes[5])throw new Error('Invalid image payload');
  let p=8;
  const read=n=>Array.from({length:n},()=>{p+=2;return data.getInt16(p-2,true)/256});
  const layers=bytes[5]?[[read(32),read(8)],[read(8),read(1)]]:null;
  const grid=new Uint8Array(N);
  for(let y=0;y<side;y+=stride)for(let x=0;x<side;x+=stride)grid[y*side+x]=bytes[p++];
  return {grid,layers};
}

async function create(runtime=null){
  let net=null;
  const m={tick:0,dispose(){net?.dispose();net=null},async reset(opts){
    const reference=originals(opts.scene),bytes=encode(reference,opts.method);
    const {grid,layers}=unpack(bytes);
    // The same weights are sent for each image, so reuse a prepared graph.
    if(layers&&!net)net=await network(runtime,rows,layers,'relu');
    Object.assign(m,{reference,bytes,grid,tick:0,sx:stride,sy:stride,neural:!!layers});
  },async step(){
    if(m.tick>=6)return;
    const horizontal=m.tick%2===0;
    const delta=horizontal?m.sx:m.sy;
    const inputs=new Float32Array(rows*4),spots=[];
    for(let a=0;a<side;a+=(horizontal?m.sy:m.sx)){
      const at=k=>horizontal?a*side+k:k*side+a;
      for(let b=0;b<side-1;b+=delta){
        const p=4*spots.length;
        spots.push(at(b+delta/2));
        for(let j=0;j<4;j++)inputs[p+j]=m.grid[at(Math.max(0,Math.min(side-1,b+(j-1)*delta)))]/256;
      }
    }
    const means=new Float32Array(spots.length);
    for(let i=0;i<spots.length;i++){
      means[i]=(inputs[i*4+1]+inputs[i*4+2])*.5;
      for(let j=0;j<4;j++)inputs[i*4+j]-=means[i];
    }
    const predictions=m.neural?await net.run(inputs):null;
    for(let i=0;i<spots.length;i++){
      m.grid[spots[i]]=Math.max(0,Math.min(255,Math.round((means[i]+(predictions?predictions[i]:0))*256)));
    }
    if(horizontal)m.sx/=2;else m.sy/=2;
    m.tick++;
  }};
  return m;
}

function view(m){
  let error=0;
  const preview=Uint8Array.from({length:N},(_,i)=>{
    const x=Math.round((i%side)/m.sx)*m.sx,y=Math.round(Math.floor(i/side)/m.sy)*m.sy;
    const pixel=m.grid[x+y*side];
    error+=Math.abs(pixel-m.reference[i]);
    return pixel;
  });
  const size=m.bytes.length,mae=(error/N).toFixed(2);
  return {
    pixels:twinGrids(side,2,m.reference,preview,v=>colours[v]),
    left:'Original',right:m.neural?'Learned fill':'Straight lines',
    legend:'Dark blue to white shows brightness from 0 to 255. Both pictures use the same colour scale.',
    values:[[size+' B',m.neural?'289 samples + 98 for weights + 8 for header':'289 samples + 8 for header'],
      [(N/size).toFixed(1)+'×','Original is 16,641 bytes'],[mae,'Average gap on a 0–255 scale']],
    finding:m.tick===0?'The file stores just one brightness every eight pixels in both directions. For now each sample colours its nearest neighbours.':
      m.tick<6?'Each step fills halfway gaps, alternating rows and columns. The file stays the same size.':
      'The decoder filled 16,352 missing pixels. '+(m.neural?'The learned rule costs 98 bytes. Compare its error with straight lines on the same samples.':'Straight lines use no learned weights. Compare the lower file size against the brightness error.')
  };
}

export const study={
  id:'compression',title:'Tiny pictures',
  description:'Can a small rule rebuild a picture from one brightness sample in every eight by eight square?',
  intro:'Save a few pixels, then ask neighbouring samples to fill in the gaps. The network learned from waves and edges. We count every byte of its weights in the file.',
  controls:[['scene','Picture',[['ripple','Ripples'],['cloth','Folded cloth'],['tiles','Sharp tiles']]],
    ['method','Fill gaps',[['neural','Learned rule'],['line','Straight lines']]]],
  jumps:[1,2,4,6],initial:6,metrics:['File size','Size reduction','Mean error'],
  example:o=>o.method==='neural'?['Try straight lines',{method:'line'},6]:['Try learned fill',{method:'neural'},6],
  create,view
};
