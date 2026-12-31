import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createRuntime} from '../../zipp/src/runtime.mjs';
import {network} from './common.mjs';
import {gates} from './logic-net.mjs';
import {study as compression,unpack} from './compression.mjs';
import {study as worlds,compare} from './worlds.mjs';
import {study as circuits} from './circuits.mjs';
import {study as morph} from './morph.mjs';
import {study as repair} from './repair.mjs';

const wasmBytes=readFileSync(new URL('../../zipp/wasm/kernels.wasm',import.meta.url));
const runtimes=[null,await createRuntime({backend:'wasm',wasmBytes}),await createRuntime({backend:'cpu-js',wasmBytes})];
const results=new Map();
const record=process.argv.includes('--record');
const cols={
  compression:'scene,method,step,file_bytes,header_bytes,weight_bytes,sample_bytes,raw_bytes,absolute_error_sum,mae',
  worlds:'world,origin_x,origin_y,halo,step,wrong_heights,max_gap',
  circuits:'operation,a,b,clock,step,register,expected,carry_mask,first_match',
  morph:'shape,signal,step,reached,exact_nonempty,union_nonempty,wrong,percent_correct',
  repair:'damage,seed,message,step,dead,straight_live,detours_live,straight_answer,detours_answer,expected_bit'
};

function configurations(s){
  let opts=[{}];
  for(const [k,,vals] of s.controls){
    opts=opts.flatMap(o=>vals.map(([v])=>({...o,[k]:v})));
  }
  return opts;
}

async function truthTable(runtime){
  const net=await network(runtime,32,gates);
  try{
    const inputs=Float32Array.from({length:32*5},(_,i)=>(Math.floor(i/5)>>(i%5))&1);
    const out=await net.run(inputs);
    for(let r=0;r<32;r++){
      const [a,b,c,on,old]=inputs.subarray(r*5,r*5+5);
      const result=[(a+b+c)%2,a^b,a&b,a|b,a].map(b=>on?b:old);
      result.push((a+b+c)>>1);
      for(let j=0;j<6;j++)assert.ok(out[6*r+j]*(result[j]?1:-1)>6);
    }
  }finally{net.dispose()}
}

function checkCompression(m,o,others){
  const neural=o.method==='neural';
  const {grid,layers}=unpack(m.bytes);
  assert.equal(m.bytes.length,neural?395:297);
  assert.equal(layers?.flat(2).length??0,neural?49:0);
  for(const alt of others)assert.deepEqual(alt.grid,m.grid);
  if(!m.tick)assert.throws(()=>unpack(m.bytes.slice(0,-1)));
  let error=0;
  for(let i=0;i<129*129;i++){
    const x=i%129,y=Math.floor(i/129);
    if(x%8===0&&y%8===0){
      assert.equal(m.grid[i],m.reference[i]);
      assert.equal(grid[i],m.reference[i]);
    }
    const dx=x+(m.sx>>1),dy=y+(m.sy>>1);
    error+=Math.abs(m.reference[i]-m.grid[dx-dx%m.sx+(dy-dy%m.sy)*129]);
  }
  const mae=(error/16641).toFixed(2);
  assert.equal(compression.view(m).values[2][0],mae);
  return [o.scene,o.method,m.tick,m.bytes.length,8,neural?98:0,289,16641,error,mae];
}

// Adjacent visits are half a map apart. Compare their shared region on every step.
const visits=new Map();
function checkWorlds(m,o,others){
  for(const alt of others)assert.deepEqual(alt.pieces,m.pieces);
  const [x,y]=o.origin.split(',');
  const {whole,tiles,errors,peak}=compare(m);
  if(m.tick<=m.halo){
    assert.deepEqual(whole,tiles);
    assert.equal(errors,0);
    assert.equal(peak,0);
  }
  if(m.halo===8){
    const key=o.seed+'-'+m.tick;
    if(o.origin==='0,0')visits.set(key,tiles);
    else{
      const home=visits.get(key);
      for(let y0=0;y0<80;y0++)for(let x0=0;x0<80;x0++){
        const u=Number(x)+x0,v=Number(y)+y0;
        if(u>=0&&u<80&&v>=0&&v<80)assert.equal(tiles[y0*80+x0],home[v*80+u]);
      }
    }
  }
  return [o.seed,x,y,m.halo,m.tick,errors,peak];
}

function checkCircuits(m,o,others){
  for(const alt of others){
    assert.deepEqual(alt.C,m.C);
    assert.deepEqual(alt.Q,m.Q);
    assert.equal(alt.first,m.first);
  }
  const integer=b=>parseInt(Array.from(b).reverse().join(''),2);
  const q=integer(m.Q),c=integer(m.C);
  if(m.tick===8&&o.clock==='open')assert.equal(q,m.target);
  if(m.tick&&o.clock==='once')assert.equal(q,o.op==='sum'?m.a^m.b:m.target);
  if(!m.tick||o.clock==='off')assert.equal(q,0);
  if(o.op==='sum'&&o.pair==='127,1'&&o.clock==='open'&&m.tick){
    assert.equal(q,m.tick===8?128:128-(1<<m.tick));
  }
  return [o.op,m.a,m.b,o.clock,m.tick,q,m.target,c,m.first??''];
}

const steady=[];
function checkMorph(m,o,others){
  for(const alt of others)assert.deepEqual(m.cells,alt.cells);
  const reached=m.tick?(2*m.tick-1)**2:0;
  assert.equal(m.claimed.reduce((a,b)=>a+b,0)-m.front.length,reached);
  let same=0,wrong=0;
  for(let i=0;i<m.cells.length;i++){
    const r=Math.max(Math.abs(i%65-32),Math.abs(Math.floor(i/65)-32));
    if(r>=m.tick)assert.equal(m.cells[i],0);
    if(m.cells[i]!==m.target[i])wrong++;
    else if(m.target[i])same++;
  }
  if(m.tick===33){
    if(m.change){
      for(let i=0;i<m.cells.length;i++){
        const r=Math.max(Math.abs(i%65-32),Math.abs(Math.floor(i/65)-32));
        if(r<16)assert.equal(m.cells[i],steady[m.id][i]);
      }
    }else{
      steady[m.id]=m.cells.slice();
      assert.ok(same/(same+wrong)>.85);
    }
  }
  return [['flower','butterfly','jellyfish'][m.id],o.signal,m.tick,reached,same,same+wrong,wrong,(100*same/(same+wrong)).toFixed(3)];
}

// A column's independent reference uses a 16-bit mask of reachable lanes.
// Its answer comes directly from counting ones in the input prefix.
function checkRepair(m,o,others){
  for(const alt of others)assert.deepEqual(alt.boards,m.boards);
  const counts=[],answers=[];
  const dead=m.dead.reduce((a,b)=>a+b,0);
  assert.equal(dead,o.damage==='none'?0:16);
  for(const [lane,{values}] of m.boards.entries()){
    let live=65535,answer='';
    for(let c=0;c<m.tick;c++){
      if(lane)live=(live|(live<<1)|(live>>>1))&65535;
      answer=m.bits.slice(0,c+1).reduce((a,b)=>a+b,0)%2;
      for(let y=0;y<16;y++){
        const i=y*16+c;
        if(m.dead[i])live&=~(1<<y);
        assert.equal(values[i],live&(1<<y)?answer:-1);
      }
    }
    counts.push(m.tick?live.toString(2).replaceAll('0','').length:0);
    answers.push(live?answer:'');
  }
  const correct=m.tick?m.bits.slice(0,m.tick).reduce((a,b)=>a+b,0)%2:'';
  return [o.damage,o.seed,'bits_'+o.message,m.tick,dead,...counts,...answers,correct];
}

function frame(s,m){
  const f=s.view(m);
  const [width,height,pixels]=f.pixels;
  assert.equal(width,height*2);
  assert.equal(pixels.length,width*height*4);
  for(let i=3;i<pixels.length;i+=4)assert.equal(pixels[i],255);
  assert.ok(f.legend&&f.left&&f.right&&f.finding);
  assert.equal(f.values.length,3);
  return f;
}

async function test(s,check){
  const models=await Promise.all(runtimes.map(rt=>s.create(rt)));
  const [base,...others]=models;
  const lines=[cols[s.id]];
  try{
    for(const o of configurations(s)){
      for(const m of models)await m.reset(o);
      const last=s.jumps.at(-1);
      const [text,overrides,target]=s.example(o,s.initial);
      assert.ok(text&&target<=last);
      for(const [key,value] of Object.entries(overrides)){
        assert.ok(s.controls.find(([k])=>k===key)[2].some(([v])=>v===value));
      }
      for(let tick=0;tick<=last;tick++){
        for(const m of models){
          if(tick)await m.step();
          assert.equal(m.tick,tick);
        }
        const row=check(base,o,others);
        assert.equal(row.length,lines[0].split(',').length);
        lines.push(row.join(','));
        if([0,s.initial,last].includes(tick)){
          const f=frame(s,base);
          for(const alt of others)assert.deepEqual(s.view(alt),f);
        }
      }
      for(const m of models){
        await m.step();
        assert.equal(m.tick,last);
      }
    }
    console.log(s.id,lines.length-1,'frames agreed across portable, WASM and CPU JS.');
    results.set(s.id,lines.join('\n')+'\n');
  }finally{
    for(const m of models)m.dispose();
    for(const rt of runtimes.slice(1))assert.equal(rt.residentBytes(),0);
  }
}

try{
  for(const rt of runtimes)await truthTable(rt);
  console.log('All 192 truth-table decisions verified on each backend.');
  await test(compression,checkCompression);
  await test(worlds,checkWorlds);
  await test(circuits,checkCircuits);
  await test(morph,checkMorph);
  await test(repair,checkRepair);
  for(const [key,text] of results){
    const path=new URL('./'+key+'.csv',import.meta.url);
    if(record)writeFileSync(path,text);
    assert.equal(readFileSync(path,'utf8').replaceAll('\r\n','\n'),text);
  }
}finally{
  for(const rt of runtimes.slice(1))rt.dispose();
}
