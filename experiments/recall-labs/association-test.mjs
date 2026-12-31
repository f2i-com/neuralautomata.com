import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRuntime} from '../../zipp/src/runtime.mjs';
import {create,names} from './association.mjs';
import {graph,bind,record,cut,edges,spread,rank} from './association-graph.mjs';

const ids=names.map((_,i)=>i),network=graph();
const near=(a,b)=>assert(Math.abs(a-b)<1e-10,[a,b].join(' vs '));
assert.equal(network.bytes,264);
for(const i of ids)bind(network,i,32+i);
record(network,[32,32,33,34,33]);
assert.deepEqual(edges(network),[{a:0,b:1,weight:1},{a:0,b:2,weight:1},{a:1,b:2,weight:1}]);
record(network,[33,34],.5);
assert.deepEqual(edges(network).map(e=>e.weight),[.5,.5,1.5]);
assert.deepEqual(rank(spread(network,0,1),0),[1,2]);
assert.deepEqual(rank(spread(network,1,1),1),[2,0]);
assert.deepEqual(rank(spread(network,3),3),[]);
assert.deepEqual(rank(spread(network,0,1,1),0),[]);
assert.throws(()=>record(network,[33,255]));
assert.throws(()=>record(network,[33,64]));
assert.throws(()=>record(network,[33,34],Number.NaN));
assert.throws(()=>spread(network,-1));
assert.throws(()=>spread(network,0,4));
assert.throws(()=>spread(network,0,2,1.1));
assert.throws(()=>spread(network,0,2,-1));
bind(network,1,50);
assert.deepEqual(edges(network),[{a:0,b:2,weight:.5}]);
bind(network,5,32);
assert.deepEqual(edges(network),[]);
assert.equal(network.banks[0],255);
record(network,[32,34]);
cut(network,2,5);
assert.deepEqual(edges(network),[]);

const dense=graph();
for(const i of ids)bind(dense,i,i);
record(dense,ids);
for(const cue of ids)for(const alpha of [0,.35,.95,1])for(const hops of [1,2,3]){
  const mass=spread(dense,cue,hops,alpha);
  near(mass.reduce((x,y)=>x+y,0),1);
  const picks=rank(mass,cue);
  assert.equal(new Set(picks).size,picks.length);
  assert.equal(picks.length,alpha===1?0:3);
  assert(!picks.includes(cue));
}
record(dense,[1,4],0);
assert.deepEqual(edges(dense),[{a:1,b:4,weight:1}]);

const idsOf=view=>view.suggestions.map(r=>r.id);
const wasmBytes=readFileSync(new URL('../../zipp/wasm/kernels.wasm',import.meta.url));
let reference;
for(const backend of ['portable','cpu-js','wasm']){
  const runtime=backend==='portable'?null:await createRuntime({backend,wasmBytes});
  const lab=await create(runtime);
  try{
    await lab.reset({seed:'1',hops:'1',alpha:'0.35',decay:'1',cue:'0',preset:'chain'});
    const one=await lab.view();
    assert.deepEqual(idsOf(one),[1]);
    assert.equal(one.direct.word,'kiwi fruit');
    near(one.direct.score,.35);
    await lab.act('set',{hops:'2'});
    const two=await lab.view();
    assert.deepEqual(idsOf(two),[1,2]);
    near(two.direct.score,.56125);
    near(two.suggestions[1].score,.21125);
    assert.equal(two.suggestions[1].word,'moonlight');
    assert.deepEqual(two,await lab.view());
    if(!reference)reference=two;
    assert.deepEqual(two,reference);
    await lab.act('inspect',{inspect:'2'});
    const read=await lab.view();
    assert.deepEqual(read.direct,two.direct);
    assert.deepEqual(read.inspected,two.suggestions[1]);
    assert.deepEqual(read.edges,two.edges);
    await lab.act('cut',{a:1,b:2});
    const broken=await lab.view();
    assert.deepEqual(idsOf(broken),[1]);
    assert.equal(broken.direct.word,two.direct.word);
    await lab.act('add',{a:1,b:2});
    const reconnected=await lab.view();
    assert.deepEqual(reconnected.suggestions,two.suggestions);
    assert.equal(reconnected.episodes,5);
    await lab.act('add',{a:1,b:1});
    assert.deepEqual((await lab.view()).edges,reconnected.edges);
    await lab.act('set',{cue:3});
    const alone=await lab.view();
    assert.deepEqual(idsOf(alone),[]);
    near(alone.direct.score,1);
    await lab.act('set',{cue:0});
    for(const status of ['disputed','expired','missing']){
      await lab.act('status',{inspect:1,status});
      const filtered=await lab.view();
      assert.deepEqual(idsOf(filtered),[]);
      assert.equal(filtered.direct.word,two.direct.word);
      await lab.act('inspect',{inspect:1});
      assert.equal((await lab.view()).inspected.word,'Unavailable');
      await lab.act('set',{cue:1});
      const blocked=await lab.view();
      assert.equal(blocked.direct.word,'Unavailable');
      assert.deepEqual(idsOf(blocked),[]);
      await lab.act('status',{cue:0,inspect:1,status:'active'});
      assert.deepEqual((await lab.view()).suggestions,two.suggestions);
    }
    await lab.act('add',{a:2,b:0,decay:.5});
    const faded=await lab.view();
    assert.deepEqual(faded.edges.map(e=>e.weight),[.5,1,.5,.5,.5]);
    await assert.rejects(lab.reset({preset:'wrong'}));
    await assert.rejects(lab.act('set',{cue:8}));
    assert.deepEqual(await lab.view(),faded);
    await lab.reset({seed:33,preset:'cycle',hops:3});
    const cycle=await lab.view();
    near(cycle.people.reduce((s,r)=>s+r.score,0),1);
    assert.equal(cycle.suggestions.length,3);
    await lab.reset({seed:1,preset:'hub',cue:1});
    const hub=await lab.view();
    assert.equal(hub.suggestions.length,3);
    assert.equal(hub.direct.word,two.suggestions[0].word);
    await Promise.all([lab.reset(),lab.act('set',{cue:2}),lab.act('set',{cue:0})]);
    assert.deepEqual(await lab.view(),two);
  }finally{
    lab.dispose();
    if(runtime){
      assert.equal(runtime.residentBytes(),0);
      runtime.dispose();
    }
  }
  await assert.rejects(lab.view(),/closed/);
  console.log('Association',backend,'passed chain, cycle, hub, suppression, inspection and reset.');
}
