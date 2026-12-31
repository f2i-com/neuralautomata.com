import {rng,dense} from '../studio.mjs';

export const KEYS=64, CELLS=1024, PROBE=5, STEPS=12;
const BATCH=256;
function shuffled(n,draw){
  const order=Array.from({length:n},(_,i)=>i);
  for(let i=n-1;i>0;i--){
    const j=Math.floor(draw()*(i+1));
    [order[i],order[j]]=[order[j],order[i]];
  }
  return order;
}

// Each address owns an isolated 4 × 4 patch. Off-patch neighbours read zero.
// Internally -1 and +1 encode bits and 0 means no evidence.
const neighbours=Array.from({length:CELLS},(_,i)=>{
  const x=i%4,y=(i>>2)%4;
  return [i,x?i-1:CELLS,x<3?i+1:CELLS,y?i-4:CELLS,y<3?i+4:CELLS];
});
function fresh(){
  return {bits:new Int8Array((CELLS+1)*8),bytes:new Int16Array(CELLS),work:0,history:[]};
}
function write(a,site,value){
  for(let j=0;j<8;j++)a.bits[site*8+j]=value&(1<<j)?1:-1;
}
function observe(a,m){
  let own=0,donor=0,blank=0,correctCells=0,ready=0;
  for(let i=0;i<CELLS;i++){
    let byte=0;
    for(let j=0;j<8;j++){
      const bit=a.bits[i*8+j];
      if(!bit){byte=-1;break}
      if(bit>0)byte|=1<<j;
    }
    a.bytes[i]=byte;
    if(byte>=0)ready++;
    if(byte===m.original[i>>4])correctCells++;
    if(i%16===PROBE){
      if(byte===m.original[i>>4])own++;
      if(byte===m.other[i>>4])donor++;
      if(byte<0)blank++;
    }
  }
  Object.assign(a,{own,donor,blank,ready,correctCells});
  a.history.push(m.id==='transplant'?donor:own);
}

function setup(m,options){
  const {id}=m;
  const seed=Number(options.seed??1),writers=Number(options.writers??1);
  const percent=Number(options.percent??({transplant:25,distributed:70,sleep:75,adaptive:0})[id]);
  const shape=options.shape??'scatter',fault=options.fault??'mixed';
  if(!Number.isInteger(seed)||seed<1||seed>0xffff)throw new RangeError('Invalid data set');
  if(!['scatter','zones'].includes(shape))throw new RangeError('Invalid damage shape');
  if(!['mixed','same'].includes(fault))throw new RangeError('Invalid bit selection');
  if(![1,2,4,8,16].includes(writers))throw new RangeError('Invalid number of copies');
  if(!Number.isFinite(percent)||percent<0||percent>100)throw new RangeError('Invalid fraction');

  const stream=salt=>rng(Math.imul(seed,0x9e3779b1)^salt);
  const original=new Uint8Array(KEYS);
  const a=stream(0x321c),b=stream(0xbad9);
  const other=new Uint8Array(KEYS);
  for(let k=0;k<KEYS;k++){
    original[k]=Math.floor(256*a());
    // A second draw conditional on a different answer keeps provenance visible.
    do{other[k]=Math.floor(256*b())}while(other[k]===original[k]);
  }
  const L=fresh(),R=fresh();
  const count=Math.round(CELLS*percent/100);
  const scattered=shuffled(CELLS,stream(72));
  const zones=shuffled(KEYS,stream(93)).flatMap(k=>Array.from({length:16},(_,i)=>16*k+i));
  const marked=new Uint8Array(CELLS),packed=new Uint8Array(CELLS);
  for(let i=0;i<count;i++)marked[scattered[i]]=packed[zones[i]]=1;
  const hit=shape==='zones'?packed:marked;
  const pick=stream(88);
  const locations=Array.from({length:KEYS},()=>shuffled(16,pick));

  if(id==='transplant'){
    // Two separate automata are written before any exchange. Copy the entire
    // cell state, with identical site addressing on both sides.
    const donor=fresh();
    for(let i=0;i<CELLS;i++){
      write(L,i,original[i>>4]);
      write(donor,i,other[i>>4]);
    }
    R.bits.set(L.bits);
    for(let i=0;i<count;i++)for(const [arm,j] of [[L,zones[i]],[R,scattered[i]]]){
      arm.bits.set(donor.bits.subarray(j*8,j*8+8),j*8);
    }
  }else if(id==='distributed'){
    for(let i=0;i<CELLS;i++)if(!hit[i]){
      if(locations[i>>4][0]===i%16)write(L,i,original[i>>4]);
      write(R,i,original[i>>4]);
    }
  }else if(id==='sleep'){
    const flip=stream(712);
    for(let i=0;i<CELLS;i++){
      const bit=fault==='same'?0:Math.floor(8*flip());
      write(L,i,original[i>>4]^(marked[i]?1<<bit:0));
    }
    R.bits.set(L.bits);
  }else if(id==='adaptive'){
    // The same shuffled write order makes higher copy counts supersets.
    const active=[];
    for(let k=0;k<KEYS;k++)for(let i=0;i<writers;i++){
      const site=16*k+locations[k][i];
      active.push(site);
      write(L,site,original[k]);
    }
    const flips=shuffled(active.length,stream(112));
    for(let i=0;i<Math.round(active.length*percent/100);i++){
      const j=active[flips[i]];
      write(L,j,other[j>>4]);
    }
    R.bits.set(L.bits);
  }else throw new RangeError('Unknown memory study');
  Object.assign(m,{tick:0,L,R,original,other,seed,writers,percent,shape,fault,count});
  observe(L,m);
  observe(R,m);
}

// 1.125 instead of 1 lets the old value break a tied vote. The extra 1/8
// cannot reverse a nonzero integer majority. Padding is excluded from work.
async function iterate(layer,arm,early){
  const before=arm.bits,after=before.slice();
  const fields=new Float32Array(BATCH*8*5),sites=new Uint16Array(BATCH);
  let n=0;
  async function flush(){
    const logits=await layer.run(fields);
    for(let j=0;j<n;j++)for(let b=0;b<8;b++){
      after[8*sites[j]+b]=Math.sign(logits[8*j+b]);
    }
    arm.work+=n;
    n=0;
  }
  for(let i=0;i<CELLS;i++){
    if(early&&arm.bytes[i]>=0)continue;
    const ids=neighbours[i];
    sites[n]=i;
    for(let b=0;b<8;b++)for(let j=0;j<5;j++){
      fields[40*n+5*b+j]=before[8*ids[j]+b];
    }
    if(++n===BATCH)await flush();
  }
  if(n)await flush();
  arm.bits=after;
}

export async function memory(id,runtime=null){
  const layer=await dense(runtime,BATCH*8,5,[1.125,1,1,1,1],[0]);
  const m={id,
    reset(options={}){setup(m,options)},
    async step(){
      if(m.tick>=STEPS)return;
      const {L,R}=m;
      if(id!=='sleep')await iterate(layer,L,false);
      if(L!==m.L)return;
      await iterate(layer,R,id==='adaptive');
      if(R!==m.R)return;
      m.tick++;
      observe(L,m);
      observe(R,m);
    },
    dispose(){layer.dispose()}
  };
  m.reset();
  return m;
}
