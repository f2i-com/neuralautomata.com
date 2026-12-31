import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {traffic,positions,paths,comparison,ROUTES,LIMIT} from './index.mjs';
import {createRuntime} from '../../zipp/src/runtime.mjs';

const wasmBytes=readFileSync(new URL('../../zipp/wasm/kernels.wasm',import.meta.url));
const csvFile=new URL('./measurements.csv',import.meta.url);
const rows=['route_a,route_b,delay_b,recovery,first_a,first_b,delivered,failed,deliveries_per_step,firings,collisions,cooldown_drops,last_step'];
const counts=Array.from({length:9},()=>({delivered:0,fires:0,latency:0,successes:0}));
const crossing=paths[0].direct[6];

assert.equal(positions.length,87);
assert.equal(new Set(positions.map(p=>p.join(','))).size,positions.length);
for(const {direct,outer} of paths) {
  assert.equal(direct.length,25);
  assert.equal(outer.length,33);
  for(const route of [direct,outer]) {
    assert.equal(new Set(route).size,route.length);
    for(let i=1;i<route.length;i++) {
      const [x,y]=positions[route[i-1]], [u,v]=positions[route[i]];
      assert.equal(Math.max(Math.abs(x-u),Math.abs(y-v)),1);
    }
  }
}
assert.deepEqual(paths[0].direct.filter(id=>paths[1].direct.includes(id)),paths[0].direct.slice(6,19));
for(const side of [0,1]) for(const route of ['direct','outer']) {
  assert.ok(!paths[side].outer.some(id=>paths[1-side][route].includes(id)));
}

// Independent event calculation from the known lengths of this network.
// The shared trunk starts six hops after the sensors. An unimpeded outer
// copy reaches the rejoin eight ticks later than a direct copy.
function oracle({a,b,delay,recovery}) {
  const bothUseTrunk=a!=='outer' && b!=='outer';
  const collide=bothUseTrunk && delay===0;
  const late=bothUseTrunk && delay>0 && delay<=recovery;
  const arrival=[-1,-1];
  let fires=8, rejections=+late, tick=0;
  for(let i=0;i<2;i++) {
    const route=i===0?a:b, start=i===0?0:delay;
    const direct=route!=='outer';
    const passes=direct && !collide && !(i===1 && late);
    if(direct) {
      fires+=passes?21:2;
      if(passes)arrival[i]=start+24;
      tick=Math.max(tick,start+(passes?24:6));
    }
    if(route!=='direct') {
      const drop=passes && recovery===8;
      rejections+=+drop;
      if(!passes)arrival[i]=start+32;
      fires+=drop?25:29;
      tick=Math.max(tick,start+(drop?29:32));
    }
  }
  const delivered=arrival.filter(t=>t>=0).length;
  return {a,b,delay,recovery,arrival,delivered,failed:2-delivered,rate:delivered/LIMIT,
          fires,collisions:+collide,rejections,tick};
}

function checkMatchingState(live,plain) {
  for(const key of ['done','tick','rate','delivered','failed','fires','collisions','rejections']) {
    assert.equal(live[key],plain[key],key);
  }
  for(const key of ['state','cooldown','loss','trail','arrival','status']) {
    assert.deepEqual(live[key],plain[key],key);
  }
}

async function sweep(backend) {
  const runtime=await createRuntime({backend,wasmBytes});
  const live=await traffic(runtime), plain=await traffic(null);
  let trials=0,steps=0;
  for(let delay=0;delay<=12;delay++) for(let recovery=0;recovery<=8;recovery++) {
    const matrix=comparison({delay,recovery});
    assert.equal(matrix.length,9);
    for (let index=0;index<matrix.length;index++) {
      const row=matrix[index];
      const expected=oracle({a:ROUTES[Math.floor(index/3)],b:ROUTES[index%3],delay,recovery});
      assert.deepEqual(row,expected);
      live.reset(row);
      plain.reset(row);
      checkMatchingState(live,plain);
      while(!live.done) {
        await live.step();
        await plain.step();
        assert.ok(live.tick<=LIMIT);
        checkMatchingState(live,plain);
        steps++;
      }
      for(const key of Object.keys(expected)) assert.deepEqual(live[key],expected[key],key);
      if(row.a!=='outer'&&row.b!=='outer') {
        assert.equal(live.loss[crossing],delay===0?3:delay<=recovery?2:0);
      }
      // Once complete, advancing must preserve the first arrival and timer.
      await live.step();
      checkMatchingState(live,plain);
      if(backend==='wasm') {
        rows.push([row.a,row.b,delay,recovery,...live.arrival,live.delivered,live.failed,
          live.rate.toFixed(10),live.fires,live.collisions,live.rejections,live.tick].join(','));
        const c=counts[index];
        c.delivered+=live.delivered;
        c.successes+=+(live.delivered===2);
        c.fires+=live.fires;
        c.latency+=Math.max(0,live.arrival[0])+Math.max(0,live.arrival[1]-delay);
      }
      trials++;
    }
  }
  assert.equal(trials,1053);
  live.reset();
  const pending=live.step();
  live.reset({a:'both',b:'outer',delay:12});
  await pending;
  assert.equal(live.tick,0);
  assert.deepEqual(live.status,['moving','waiting']);
  live.dispose();
  plain.dispose();
  runtime.dispose();
  console.log('Traffic',backend,trials,'trials and',steps,'state comparisons passed.');
}

await sweep('wasm');
await sweep('cpu-js');
const csv=rows.join('\n')+'\n';
if(process.argv.includes('--record')) writeFileSync(csvFile,csv);
assert.equal(readFileSync(csvFile,'utf8').replaceAll('\r\n','\n'),csv);
for(let i=0;i<counts.length;i++) {
  const c=counts[i];
  console.log(ROUTES[Math.floor(i/3)],ROUTES[i%3],c.delivered,'of 234 deliveries,',
    c.successes,'of 117 pairs, mean latency',(c.latency/c.delivered).toFixed(2),
    'mean firings',(c.fires/117).toFixed(2));
}
