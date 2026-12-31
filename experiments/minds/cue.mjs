// Adapted from ../influence/index.mjs, Neural Automata (Apache-2.0).
// This edition permits a learned cap on prefix reads at steps 3, 6 and 9.
import {net} from './checkpoint.mjs';

const N=64, C=4, last=N-1, K=4;
export const modes=['off','full','topk'];

// Two rows share all distractors. Edit a single immutable symbol in row B.
// The same seed preserves the cue pair and distractors across distances.
function pair(seed, index) {
  let state=seed>>>0;
  function draw(n) {
    state=(state+0x6d2b79f5)>>>0;
    let z=Math.imul(state^(state>>>15),state|1);
    z^=z+Math.imul(z^(z>>>7),z|61);
    return Math.floor(((z^(z>>>14))>>>0)*n/4294967296);
  }
  const a=new Uint8Array(N);
  for (let i=0;i<N;i++) a[i]=draw(C);
  const b=a.slice();
  a[index]=draw(C);
  b[index]=(a[index]+1+draw(C-1))%C;
  return [a,b];
}

// Shared, content-independent prefix scores. Since the mark is unchanged,
// both inputs have exactly the same routes. Keep a running best-four set.
export function attention(mark,mode) {
  const weights=new Float32Array(N*N);
  if (mode==='off') return weights;
  const scores=new Float64Array(N), best=new Int32Array(K+1);
  for (let i=0;i<N;i++) {
    scores[i]=i/net.age+(i===mark?net.salience:0);
    if (mode==='topk') {
      let p=Math.min(i,K);
      while (p>0 && scores[best[p-1]]<scores[i]) {
        best[p]=best[p-1];
        p--;
      }
      best[p]=i;
    }
    const n=mode==='topk' ? Math.min(i+1,K) : i+1;
    let sum=0;
    for (let k=0;k<n;k++) {
      const j=mode==='topk' ? best[k] : k;
      sum+=Math.exp(scores[j]);
    }
    for (let k=0;k<n;k++) {
      const j=mode==='topk' ? best[k] : k;
      weights[N*i+j]=Math.exp(scores[j])/sum;
    }
  }
  return weights;
}

function localInputs(input,state) {
  const rows=new Float32Array(2*N*16);
  for (let i=0;i<2*N;i++) {
    rows[i*16+input[i]]=1;
    for (let offset=0;offset<=2 && offset<=i%N;offset++) {
      for (let j=0;j<C;j++) rows[i*16+(1+offset)*C+j]=state[(i-offset)*C+j];
    }
  }
  return rows;
}

function linear(x,layer,width,activate) {
  const y=new Float32Array(2*N*C);
  const {w,b}=layer;
  for (let i=0;i<2*N;i++) for (let j=0;j<C;j++) {
    let sum=b[j];
    for (let d=0;d<width;d++) sum+=x[i*width+d]*w[d*C+j];
    y[i*C+j]=activate?Math.tanh(sum):sum;
  }
  return y;
}

function portable(x,weights) {
  const local=linear(x,net.update,16,true);
  let state=local;
  if (weights) {
    state=new Float32Array(local.length);
    for (let i=0;i<N;i++) for (let j=0;j<=i;j++) {
      const weight=weights[i*N+j];
      if (!weight) continue;
      for (let k=0;k<2*N*C;k+=N*C) for (let d=k;d<k+C;d++) {
        state[i*C+d]+=weight*local[j*C+d];
      }
    }
  }
  return {state,logits:linear(state,net.read,4,false)};
}

async function graph(runtime,communicate) {
  const nodes=[];
  function node(op,props) {
    const id=nodes.length;
    nodes.push({id,op,...props});
    return id;
  }
  const tensor=(shape,data)=>node('input',data?{shape,data}:{shape});
  function layer(a,params,width) {
    const mul=node('matmul',{a,b:tensor([width,C],params.w)});
    return node('add',{a:mul,b:tensor([C],params.b)});
  }
  const x=tensor([2*N,16]);
  let state=node('tanh',{a:layer(x,net.update,16)});
  let routes;
  if (communicate) {
    routes=tensor([N,N]);
    const batch=node('reshape',{a:state,shape:[2,N,C]});
    const messages=node('matmul',{a:routes,b:batch});
    state=node('reshape',{a:messages,shape:[2*N,C]});
  }
  const logits=layer(state,net.read,C);
  const session=await runtime.prepare({version:4,nodes,outputs:[{name:'state',id:state},{name:'logits',id:logits}]});
  return {
    async run(features,weights) {
      const inputs={[x]:features};
      if (communicate) inputs[routes]=weights;
      const {outputs}=await session.run({inputs});
      return {state:outputs.state.data,logits:outputs.logits.data};
    },
    dispose:()=>session.dispose()
  };
}

function side(input,mark) {
  return {input,cue:input[mark],probs:new Float32Array(C),weights:new Float32Array(N)};
}

export async function influence(runtime) {
  const local=runtime?await graph(runtime,false):null;
  const prefix=runtime?await graph(runtime,true):null;
  const m={};
  let routes,input,state,mark,revision=0;

  function observe(logits,communicate) {
    const probs=new Float32Array(2*N*C);
    // Tanh-bounded hidden states and the small frozen readout keep logits
    // in the safe range for exponentiation.
    for (let row=0;row<2*N*C;row+=C) {
      let total=0;
      for (let c=0;c<C;c++) {
        const v=Math.exp(logits[row+c]);
        probs[row+c]=v;
        total+=v;
      }
      for (let c=0;c<C;c++) probs[row+c]/=total;
    }
    for (let i=0;i<N;i++) {
      let delta=0;
      for (let c=0;c<C;c++) delta+=Math.abs(probs[i*C+c]-probs[(i+N)*C+c]);
      m.effects[i]=Math.min(1,delta/2);
    }
    m.tv=m.effects[last];
    m.hits=0;
    for (let n=0;n<2;n++) {
      const s=n===0?m.a:m.b;
      const q=(last+N*n)*C;
      let prediction=0;
      for (let c=0;c<C;c++) {
        s.probs[c]=probs[q+c];
        if (s.probs[c]>s.probs[prediction]) prediction=c;
      }
      s.prediction=prediction;
      s.hit=s.prediction===s.cue;
      if (s.hit) m.hits++;
      if (communicate) s.weights.set(routes.subarray(last*N));
    }
    m.history.push({tick:m.tick,tv:m.tv,hits:m.hits,effects:m.effects.slice(),
      a:Array.from(m.a.probs),b:Array.from(m.b.probs),
      weight:communicate?m.a.weights[mark]:0});
  }

  m.reset=async ({seed=1,distance=63,mode='full',cap=3}={})=>{
    if (!Number.isInteger(seed) || seed<0 || seed>0xffffffff) throw new RangeError('Expected a 32-bit seed.');
    if (!Number.isInteger(distance) || distance<21 || distance>63) throw new RangeError('Distance must be 21–63.');
    if (!modes.includes(mode)) throw new RangeError('Unknown prefix mode.');
    revision++;
    mark=last-distance;
    const [a,b]=pair(seed,mark);
    routes=attention(mark,mode);
    input=new Uint8Array(2*N);
    input.set(a);
    input.set(b,N);
    state=new Float32Array(2*N*C);
    for (let i=0;i<2*N;i++) state[i*C+input[i]]=1;
    Object.assign(m,{seed,distance,mode,cap,tick:0,history:[],effects:new Float32Array(N),a:side(a,mark),b:side(b,mark)});
    observe(linear(state,net.read,C,false),false);
  };
  m.step=async ()=>{
    if (m.tick>=10) return;
    const current=revision;
    const communicate=m.mode!=='off' && (m.tick+1)%3===0 && (m.tick+1)<=3*m.cap;
    const features=localInputs(input,state);
    const weights=communicate?routes:null;
    const result=runtime?await (communicate?prefix:local).run(features,weights):portable(features,weights);
    if (revision!==current) return;
    state=result.state;
    m.tick++;
    observe(result.logits,communicate);
  };
  m.dispose=()=>{
    revision++;
    if (runtime) {local.dispose();prefix.dispose();}
  };
  return m;
}
