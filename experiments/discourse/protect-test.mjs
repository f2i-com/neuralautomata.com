// Run with Node from the repository or from the extracted research kit.
import assert from 'node:assert/strict';
import {createLedger,dumpLedger,restoreLedger,invalidate,repairCurrent,quietStep,protectedTurn} from './protect.mjs';
import {recall} from './model.mjs';
import {applyTurn} from './turns.mjs';
import {consolidate} from '../recall/repair.mjs';

const width=48,rows=5;
const cell=(cells,i)=>cells.subarray(i*width,(i+1)*width);
const column=(banks,b)=>Array.from({length:rows},(_,r)=>r*banks+b);
function erase(cells,mask,indices){
  for(const i of indices){
    cell(cells,i).fill(0);
    mask[i]=1;
  }
}

function board(banks){
  const guard=createLedger(banks),mask=new Uint8Array(rows*banks);
  const cells=Float32Array.from({length:mask.length*width},(_,i)=>1+i);
  guard.valid.fill(1);
  for(let b=0;b<banks;b++){
    guard.current[b]=100+b;
    for(const i of column(banks,b))guard.revision[i]=100+b;
  }
  return {cells,mask,guard};
}

// Every input channel has a distinct value. Verify the complete state at
// each tick, so an in-place cascade cannot masquerade as four local steps.
function shifts(banks){
  const {cells,mask,guard}=board(banks);
  const original=cells.slice(),current=guard.current.slice();
  for(let tick=1;tick<=5;tick++){
    quietStep(cells,mask,guard);
    for(let row=0;row<rows;row++){
      const source=Math.max(0,row-tick),page=banks*width;
      assert.deepEqual(cells.subarray(row*page,(row+1)*page),original.subarray(source*page,(source+1)*page));
    }
    assert.equal(guard.quiet,tick);
    assert.deepEqual(guard.current,current);
    assert.ok(guard.revision.every((v,i)=>v===current[i%banks]));
    assert.ok(guard.valid.every(Boolean));
    assert.ok(!mask.some(Boolean));
  }
}

// The first column has a new head, a stale value and a hole. The second
// has no surviving head. A shift advances the first column's payload and
// metadata together, leaving the second column's surviving rows in place.
function damagedShift(banks){
  const {cells,mask,guard}=board(banks);
  const left=column(banks,0),right=column(banks,1);
  guard.revision[left[1]]--;
  erase(cells,mask,[left[2],right[0]]);
  invalidate(guard,mask);
  const before=structuredClone({cells,mask,guard});
  quietStep(cells,mask,guard);
  for(const [row,i] of [...left.entries(),...right.entries()]){
    const src=i%banks===0&&row>0?i-banks:i;
    assert.deepEqual(cell(cells,i),cell(before.cells,src));
    assert.equal(mask[i],before.mask[src]);
    assert.equal(guard.valid[i],before.guard.valid[src]);
    assert.equal(guard.revision[i],before.guard.revision[src]);
  }
}

// Exhaust the 32 erasure masks for one column. After round r a hole can
// only have been filled by a survivor at distance at most r.
function donors(banks){
  const b=banks-1,positions=column(banks,b);
  for(let bits=0;bits<32;bits++){
    const {cells,mask,guard}=board(banks);
    const survivor=positions.filter((_,r)=>!(bits&(1<<r)));
    const original=cells.slice();
    erase(cells,mask,positions.filter(i=>!survivor.includes(i)));
    invalidate(guard,mask);
    for(let round=0;round<=4;round++){
      if(round)repairCurrent(cells,mask,guard,1);
      for(const i of positions){
        const possible=survivor.filter(src=>Math.abs(i-src)<=round*banks);
        assert.equal(mask[i],Number(!possible.length),[banks,bits,round,i].join('/'));
        assert.equal(guard.valid[i],Number(!!possible.length));
        if(!possible.length){
          assert.ok(cell(cells,i).every(v=>v===0));
          continue;
        }
        assert.equal(guard.revision[i],guard.current[b]);
        const src=possible.find(j=>original[j*width]===cells[i*width]);
        assert.notEqual(src,undefined,'Repair crossed a bank or used an updated cell too soon');
        assert.deepEqual(cell(cells,i),cell(original,src));
      }
    }
    for(let i=0;i<mask.length;i++)if(i%banks!==b){
      assert.equal(mask[i],0);
      assert.deepEqual(cell(cells,i),cell(original,i));
    }
  }
}

// A surviving older value is not evidence of the latest write. A current
// donor on the other side must win, even if the stale row is younger.
function stale(banks){
  for(const fresh of [false,true]){
    const {cells,mask,guard}=board(banks);
    const [a,b,c,d,e]=column(banks,0);
    guard.revision[b]=guard.current[0]-1;
    guard.revision[d]=guard.current[0]-(fresh?0:1);
    const expected=cell(cells,d).slice();
    erase(cells,mask,[a,c,e]);
    invalidate(guard,mask);
    repairCurrent(cells,mask,guard);
    assert.equal(mask[c],Number(!fresh));
    if(fresh){
      assert.deepEqual(cell(cells,c),expected);
      assert.equal(guard.revision[c],guard.current[0]);
    }else assert.ok(!cell(cells,c).some(Boolean));
  }
}

for(const banks of [16,64]){
  shifts(banks);
  damagedShift(banks);
  donors(banks);
  stale(banks);
}

const lex={names:['Mira','Niko'],values:['teal','orange','gold','blue'],focus:null};
const fact=(person,value)=>({kind:'teach',ref:false,ids:[12+person,7,20+value,2]});
const query=person=>({kind:'ask',ref:false,ids:[4,5,12+person,6,3]});
const model=await recall();

async function illegalWinners(){
  for(const gates of [[.49,.1],[.98,.98],[.97,NaN]]){
    model.reset();
    const guard=createLedger(16),mask=new Uint8Array(80);
    // Substitute only the write gates after the neural update.
    async function ambiguous(...args){
      const result=await applyTurn(...args);
      model.writes.fill(0);
      model.writes.set(gates);
      return {...result,bank:0,power:model.writes[0]};
    }
    await assert.rejects(protectedTurn(ambiguous,model,fact(0,0),lex,true,mask,false,guard,1,true),/uncertain write route/i);
  }
}

async function portable(){
  // Same checkpoint, two writes, same erasure. With no protection, nearest
  // neighbour copying restores the previous preference after top-row loss.
  const mask=new Uint8Array(80),guard=createLedger(16);
  model.reset();
  await applyTurn(model,fact(0,0),lex,true,mask);
  const raw=await applyTurn(model,fact(0,1),lex,false,mask);
  assert.equal((await applyTurn(model,query(0),lex,false,mask)).word,'orange');
  erase(model.cells,mask,[raw.bank]);
  consolidate(model.cells,mask);
  assert.equal((await applyTurn(model,query(0),lex,false,mask)).word,'teal');

  model.reset();
  let revision=0;
  const teach=(p,v,last=true)=>protectedTurn(applyTurn,model,fact(p,v),lex,revision===0,mask,false,guard,++revision,last);
  async function ask(p,word,adaptive=false){
    // An explicit name can update conversational focus. All other persistent
    // state, including the mask and revision metadata, must survive the read.
    const saved=model.snapshot(),holes=mask.slice(),before=structuredClone(guard);
    const result=await protectedTurn(applyTurn,model,query(p),lex,false,mask,adaptive,guard,revision,false);
    assert.equal(result.word,word);
    assert.equal(!!result.unavailable,word==='Unavailable');
    assert.deepEqual(mask,holes);
    assert.deepEqual(guard,before);
    assert.deepEqual(model.snapshot(),{...saved,focus:Array.from(model.focus)});
  }
  await teach(0,0);
  const {bank}=await teach(0,1);
  assert.equal(bank,raw.bank);
  assert.equal(guard.quiet,8);
  const positions=column(16,bank);
  erase(model.cells,mask,[bank]);
  invalidate(guard,mask);
  await ask(0,'Needs repair');
  await ask(0,'orange',true);
  const focused=model.snapshot();
  const pronoun={kind:'ask',ref:true,ids:[4,5,79,6,3]};
  const reply=await protectedTurn(applyTurn,model,pronoun,lex,false,mask,true,guard,revision,false);
  assert.equal(reply.word,'orange');
  assert.deepEqual(model.snapshot(),focused);
  repairCurrent(model.cells,mask,guard);
  assert.equal(mask[bank],0);
  await ask(0,'orange');

  // Three rapid changes in one message. Settle only after the last write.
  await teach(0,2,false);
  await teach(0,0,false);
  assert.equal(guard.quiet,8);
  await teach(0,3);
  assert.equal(guard.quiet,12);
  assert.equal(guard.current[bank],5);
  for(const i of positions){
    assert.equal(guard.valid[i],1);
    assert.equal(guard.revision[i],5);
    assert.deepEqual(cell(model.cells,i),cell(model.cells,bank));
  }
  await ask(0,'blue');

  erase(model.cells,mask,positions);
  invalidate(guard,mask);
  await ask(0,'Unavailable');
  await ask(0,'Unavailable',true);
  await teach(1,2);
  repairCurrent(model.cells,mask,guard);
  assert.equal(guard.current[bank],5);
  assert.ok(positions.every(i=>mask[i]&&!guard.valid[i]));
  await ask(0,'Unavailable',true);
  await ask(1,'gold');
  await teach(0,1);
  assert.equal(guard.current[bank],7);
  await ask(0,'orange');
  await ask(1,'gold');

  // Interrupt a later write before the four quiet steps. Erasing the
  // newest cell leaves four surviving copies of the previous answer.
  // These are still present, but none qualifies as a current donor.
  await teach(0,3,false);
  erase(model.cells,mask,[bank]);
  invalidate(guard,mask);
  assert.ok(positions.slice(1).every(i=>!mask[i]&&guard.valid[i]&&guard.revision[i]===7));
  repairCurrent(model.cells,mask,guard);
  assert.equal(mask[bank],1);
  await ask(0,'Unavailable');
  await ask(0,'Unavailable',true);
}

for(const v of [3,4]){
  const n=v===3?16:64,mask=new Uint8Array(5*n),ledger=createLedger(n);
  ledger.current[0]=1;ledger.quiet=4;
  for(const i of column(n,0))ledger.revision[i]=1;
  mask[n]=1;invalidate(ledger,mask);
  const data=JSON.parse(JSON.stringify(dumpLedger(ledger,v)));
  const restore=value=>restoreLedger(value,v,1,mask);
  assert.deepEqual(restore(data),ledger);
  for(const change of [s=>s.schema++,s=>s.model='other',s=>s.valid.pop(),s=>s.revision.pop(),
    s=>s.current[0]=2,s=>s.current[0]=-1,s=>s.revision[0]=0,s=>s.valid[n]=1,
    s=>s.quiet=8,s=>s.quiet=2,s=>s.valid[0]=0,s=>s.current[0]=NaN]){
    const wrong=structuredClone(data);change(wrong);
    assert.throws(()=>restore(wrong));
  }
  assert.throws(()=>restore(null));
}
try{
  await illegalWinners();
  await portable();
}finally{model.dispose()}
console.log('Protection passed exact shifts, 64 mask cases, stale donors, weak and tied writes, portable reads and targeted recovery.');
