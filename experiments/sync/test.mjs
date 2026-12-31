import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createRuntime} from '../../zipp/src/runtime.mjs';
import {sync,MODES,SIDE,SIZE,STEPS} from './index.mjs';

const file=new URL('./measurements.csv',import.meta.url);
const wasmBytes=readFileSync(new URL('../../zipp/wasm/kernels.wasm',import.meta.url));
const samples=[0,1,8,16,32,48,68,80,120,160];
const header=['seed','mode','sites','links','steps',...samples.map(t=>'largest_at_'+t),
  'first_all_together','waits_total','final_phase0','final_phase1','final_phase2','final_phase3'];

// Independent edge list. Emit a pulse outwards along each undirected edge
// touched by a blinking cell. Then apply the four-state clock or wait.
function edges(mode){
  const list=[];
  if(mode==='off')return list;
  for(let y=0;y<SIDE;y++)for(let x=0;x<SIDE;x++){
    const i=y*SIDE+x;
    if(y+1<SIDE)list.push([i,i+SIDE]);
    const barrier=x===5&&(mode==='wall'||(mode==='gate'&&y!==6));
    if(x+1<SIDE&&!barrier)list.push([i,i+1]);
  }
  return list;
}
function oracle(row,links){
  const blocked=new Uint8Array(SIZE);
  for(const [a,b] of links){
    if(row[a]===1&&row[b]>=2)blocked[b]=1;
    if(row[b]===1&&row[a]>=2)blocked[a]=1;
  }
  return Uint8Array.from(row,(a,i)=>(a+1-blocked[i])%4);
}
const sum=a=>a.reduce((x,y)=>x+y,0);
let recorded;
for(const backend of ['wasm','cpu-js']){
  const rt=await createRuntime({backend,wasmBytes});
  const m=await sync(rt),local=await sync();
  const csv=[header.join(',')],stats={};
  const starts=new Map();
  try{
    for(const seed of [0,-5,1.5,4294967296])assert.throws(()=>m.reset({seed}),RangeError);
    assert.throws(()=>m.reset({mode:'bad'}),RangeError);
    const pending=m.step();
    m.reset({mode:'gate'});
    await pending;
    assert.equal(m.tick,0);
    assert.equal(m.mode,'gate');

    for(const mode of MODES){
      const links=edges(mode);
      assert.equal(links.length,{grid:264,gate:253,wall:252,off:0}[mode]);
      const locks=stats[mode]=[];
      for(let seed=1;seed<=32;seed++){
        m.reset({seed,mode});
        local.reset({seed,mode});
        if(!starts.has(seed))starts.set(seed,m.cells.slice());
        let row=starts.get(seed),first=null,total=0,pauses=0;
        const snapshots=[];
        for(let t=0;t<=STEPS;t++){
          const counts=[0,0,0,0];
          for(const phase of row)counts[phase]++;
          const largest=Math.max(...counts);
          if(largest===SIZE&&first===null)first=t;
          if(first!==null)assert.equal(largest,SIZE);
          if(mode==='off')assert.equal(largest,m.history[0]*SIZE);
          for(const copy of [m,local]){
            assert.deepEqual(copy.cells,row);
            assert.deepEqual(copy.counts,counts);
            assert.equal(copy.tick,t);
            assert.equal(copy.paused,pauses);
            assert.equal(copy.largest,largest);
            assert.equal(copy.agreement,largest/SIZE);
            assert.equal(copy.history.length,t+1);
            assert.equal(copy.history[t],copy.agreement);
            assert.equal(copy.locked,first);
          }
          if(samples.includes(t))snapshots.push(largest);
          if(t===STEPS)break;
          const next=oracle(row,links);
          pauses=next.reduce((n,x,i)=>n+(x===row[i]),0);
          total+=pauses;
          row=next;
          await m.step();
          await local.step();
        }
        await m.step();
        assert.equal(m.tick,STEPS);
        if(mode==='wall'){
          // Even without global synchrony both disconnected halves should
          // have locked separately on the seeds used in these trials.
          for(let i=0;i<SIZE;i++)assert.equal(row[i],row[i%SIDE<6?0:6]);
        }
        if(mode==='off')assert.equal(total,0);
        locks.push(first);
        csv.push([seed,mode,SIZE,links.length,STEPS,...snapshots,first??'',total,...m.counts].join(','));
      }
      const times=locks.filter(t=>t!==null);
      console.log('Fireflies',backend,mode,times.length,'of 32 synchronised by step 160.',
        times.length?'Mean step for those trials '+sum(times)/times.length:'');
    }
    assert.deepEqual(MODES.map(k=>stats[k][0]),[68,48,null,null]);
    const deltas=stats.grid.map((t,i)=>stats.gate[i]-t);
    const counts=[deltas.filter(x=>x<0).length,deltas.filter(x=>x===0).length,deltas.filter(x=>x>0).length];
    console.log('Gate faster, equal, slower',counts);
    const text=csv.join('\n')+'\n';
    if(backend==='wasm')recorded=text;
    else assert.equal(text,recorded);
  }finally{
    m.dispose();
    local.dispose();
    assert.equal(rt.residentBytes(),0);
    rt.dispose();
  }
}
if(process.argv.includes('--record'))writeFileSync(file,recorded);
assert.equal(readFileSync(file,'utf8').replaceAll('\r\n','\n'),recorded);
