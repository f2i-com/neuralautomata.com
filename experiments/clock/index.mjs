import schedule from './schedule.json' with {type:'json'};

// The same 256 four-byte trials as Memory swap. Each trial has 32 bits of
// persistent state per arm, apart from the scheduler and the scoring records.
export const FIRST_SEED=10001, TRIALS=256, BYTES=4*TRIALS;
const STRIDE=0x6d2b79f5;
const POPCOUNT=Uint8Array.from({length:256},(_,n)=>{
  let count=0;
  while(n){count+=n&1;n>>>=1}
  return count;
});

function draw(n){
  let z=Math.imul(n^(n>>>15),n|1);
  z^=z+Math.imul(z^(z>>>7),z|61);
  return (z^(z>>>14))>>>0;
}
function studyCues(){
  const data=new Uint8Array(BYTES);
  for(let trial=0;trial<TRIALS;trial++){
    let s=FIRST_SEED+trial, count=0;
    const words=data.subarray(trial*4,trial*4+4);
    while(count<4){
      s=(s+STRIDE)>>>0;
      const value=1+Math.floor(draw(s)*255/4294967296);
      if(!words.includes(value))words[count++]=value;
    }
  }
  return data;
}
const initial=studyCues();
const rotate=(value,n)=>((value<<n)|(value>>>(8-n)))&255;

// One Base64 record per event. Decode only the sparse bit positions that
// can be affected at this rate. The host need not provide an atob shim.
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const codes=new Uint8Array(128);
for(let i=0;i<64;i++)codes[alphabet.charCodeAt(i)]=i;
function faultStream(denominator){
  const bound=denominator===2048?16384:denominator===512?8192:0;
  const cache=[];
  return exposure=>{
    if(cache[exposure])return cache[exposure];
    const toggles=[],data=schedule[exposure-1];
    let value=0,bits=0,low=-1;
    for(let i=0;i<data.length;i++){
      const symbol=data.charCodeAt(i);
      if(symbol===61)break;
      value=(value<<6)|codes[symbol];
      bits+=6;
      if(bits<8)continue;
      bits-=8;
      const byte=(value>>>bits)&255;
      if(low===-1)low=byte;
      else{
        const index=low+256*byte;
        if(index>=bound)toggles.push(index&8191);
        low=-1;
      }
    }
    cache[exposure]=toggles;
    return toggles;
  };
}

function portable(slots,advance,masks,phase){
  const next=new Uint8Array(BYTES), answers=new Uint8Array(BYTES);
  for(let i=0;i<BYTES;i++){
    next[i]=(advance?rotate(slots[i],1):slots[i])^masks[i];
    answers[i]=rotate(next[i],(8-phase)&7);
  }
  return {slots:next,answers};
}

async function graph(runtime){
  const nodes=[];
  const op=(name,params)=>{
    const id=nodes.length;
    nodes.push({id,op:name,...params});
    return id;
  };
  const input=shape=>op('input',{shape});
  const gather=(a,b)=>op('index_select',{a,b,axis:1});
  const state=input([BYTES,8]),turn=input([8]),noise=input([BYTES,8]),align=input([8]);
  const weights=op('input',{shape:[8,1],data:[1,2,4,8,16,32,64,128]});
  const pack=a=>op('matmul',{a,b:weights});
  // Each bit holds or copies the previous neighbour. For binary inputs,
  // (bit - flip)^2 toggles the bit exactly when the fault mask is one.
  const diff=op('sub',{a:gather(state,turn),b:noise});
  const next=op('mul',{a:diff,b:diff});
  const session=await runtime.prepare({version:4,nodes,outputs:[
    {name:'slots',id:pack(next)}, {name:'read',id:pack(gather(next,align))}
  ]});
  const slotsIn=new Float32Array(BYTES*8),maskIn=new Float32Array(BYTES*8);
  const phases=Array.from({length:8},(_,p)=>Float32Array.from({length:8},(_,j)=>(p+j)&7));
  return {
    async run(slots,advance,masks,phase){
      for(let i=0;i<slotsIn.length;i++){
        slotsIn[i]=(slots[i>>>3]>>>(i&7))&1;
        maskIn[i]=(masks[i>>>3]>>>(i&7))&1;
      }
      const {outputs}=await session.run({inputs:{
        [state]:slotsIn,[turn]:phases[advance?7:0],[noise]:maskIn,[align]:phases[phase]
      }});
      return {slots:new Uint8Array(outputs.slots.data),answers:new Uint8Array(outputs.read.data)};
    },
    dispose:()=>session.dispose()
  };
}

function arm(period){
  return {period,elapsed:0,transfers:0,exposures:0,rate:1,correct:BYTES,errors:0,
    slots:initial.slice(),answers:initial.slice(),history:[1]};
}

export async function clock(runtime=null){
  const backend=runtime?await graph(runtime):{run:portable,dispose(){}};
  let model,events,generation=0;
  function reset({period=4,noise='transfer',match='time',denominator=512}={}){
    if(![2,4,8].includes(period))throw new RangeError('Use clock period 2, 4 or 8');
    if(!['time','transfer'].includes(noise)||!['time','transfer'].includes(match))
      throw new RangeError('Select time or transfer');
    if(![0,128,512,2048].includes(denominator))throw new RangeError('Choose a supported error rate');
    generation++;
    model={period,noise,match,denominator,tick:0,fast:arm(1),slow:arm(period),cues:initial.slice()};
    events=denominator?faultStream(denominator):null;
  }
  async function update(previous,tick){
    const period=previous.period;
    const elapsed=model.match==='time'?tick:tick*period;
    const transfers=Math.floor(elapsed/period);
    const exposures=model.noise==='time'?elapsed:transfers;
    const masks=new Uint8Array(BYTES);
    // Between successive transfer-matched samples the slow arm can spend
    // several ticks holding. Compose their bit flips by parity and rotate
    // into the final physical orientation before committing the sample.
    if(events){
      for(let n=previous.exposures+1;n<=exposures;n++){
        const faults=events(n);
        for(let k=0;k<faults.length;k++){
          const index=faults[k];
          masks[index>>>3]^=1<<((index+transfers)&7);
        }
      }
    }
    const {slots,answers}=await backend.run(previous.slots,transfers>previous.transfers,masks,transfers&7);
    let correct=0,errors=0;
    for(let i=0;i<BYTES;i++){
      const difference=initial[i]^answers[i];
      if(!difference)correct++;
      errors+=POPCOUNT[difference];
    }
    return {elapsed,transfers,exposures,rate:correct/BYTES,correct,errors,slots,answers};
  }

  async function step(){
    if(model.tick>=128)return;
    const current=generation,tick=model.tick+1;
    const fast=await update(model.fast,tick);
    if(current!==generation)return;
    const slow=await update(model.slow,tick);
    if(current!==generation)return;
    Object.assign(model.fast,fast);
    Object.assign(model.slow,slow);
    model.fast.history.push(fast.rate);
    model.slow.history.push(slow.rate);
    model.tick=tick;
  }

  reset();
  return {
    reset,step,dispose(){generation++;backend.dispose()},
    get tick(){return model.tick},get cues(){return model.cues},
    get period(){return model.period},get match(){return model.match},
    get noise(){return model.noise},get denominator(){return model.denominator},
    get fast(){return model.fast},get slow(){return model.slow}
  };
}
