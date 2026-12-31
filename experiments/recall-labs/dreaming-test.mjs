import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRuntime} from '../../zipp/src/runtime.mjs';
import {create,tracePool} from './dreaming.mjs';

const trace={person:0,value:0,bank:0,valid:true,power:.99,score:.95};
for(const reject of [{disputed:true},{valid:false},{power:.5},{score:.5},{value:7},{value:-1}]){
  assert.deepEqual(tracePool([{...trace,...reject}]),[]);
}
assert.deepEqual(tracePool([trace,{...trace,person:1}]),[]);
assert.deepEqual(tracePool([trace,{...trace,bank:1,value:1}]),[]);
const frozen=tracePool([trace]);
assert.deepEqual(frozen,[{person:0,value:0}]);
assert.throws(()=>{frozen[0].value=1});

const wasmBytes=readFileSync(new URL('../../zipp/wasm/kernels.wasm',import.meta.url));
let reference;
function stable(view){
  return view.rows.map(({ms,scores,...r})=>r);
}
for(const backend of ['portable','wasm','cpu-js']){
  const rt=backend==='portable'?null:await createRuntime({backend,wasmBytes});
  const d=await create(rt);
  try{
    await d.reset();
    const pristine=d.source(),initial=await d.view();
    assert.equal(initial.pool,4);
    assert.ok(initial.rows.every(r=>r.correct===3&&r.unavailable===1&&r.intrusions===0));
    assert.ok(initial.rows.every(r=>r.answers[0]==='Unavailable'));
    const untouched=d.source();
    untouched.cells.fill(0);
    initial.rows[0].answers[0]='fake';initial.names[0]='Fake';
    assert.deepEqual(d.source(),pristine);
    assert.equal((await d.view()).rows[0].answers[0],'Unavailable');
    await d.step();
    const once=await d.view();
    assert.equal(once.rows[3].event,'Jude ← pears from Mira');
    assert.equal(once.rows[3].answers[3],'pears');
    assert.equal(once.rows[3].intrusions,1);
    assert.equal(once.rows[3].highErrors,1);
    assert.equal(once.rows[1].copies,1024);
    for(let i=1;i<4;i++)await d.step();
    const final=await d.view();
    assert.deepEqual(final.rows.slice(0,4).map(r=>r.correct),[3,4,4,0]);
    assert.equal(final.rows[3].intrusions,4);
    assert.deepEqual(final.rows[3].answers,['tea','plums','rice','pears']);
    assert.ok(final.rows.slice(2).every(r=>r.writes===4&&r.tokens===20));
    assert.deepEqual(d.source(),pristine);
    reference??=stable(final);
    assert.deepEqual(stable(final),reference);
    assert.deepEqual(stable(await d.view()),reference);

    await d.reset({when:'before'});
    await d.step();
    const early=await d.view();
    assert.equal(early.pool,3);
    assert.ok(early.rows.every(r=>r.answers[0]==='Unavailable'));
    await d.reset({seed:3,when:'before',percent:75,pattern:'banks'});
    await d.step();
    const one=await d.view();
    assert.equal(one.pool,1);
    assert.ok(one.rows.every(r=>r.correct===1&&r.unavailable===3&&r.intrusions===0));
    await d.reset({when:'before',percent:100});
    await d.step();
    const none=await d.view();
    assert.equal(none.pool,0);
    assert.ok(none.rows.every(r=>r.writes===0&&r.unavailable===4&&r.intrusions===0));
    await d.reset();
    // Interrupt during the first asynchronous neural write. No old event
    // should bleed into the new scenario, even if it finishes processing.
    const pending=d.step();
    await Promise.resolve();
    const fresh=d.reset({seed:1,percent:0});
    await Promise.all([pending,fresh]);
    const stopped=await d.view();
    assert.equal(stopped.seed,1);
    assert.equal(stopped.step,0);
    assert.ok(stopped.rows.every(r=>r.correct===4&&r.writes===0));
    assert.deepEqual(d.source(),pristine);
    for(const bad of [{seed:-1},{percent:NaN},{percent:120},{pattern:'bad'},{when:'other'}]){
      await assert.rejects(d.reset(bad));
    }
    if(!rt){
      await d.reset();
      for(let i=0;i<4;i++)await d.step();
      assert.deepEqual(stable(await d.view()),reference);
      for(let i=4;i<65;i++)await d.step();
      const limit=await d.view();
      assert.equal(limit.step,64);
      assert.equal(limit.rows[3].intrusions,4);
      assert.deepEqual(d.source(),pristine);
    }
    await d.reset();
    const writing=d.step();
    await Promise.resolve();
    await Promise.all([writing,d.dispose()]);
    assert.equal(d.source(),null);
    assert.equal(await d.view(),undefined);
  }finally{
    await d.dispose();
    if(rt){
      assert.equal(rt.residentBytes(),0);
      rt.dispose();
    }
  }
  console.log('Dreaming',backend,'checked guarded reads, replay, intrusion, isolation, timing of damage and cancellation.');
}
