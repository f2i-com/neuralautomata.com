// Audit every source pointer and paired trace. Optionally rerun the first
// fresh candidate draft in each group through the app's WebAssembly kernel.
import {resolve} from 'node:path';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {lab,packed} from '../v64/eval/engine.mjs';
import {read,lines,json,sha,digest,dataHash} from '../eval/io.mjs';
const [dir,model]=process.argv.slice(2),at=k=>resolve(dir,k);
const run=read(at('run.json')),tests=lines(at('challenge.jsonl')),inputs=lines(at('inputs.jsonl'));
assert.equal(run.hash,digest(at('challenge.jsonl')));
assert.equal(run.inputs,digest(at('inputs.jsonl')));
for(const [file,hash] of Object.entries(run.source))assert.equal(digest(resolve(lab,file)),hash);
const report={cases:tests.length,rows:0,bindings:0,slots:0,writers:{},trials:[]};
let k;
if(model){
  const wasm=readFileSync(resolve(lab,'v66/recall.wasm'));
  report.wasm=sha(wasm);
  assert.equal(report.wasm,read(resolve(lab,'v66/writer.json')).wasm);
  const file=packed(model);
  assert.equal(file.sha256,run.writers.v69);
  k=new WebAssembly.Instance(new WebAssembly.Module(wasm)).exports;
  const bytes=readFileSync(file.path);
  assert.equal(bytes.length,k.weights_len());
  new Uint8Array(k.memory.buffer,k.weights_ptr(),bytes.length).set(bytes);
  assert.equal(k.init(),1);
}
function greedy(ids){
  k.reset();
  for(let i=0;i<ids.length;i+=32){
    const chunk=ids.slice(i,i+32);
    new Uint32Array(k.memory.buffer,k.tokens_ptr(),chunk.length).set(chunk);
    assert(k.prefill(chunk.length,Number(i+32>=ids.length))>=0);
  }
  const tokens=[];
  while(tokens.length<96){
    const token=k.greedy();
    assert(token===3||token>=5&&token<4096);
    tokens.push(token);
    if(token===3||tokens.length===96)break;
    assert(k.step(token,ids.length+tokens.length-1,1)>=0);
  }
  return tokens;
}
for(const arm of ['v68','v69']){
  const traces=lines(at('trace-'+arm+'.jsonl')),visible=lines(at(arm+'.jsonl'));
  assert.equal(visible.length,tests.length*2);
  assert.equal(traces.length,visible.length);
  assert.equal(inputs.length,visible.length);
  const tested=new Set();
  const stats=report.writers[arm]={strictGains:0,strictLosses:0,identical:0,other:0,unsupported:0,
    affected:0,priorOrigin:{},nonComposed:0,nonComposedGains:0,wrong:0};
  for(const [j,t] of tests.entries()){
    const i=j*2,g=t.gold||t;
    const before=visible[i],after=visible[i+1],a=traces[i],b=traces[i+1];
    for(const n of [i,i+1]){
      assert.equal(inputs[n].key,visible[n].key);
      assert.equal(inputs[n].group,t.group);
      assert.equal(inputs[n].side,t.side);
      assert.equal(inputs[n].question,t.question);
      assert.deepEqual(inputs[n].supplied,t.history);
      assert.equal(dataHash(inputs[n].ids),visible[n].input);
      assert.equal(visible[n].raw,traces[n].raw.text);
      assert.equal(visible[n].shown,traces[n].shown);
      assert.equal(visible[n].expected,g.expected);
      report.rows++;
    }
    assert.deepEqual(a.raw,b.raw);
    assert.deepEqual(inputs[i].ids,inputs[i+1].ids);
    assert.deepEqual(a.evidence,b.evidence);
    assert.equal(a.verified,b.verified);
    if(b.verified&&(g.expected===null||t.family.startsWith('missing')))stats.wrong++;
    if(before.shown===after.shown)stats.identical++;
    else if(after.shown===g.expected)stats.strictGains++;
    else if(before.shown===g.expected)stats.strictLosses++;
    else stats.other++;
    if(g.expected===null){
      assert(!b.bound&&!b.candidate&&!b.verified);
      stats.unsupported++;
    }else if(g.expected!==g.expected.normalize('NFC')){
      stats.nonComposed++;
      if(after.shown===g.expected&&before.shown!==g.expected)stats.nonComposedGains++;
    }
    if(b.bound){
      report.bindings++;
      stats.affected++;
      assert.equal(b.bound.text,b.shown);
      assert.equal(b.bound.text,b.candidate);
      assert.equal(b.bound.priorChecked,a.shown);
      assert.equal(b.bound.priorOrigin,before.origin);
      assert.equal(b.bound.proof.length,b.evidence.length);
      stats.priorOrigin[before.origin]=(stats.priorOrigin[before.origin]||0)+1;
      for(const p of b.bound.slots){
        assert.equal(p.source,'visible');
        assert.equal(t.history[p.sourceTurn][0].slice(p.start,p.end),p.text);
        assert.equal(p.text,g[p.role]);
        if(t.gold)assert.equal(p.sourceTurn,g.source);
        report.slots++;
      }
      for(const [index,edge] of b.bound.proof.entries()){
        const original=b.evidence[index];
        assert.equal(original.id,edge.id);
        assert.equal(original.relation,edge.relation);
        for(const part of [edge.subject,edge.value]){
          assert.equal(part.sourceTurn,original.sourceTurn);
          assert.equal(t.history[part.sourceTurn][0].slice(part.start,part.end),part.text);
        }
      }
    }
    if(k&&arm==='v69'&&!tested.has(t.family)){
      tested.add(t.family);
      const tokens=greedy(inputs[i+1].ids);
      report.trials.push({family:t.family,key:b.key,tokens,expected:b.raw.tokens,match:dataHash(tokens)===dataHash(b.raw.tokens)});
    }
  }
}
json(at('audit.json'),report);
console.log(report.rows,'trace records,',report.bindings,'bindings,',report.slots,'slots. WebAssembly',report.trials.filter(t=>t.match).length,'/',report.trials.length);
assert(report.trials.every(t=>t.match));
