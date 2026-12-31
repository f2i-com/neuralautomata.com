import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createRuntime} from '../../zipp/src/runtime.mjs';
import './train.mjs';
import {study as selective,choose} from './selective.mjs';
import {study as transplant} from './transplant.mjs';
import {study as distributed} from './distributed.mjs';
import {study as sleep} from './sleep.mjs';
import {study as adaptive} from './adaptive.mjs';
import {KEYS,CELLS,PROBE} from './memory.mjs';

const bytes=readFileSync(new URL('../../zipp/wasm/kernels.wasm',import.meta.url));
const runtimes=await Promise.all(['wasm','cpu-js'].map(backend=>createRuntime({backend,wasmBytes:bytes})));
const record=process.argv.includes('--record');

function configurations(study){
  let items=[{}];
  for(const [name,,levels] of study.controls){
    if(name==='seed')continue;
    items=items.flatMap(item=>levels.map(([value])=>({...item,[name]:value})));
  }
  return items;
}
function save(study,data){
  const text=data.map(row=>row.join(',')).join('\n')+'\n';
  const file=new URL(study.id+'.csv',import.meta.url);
  if(record)writeFileSync(file,text);
  assert.equal(readFileSync(file,'utf8').replaceAll('\r\n','\n'),text);
}
function checkView(study,m){
  const frame=study.view(m),[w,h,data]=frame.pixels;
  assert.equal(data.length,4*w*h);
  assert.equal(frame.values.length,3);
  assert.ok(frame.legend&&frame.finding&&frame.left&&frame.right);
  for(let i=3;i<data.length;i+=4)assert.equal(data[i],255);
}

// Independent signed vote in each square. Use explicit ties and abstentions,
// with no neural weights, neighbourhood lookup, batch logic or padding.
function reference(arm,skip){
  const next=arm.bits.slice();
  for(let key=0;key<64;key++)for(let y=0;y<4;y++)for(let x=0;x<4;x++){
    const start=128*key+32*y+8*x;
    if(skip&&!arm.bits.subarray(start,start+8).includes(0))continue;
    for(let b=0;b<8;b++){
      const i=start+b;
      let sum=arm.bits[i];
      if(x>0)sum+=arm.bits[i-8];
      if(x<3)sum+=arm.bits[i+8];
      if(y>0)sum+=arm.bits[i-32];
      if(y<3)sum+=arm.bits[i+32];
      if(sum)next[i]=Math.sign(sum);
    }
  }
  return next;
}
function checkSetup(m){
  for(let k=0;k<KEYS;k++)assert.notEqual(m.original[k],m.other[k]);
  const {id,L,R,count}=m;
  if(id==='transplant'){
    for(const a of [L,R])assert.equal(CELLS-a.correctCells,count);
    assert.equal(L.donor,count/16);
  }else{
    if(id==='distributed'){
      assert.equal(R.ready,CELLS-count);
      for(let i=0;i<CELLS;i++)if(L.bytes[i]>=0)assert.equal(L.bytes[i],R.bytes[i]);
    }else{
      assert.deepEqual(L.bits,R.bits);
      if(id==='sleep'){
        assert.equal(L.correctCells,CELLS-count);
        for(let i=0;i<CELLS;i++){
          const mismatch=L.bytes[i]^m.original[i>>4];
          assert.equal(mismatch&(mismatch-1),0);
        }
      }else assert.equal(L.ready,64*m.writers);
    }
  }
}
function checkEnd(m){
  for(const arm of [m.L,m.R]){
    let hits=0,fromDonor=0;
    for(let k=0;k<KEYS;k++){
      const value=arm.bytes[k*16+PROBE];
      hits+=value===m.original[k];
      fromDonor+=value===m.other[k];
      if(m.id==='distributed'){
        const group=arm.bytes.subarray(k*16,k*16+16);
        assert.ok(group.every(n=>n===value));
      }
    }
    assert.equal(hits,arm.own);
    assert.equal(fromDonor,arm.donor);
    if(m.id==='transplant')assert.equal(hits+fromDonor,64);
  }
  if(m.id==='sleep')assert.equal(m.L.work,0);
  if(m.id==='adaptive'){
    assert.ok(m.L.work>m.R.work);
    if(!m.percent){
      assert.equal(m.L.correctCells,CELLS);
      assert.deepEqual(m.L.bits,m.R.bits);
    }
  }
}

async function memoryChecks(study){
  const portable=await study.create();
  const engines=await Promise.all(runtimes.map(rt=>study.create(rt)));
  const fields=study.controls.map(c=>c[0]);
  const table=[[...fields,'step','left_correct','right_correct','left_donor','right_donor',
    'left_empty','right_empty','left_updates','right_updates','left_filled_cells','right_filled_cells']];
  for(const config of configurations(study)){
    for(let seed=1;seed<=16;seed++){
      const opts={...config,seed:String(seed)},m=portable;
      await m.reset(opts);
      checkSetup(m);
      const compare=seed===1?engines:[];
      for(const engine of compare)await engine.reset(opts);
      for(let t=0;t<=12;t++){
        if(t){
          const [L,R]=[m.L,m.R],prev=R.work;
          const a=compare.length&&study!==sleep?reference(L,false):L.bits;
          const b=compare.length?reference(R,study===adaptive):null;
          const jobs=study===adaptive?CELLS-R.ready:CELLS;
          await m.step();
          assert.equal(R.work-prev,jobs);
          if(compare.length){
            assert.deepEqual(L.bits,a);
            assert.deepEqual(R.bits,b);
          }
          for(const engine of compare)await engine.step();
        }
        assert.equal(m.tick,t);
        for(const engine of compare){
          assert.equal(engine.tick,m.tick);
          for(const arm of ['L','R'])assert.deepEqual(engine[arm],m[arm]);
        }
        if(seed===1&&t===study.initial)checkView(study,m);
        if([0,1,6,12].includes(t)){
          const {L,R}=m;
          table.push([...fields.map(name=>opts[name]),t,L.own,R.own,
            ...(study===transplant?[L.donor,R.donor]:['','']),L.blank,R.blank,L.work,R.work,L.ready,R.ready]);
        }
      }
      checkEnd(m);
    }
  }
  save(study,table);
  console.log(study.id,(table.length-1)/4,'runs, all settings checked on both Zipp backends.');
  for(const m of [portable,...engines])m.dispose();
}

async function gateChecks(){
  const m=await selective.create();
  const engines=await Promise.all(runtimes.map(rt=>selective.create(rt)));
  const csv=[['distance','cost_pp','pairs','step','all_reads','gate_reads','all_correct','gate_correct','possible','all_mean_tv','gate_mean_tv']];
  for(const config of configurations(selective)){
    const {distance,cost}=config;
    const cap=choose(+distance,+cost),pairs=64;
    let all=0,gate=0,a=0,b=0;
    for(let seed=1;seed<=pairs;seed++){
      const opts={...config,seed:String(seed)};
      await m.reset(opts);
      const compare=seed===1?engines:[];
      for(const e of compare)await e.reset(opts);
      for(let t=1;t<=10;t++){
        await m.step();
        if(t<3||cap===0)assert.equal(m.gate.tv,0);
        if(t<3||cap===3)assert.equal(m.gate.tv,m.all.tv);
        for(const e of compare){
          await e.step();
          assert.equal(e.tick,t);
          assert.equal(e.cap,cap);
          for(const arm of ['all','gate']){
            assert.equal(e[arm].hits,m[arm].hits);
            for(let i=0;i<64;i++)assert.ok(Math.abs(e[arm].effects[i]-m[arm].effects[i])<0.0001);
          }
        }
      }
      if(seed===1)checkView(selective,m);
      all+=m.all.hits;gate+=m.gate.hits;
      a+=m.all.tv;b+=m.gate.tv;
    }
    csv.push([distance,cost,pairs,10,3,cap,all,gate,pairs*2,(a/pairs).toFixed(6),(b/pairs).toFixed(6)]);
  }
  save(selective,csv);
  console.log('selective',(csv.length-1)*64,'runs, all settings checked on both Zipp backends.');
  for(const item of [m,...engines])item.dispose();
}
try{
  await gateChecks();
  for(const study of [transplant,distributed,sleep,adaptive])await memoryChecks(study);
  for(const rt of runtimes)assert.equal(rt.residentBytes(),0);
}finally{
  for(const rt of runtimes)rt.dispose();
}
