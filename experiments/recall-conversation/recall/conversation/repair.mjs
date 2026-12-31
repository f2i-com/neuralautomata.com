// Row-major [age, bank, channel]. Row 0 contains the youngest values.
const BANKS=64,ROWS=5,CHANNELS=48,COUNT=ROWS*BANKS;

function checkCells(cells){
  if(!(cells instanceof Float32Array)||cells.length!==COUNT*CHANNELS)
    throw new TypeError('Expected 5 × 64 cells with 48 float32 values each');
}

// Both damage patterns use the same number of cells. For bank damage,
// exhaust each shuffled bank from youngest to oldest before starting another.
export function damage(cells,percent,seed=1,pattern='scatter'){
  checkCells(cells);
  if(!Number.isFinite(percent)||percent<0||percent>100)throw new RangeError('Expected a percentage from 0 to 100');
  if(!Number.isSafeInteger(seed))throw new RangeError('Expected an integer seed');
  if(pattern!=='scatter'&&pattern!=='banks')throw new RangeError('Expected scatter or banks');
  const grouped=pattern==='banks';
  const order=Array.from({length:grouped?BANKS:COUNT},(_,i)=>i);
  let state=seed>>>0;
  for(let i=order.length-1;i>0;i--){
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    // The product fits exactly in a JS number. Avoid a 32-bit shift here.
    const j=Math.floor(state*(i+1)/4294967296);
    [order[i],order[j]]=[order[j],order[i]];
  }
  const mask=new Uint8Array(COUNT);
  const n=Math.floor(COUNT*percent/100+.5);
  for(let i=0;i<n;i++){
    const index=grouped?order[Math.floor(i/ROWS)]+(i%ROWS)*BANKS:order[i];
    mask[index]=1;
    cells.fill(0,index*CHANNELS,(index+1)*CHANNELS);
  }
  return mask;
}

export function consolidate(cells,mask,limit=4){
  checkCells(cells);
  if(!(mask instanceof Uint8Array)||mask.length!==COUNT||mask.some(v=>v>1))
    throw new TypeError('Expected a binary mask of 320 cells');
  if(!Number.isSafeInteger(limit)||limit<0)throw new RangeError('Expected a nonnegative integer round limit');
  let remaining=mask.reduce((n,v)=>n+v,0),restored=0,steps=0;
  while(remaining&&steps<limit){
    const next=new Uint8Array(mask);
    let count=0;
    for(let i=0;i<COUNT;i++){
      if(!mask[i])continue;
      const younger=i-BANKS,older=i+BANKS;
      const src=younger>=0&&!mask[younger]?younger:older<COUNT&&!mask[older]?older:-1;
      if(src<0)continue;
      // Only a cell valid at the start of this round can be a donor.
      // The writes below therefore never change another donor's values.
      cells.copyWithin(i*CHANNELS,src*CHANNELS,(src+1)*CHANNELS);
      next[i]=0;
      count++;
    }
    if(!count)break;
    mask.set(next);
    remaining-=count;
    restored+=count;
    steps++;
  }
  return {steps,restored,remaining};
}
