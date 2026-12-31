import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createRuntime} from '../../zipp/src/runtime.mjs';
import {study as evolution} from './evolution.mjs';
import {study as language} from './language.mjs';
import {study as ecosystem} from './ecosystem.mjs';
import {study as collective} from './collective.mjs';
import {study as civilisation} from './civilisation.mjs';

const bytes=readFileSync(new URL('../../zipp/wasm/kernels.wasm',import.meta.url));
const runtimes=await Promise.all(['wasm','cpu-js'].map(backend=>createRuntime({backend,wasmBytes:bytes})));
const record=process.argv.includes('--record');
const sum=arr=>arr.reduce((s,v)=>s+v,0);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' differs from '+b);
const rounded=x=>Number(x.toFixed(6));
const code=m=>m.send.map(row=>Math.max(...row)>.5?['plus','cross','equals'][row.indexOf(Math.max(...row))]:'undecided');
const walks=new Map(),codes=new Set();
const checks={
  evolution:{
    labels:['generation','selection_total','random_total','selection_this_field','random_this_field','selection_mean_food_weight','random_mean_food_weight'],
    row(m){
      const [a,b]=m.teams;
      const mean=team=>sum(team.genes.map(row=>row[0]))/32;
      return [Math.max(1,Math.ceil(m.tick/12)),a.total,b.total,a.harvest,b.harvest,mean(a),mean(b)];
    },
    state:m=>m.teams,
    verify(m){
      const [a,b]=m.teams;
      if(m.tick<=12)assert.deepEqual(a,b);
      for(const team of m.teams){
        assert.equal(sum(team.fruit)+team.harvest,180);
        assert.equal(sum(team.agents.map(u=>u.eaten)),team.harvest);
        assert.equal(sum(team.harvests)+(m.tick%12===0?0:team.harvest),team.total);
        for(const a of team.agents)if(a.trail.length>1){
          const delta=Math.abs(a.pos-a.trail.at(-2));
          assert.ok([1,29,30,690].includes(delta));
        }
      }
    }
  },
  language:{
    labels:['games','correct','expected_accuracy','circle','square','triangle'],
    row:m=>[m.tick*48,m.correct,rounded(m.accuracy),...code(m)],
    state:m=>[m.weights,m.send,m.read,m.history,m.correct],
    verify(m){
      for(const row of [...m.send,...m.read])close(sum(row),1);
      assert.ok(m.accuracy<=.8854+1e-8&&m.accuracy>0);
      if(m.feedback==='off'){
        assert.ok(m.weights.every(w=>w===0));
        close(m.accuracy,1/3);
      }
      if(m.channel==='noise')close(m.accuracy,1/3);
      if(m.tick===48&&m.channel==='clear'&&m.feedback==='on'){
        close(m.accuracy,.8854);
        assert.equal(new Set(code(m)).size,3);
        codes.add(code(m).join(' '));
      }
    }
  },
  ecosystem:{
    labels:['grazers','hunters','hunters_right','first_hunter_right','eaten_grazers','growing_back'],
    row:m=>[m.prey.at(-1),m.hunters.at(-1),m.east,m.arrival,m.kills,m.grass.filter(Boolean).length],
    state:m=>[m.animals,m.grass,m.meals,m.hunger,m.kills,m.east,m.arrival,m.prey,m.hunters],
    verify(m){
      let prey=0,predators=0,east=0;
      m.animals.forEach((v,i)=>{
        if(!v)return;
        assert.equal(m.walls[i],0);
        if(v===1)prey++;
        else{
          assert.equal(v,2);
          predators++;
          if(i%48>24)east++;
        }
      });
      assert.equal(m.prey.at(-1),prey);
      assert.equal(m.hunters.at(-1),predators);
      assert.equal(m.east,east);
      if(m.passage==='wall'){assert.equal(east,0);assert.equal(m.arrival,null)}
      if(m.tick===144&&m.regrow==='16')assert.equal(predators,0);
      if(m.tick===144&&m.regrow==='4'&&m.passage==='gate')assert.ok(m.arrival!==null);
    }
  },
  collective:{
    labels:['required_passages','best_map','all_notes','first_all_notes','first_complete_map','exchanges'],
    row:m=>[m.route.length,m.best,m.pooled,m.pooledAt,m.solved,m.meetings],
    state:m=>[m.positions,m.maps,m.travelled,m.best,m.pooled,m.meetings,m.leader],
    verify(m){
      const key=m.count+'-'+m.seed+'-'+m.tick;
      if(m.share==='meet')walks.set(key,m.positions);
      else{assert.deepEqual(m.positions,walks.get(key));assert.equal(m.meetings,0)}
      assert.ok(m.best<=m.pooled&&m.pooled<=m.route.length);
      if(!m.tick){
        // Walk the reference route in order. A route may only follow a
        // doorway incident to the current room and finish at the exit.
        let at=0;
        for(const j of m.route){
          const [a,b]=m.edges[j];
          assert.ok(at===a||at===b);
          at=at===a?b:a;
        }
        assert.equal(at,199);
      }
      if(m.solved!==null){
        assert.ok(m.pooledAt!==null&&m.pooledAt<=m.solved);
        for(const j of m.route)assert.equal(m.maps[m.leader*199+j],1);
      }
      if(m.tick===160&&m.count==='48')assert.equal(m.solved!==null,m.share==='meet');
    }
  },
  civilisation:{
    labels:['possible_meals','local_meals','other_meals','local_trades_today','other_trades_today','local_repeat_trades','other_repeat_trades','units_harvested_per_map'],
    row(m){
      const [a,b]=m.worlds;
      return [169*m.tick,2*a.total,2*b.total,a.trades.length,b.trades.length,a.repeat,b.repeat,m.produced];
    },
    state:m=>[m.worlds,m.stock,m.produced],
    verify(m){
      for(const [s,w] of m.worlds.entries()){
        const stock=m.stock.subarray(s*169,(s+1)*169);
        assert.ok(stock.every(v=>v>=0));
        assert.equal(sum(stock)+4*w.total,m.produced);
        assert.equal(sum(w.times),w.total*2);
        const used=new Set();
        for(const [i,j] of w.trades){
          assert.equal(m.crop[i],-m.crop[j]);
          assert.ok(!used.has(i)&&!used.has(j));
          used.add(i);used.add(j);
          const d=Math.abs(i%13-j%13)+Math.abs(Math.floor(i/13)-Math.floor(j/13));
          assert.ok(d<=(s?Number(m.reach):1));
        }
      }
      if(m.reach==='1')assert.deepEqual(m.worlds[0],m.worlds[1]);
    }
  }
};
function configurations(study){
  return study.controls.reduce((items,[key,,list])=>items.flatMap(opts=>list.map(([v])=>({...opts,[key]:v}))),[{}]);
}
async function test(study){
  const spec=checks[study.id],settings=configurations(study);
  const rows=[[...study.controls.map(([key])=>key),'step',...spec.labels]];
  const models=await Promise.all([null,...runtimes].map(rt=>study.create(rt)));
  try{
    for(const m of models){
      assert.throws(()=>m.reset({seed:'0'}),RangeError);
      const pending=m.step();
      m.reset({seed:'2'});
      await pending;
      assert.equal(m.tick,0);
    }
    const end=study.jumps.at(-1),sample=[0,...study.jumps];
    for(const options of settings){
      for(const m of models)m.reset(options);
      const [base,...graphs]=models;
      for(let t=0;t<=end;t++){
        assert.equal(base.tick,t);
        spec.verify(base);
        for(const graph of graphs){
          assert.equal(graph.tick,t);
          assert.deepEqual(spec.state(graph),spec.state(base));
        }
        if(sample.includes(t)){
          const frame=study.view(base);
          assert.equal(frame.values.length,3);
          assert.ok(frame.legend&&frame.left&&frame.right&&frame.finding);
          const [w,h,data]=frame.pixels;
          assert.equal(w,2*h);
          assert.equal(data.length,w*h*4);
          for(let k=3;k<data.length;k+=4)assert.equal(data[k],255);
          for(const graph of graphs)assert.deepEqual(study.view(graph),frame);
          rows.push([...Object.values(options),t,...spec.row(base)]);
        }
        await Promise.all(models.map(m=>m.step()));
      }
      for(const m of models)assert.equal(m.tick,end);
    }
    if(study===language)assert.equal(codes.size,5);
    const url=new URL('./'+study.id+'.csv',import.meta.url);
    const csv=rows.map(r=>r.join(',')).join('\n')+'\n';
    if(record)writeFileSync(url,csv);
    assert.equal(readFileSync(url,'utf8').replaceAll('\r\n','\n'),csv);
    console.log(study.title,settings.length,'settings ×',end,'steps agree across portable, WASM and CPU JS.');
  }finally{
    for(const m of models)m.dispose();
    for(const rt of runtimes)assert.equal(rt.residentBytes(),0);
  }
}
try{
  for(const study of [evolution,language,ecosystem,collective,civilisation])await test(study);
}finally{for(const rt of runtimes)rt.dispose()}
