import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRuntime} from '../../zipp/src/runtime.mjs';
import {create} from './contradiction.mjs';
import {decide} from './contradiction-policy.mjs';
import {fit} from './contradiction-weights.mjs';

const wasmBytes=readFileSync(new URL('../../zipp/wasm/kernels.wasm',import.meta.url));
const cache=[];
for(const backend of ['portable','wasm','cpu-js']){
  const runtime=backend==='portable'?null:await createRuntime({backend,wasmBytes});
  const lab=await create(runtime);
  let index=0;
  async function check(action,answer,opts){
    await lab.act(action,opts);
    const result=await lab.view();
    assert.equal(result.answer,answer);
    assert.ok(result.candidates.length<=2);
    assert.ok(result.candidates.every(c=>c.score>=0&&c.score<=1));
    assert.equal(result.bytes,result.candidates.length*965);
    const stable={...result,candidates:result.candidates.map(c=>({...c,score:c.score.toFixed(4)})),
      confidence:result.confidence?.toFixed(4)};
    if(backend==='portable')cache.push(stable);
    else assert.deepEqual(stable,cache[index]);
    index++;
    return result;
  }
  try{
    await lab.reset();
    const start=await lab.view();
    assert.equal(start.answer,'mint tea');
    assert.equal(start.person,'Ivy');
    assert.equal(start.baseline,start.answer);
    assert.deepEqual(start,await lab.view());
    let r=await check('conflict','Disputed');
    assert.equal(r.suggestion,'Defer');
    assert.equal(r.status,'disputed');
    assert.deepEqual(r.candidates.map(c=>c.source),['Zoe','Sam']);
    assert.ok(r.candidates.every(c=>c.score>.9&&c.status==='active'));
    r=await check('replay','Disputed');
    assert.equal(r.discarded,0);
    assert.match(r.note,/Duplicate/);
    r=await check('correct','apple pie');
    assert.deepEqual(r.candidates.map(c=>c.status),['superseded','active']);
    r=await check('replay','apple pie');
    assert.equal(r.baseline,'mint tea');
    r=await check('damage','apple pie');
    assert.equal(r.candidates[1].word,'apple pie');
    r=await check('erase','Unavailable');
    assert.equal(r.confidence,null);
    assert.equal(r.candidates[0].status,'superseded');
    assert.equal(r.candidates[1].status,'erased');
    r=await check('replay','Unavailable');
    assert.equal(r.baseline,'mint tea');
    r=await check('report','Unavailable',{source:'Kai',value:'pears',time:1});
    assert.match(r.note,/blocks/);
    assert.equal(r.discarded,0);
    r=await check('correct','warm bread',{value:'warm bread',time:4});
    assert.equal(r.discarded,1);
    r=await check('report','Disputed',{source:'Kai',value:'cocoa',time:5});
    assert.equal(r.discarded,2);
    r=await check('report','Disputed',{source:'Liv',value:'honey',time:6});
    assert.equal(r.discarded,3);
    assert.deepEqual(r.candidates.map(c=>c.word),['warm bread','honey']);
    await check('report','Disputed',{source:'Liv',value:'sugar',time:7});
    r=await check('correct','mint tea',{value:'mint tea',time:8});
    assert.equal(r.status,'current');
    await check('correct','mint tea',{value:'stale report',time:6});
    await check('report','rice pudding',{person:'Mika',source:'Liv',time:9,value:'rice pudding'});
    r=await check('report','rice pudding',{person:'Mika',source:'Kai',time:10,value:'rice pudding'});
    assert.equal(r.candidates.length,2);
    assert.ok(r.confidence>r.threshold);
    await check('select','mint tea',{person:'Ivy'});
    await check('select','rice pudding',{person:'Mika'});
    r=await check('correct','peaches',{value:'peaches',time:12});
    for(const input of [{source:'Mika',value:'pumpkin'},{source:'Neil',value:'cake',time:-1},
      {source:'Neil',value:'cake',time:Infinity},{source:'Neil',value:'tea and coffee'},
      {source:'Neil',value:'apple. Sam likes plums.'},{person:'',source:'Kai',value:'tea'}]){
      await assert.rejects(lab.act('report',input));
      assert.deepEqual(await lab.view(),r);
    }
    await check('reset','mint tea');
    for(let i=1;i<=7;i++)
      await check('report','fruit '+i,{person:'Person '+i,source:'Kai',value:'fruit '+i});
    await assert.rejects(lab.act('report',{person:'Extra',source:'Sam',value:'cake'}));
    for(let i=1;i<=7;i++){
      await check('select','fruit '+i,{person:'Person '+i});
      await check('correct','new fruit '+i,{value:'new fruit '+i});
    }
    await check('select','mint tea',{person:'Ivy'});
    await check('reset','mint tea');
    const pending=lab.act('conflict');
    await assert.rejects(lab.act('erase'));
    await pending;
    assert.equal((await lab.view()).status,'disputed');
    console.log('Contradiction',backend,index,'matched transitions');
  }finally{
    lab.dispose();
    runtime?.dispose();
    await assert.rejects(lab.view());
  }
}
const item={word:'figs',source:'A',time:1,reliability:.75,kind:'report',score:.99,status:'active'};
const weak={...item,word:'milk',source:'B',reliability:.5};
const strong={...item,reliability:.95};
assert.equal(decide([strong,weak],1,fit).suggestion,'figs');
assert.equal(decide([item,{...weak,reliability:.75}],1,fit).suggestion,'Defer');
assert.equal(decide([item,{...weak,status:'erased'}],1,fit).answer,'Unavailable');
