// Eight compact slots hold the addresses selected by Recall's write head.
// Each co-mention adds undirected evidence between two distinct addresses.
const size=8;
export function index(value){
  const i=Number(value);
  if(!Number.isInteger(i)||i<0||i>=size)throw RangeError('Choose one of the eight people.');
  return i;
}
export function fraction(value){
  const n=Number(value);
  if(!Number.isFinite(n)||n<0||n>1)throw RangeError('Use a fraction between zero and one.');
  return n;
}
export function steps(value){
  const n=Number(value);
  if(![1,2,3].includes(n))throw RangeError('Choose one, two or three hops.');
  return n;
}
export function random(seed){
  let state=seed>>>0;
  return ()=>{
    state=(Math.imul(1664525,state)+1013904223)>>>0;
    return state/4294967296;
  };
}
export function shuffle(list,rng){
  const items=list.slice();
  for(let i=items.length-1;i>0;i--){
    const j=Math.floor(rng()*(i+1));
    [items[i],items[j]]=[items[j],items[i]];
  }
  return items;
}

export function graph(){
  const banks=new Uint8Array(size).fill(255),weights=new Float32Array(size*size);
  return {banks,weights,bytes:banks.byteLength+weights.byteLength};
}
export function bind(network,person,bank){
  const i=index(person);
  if(!Number.isInteger(bank)||bank<0||bank>=64)throw RangeError('Unknown address.');
  const {banks,weights}=network;
  // Replacing an occupant must never transfer its associations.
  const previous=banks.indexOf(bank);
  for(const slot of new Set([previous,i])){
    if(slot<0)continue;
    for(let j=0;j<size;j++)weights[slot*size+j]=weights[j*size+slot]=0;
    banks[slot]=255;
  }
  banks[i]=bank;
}
export function record(network,addresses,decay=1){
  const {banks,weights}=network;
  const seen=[...new Set(addresses)].map(bank=>{
    const slot=banks.indexOf(bank);
    if(slot<0||bank===255)throw RangeError('Encounter needs a current address.');
    return slot;
  });
  const factor=fraction(decay);
  for(let i=0;i<weights.length;i++)weights[i]*=factor;
  for(let i=0;i<seen.length;i++)for(let j=0;j<i;j++){
    const a=seen[i],b=seen[j];
    weights[a*size+b]++;
    weights[b*size+a]=weights[a*size+b];
  }
}
export function cut(network,a,b){
  const i=index(a),j=index(b);
  network.weights[i*size+j]=network.weights[j*size+i]=0;
}
export function edges(network){
  const pairs=[];
  for(let a=0;a<size;a++)for(let b=a+1;b<size;b++){
    const weight=network.weights[a*size+b];
    if(weight>0)pairs.push({a,b,weight});
  }
  return pairs;
}

// Both this routine and ranking are read-only. An isolated vertex returns
// its mass to the cue. A blocked vertex neither receives nor relays a cue.
export function spread(network,cue,hops=2,alpha=.35,active=null){
  const root=index(cue),restart=fraction(alpha),limit=steps(hops);
  const open=i=>network.banks[i]!==255&&(!active||active[i]);
  let state=new Float64Array(size);
  if(!open(root))return state;
  state[root]=1;
  const {weights}=network;
  const sums=new Float64Array(size);
  for(let i=0;i<size;i++)for(let j=0;j<size;j++)if(open(j))sums[i]+=weights[i*size+j];
  for(let h=0;h<limit;h++){
    const next=new Float64Array(size);
    next[root]=restart;
    for(let i=0;i<size;i++){
      const share=state[i]*(1-restart);
      if(!share)continue;
      if(!sums[i])next[root]+=share;
      else for(let j=0;j<size;j++)if(open(j))next[j]+=share*(weights[i*size+j]/sums[i]);
    }
    state=next;
  }
  return state;
}
export function rank(scores,cue){
  return Array.from(scores.keys()).filter(i=>i!==cue&&scores[i]>0)
    .sort((i,j)=>scores[j]-scores[i]||i-j).slice(0,3);
}
