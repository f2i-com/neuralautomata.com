// Recheck every stored topic source and compare first-in-family outputs
// against the same model in the WebAssembly runtime, without grade selection.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {parityDecoder} from './auxiliary.mjs';
import {read,lines,json,digest,dataHash} from '../eval/io.mjs';
import {lab} from '../v64/eval/engine.mjs';
import {probes} from '../v67/eval/protocol.mjs';
const [dir,model]=process.argv.slice(2),at=k=>resolve(dir,k);
const run=read(at('run.json')),inputs=lines(at('inputs.jsonl'));
assert.equal(run.inputs,digest(at('inputs.jsonl')));
assert.equal(run.frozen.sha256,digest(at('challenge.jsonl')));
for(const [file,hash] of Object.entries(run.code))assert.equal(digest(resolve(lab,file)),hash);
const tests=probes().filter(t=>t.family==='callback').concat(lines(at('challenge.jsonl')));
const report={rows:0,positive:0,negative:0,displayChanges:{},trials:[]};
const greedy=parityDecoder(model,run,report);
for(const arm of ['v69','v70']){
  const tested=new Set();
  const stats=report.displayChanges[arm]={inputChanges:0,draftChanges:0,displayChanges:0,negativeVerifications:0};
  const off=lines(at(arm+'-off.jsonl')),on=lines(at(arm+'-on.jsonl'));
  for(const [setting,rows] of [['off',off],['on',on]]){
    const ids=inputs.filter(r=>r.setting===setting);
    assert.equal(rows.length,tests.length);
    assert.equal(rows.length,ids.length);
    for(const [i,row] of rows.entries()){
      const t=tests[i];
      for(const k of ['group','family','side']){
        assert.equal(ids[i][k],t[k]);
        assert.equal(row[k],t[k]);
      }
      assert.deepEqual(ids[i].ids,row.ids);
      assert(!row.error);
      report.rows++;
      const source=t.gold.source??0;
      if(t.gold.value===null){
        report.negative++;
        if(row.verified)stats.negativeVerifications++;
        assert(!row.verified&&!row.proof.length);
      }else{
        report.positive++;
        const edge=row.proof.at(-1),text=t.history[source][0];
        assert(row.support);
        assert.equal(edge.sourceTurn,source);
        assert.equal(text.slice(edge.start,edge.end),edge.span);
        assert.equal(text.slice(edge.valueSpan.start,edge.valueSpan.end),t.gold.value||t.gold.topic);
      }
      if(setting==='on'){
        if(dataHash(row.ids)!==dataHash(off[i].ids))stats.inputChanges++;
        else assert.deepEqual(row.draft,off[i].draft);
        if(row.draft.text!==off[i].draft.text)stats.draftChanges++;
        if(row.display!==off[i].display)stats.displayChanges++;
        if(greedy&&arm==='v70'&&!tested.has(t.family)){
          tested.add(t.family);
          const tokens=greedy(row.ids);
          report.trials.push({family:t.family,group:t.group,side:t.side,tokens,expected:row.draft.tokens,
            match:dataHash(tokens)===dataHash(row.draft.tokens)});
        }
      }
    }
  }
}
json(at('audit.json'),report);
console.log('Audited',report.rows,'rows. WebAssembly',report.trials.filter(t=>t.match).length,'/',report.trials.length);
assert(report.trials.every(t=>t.match));
