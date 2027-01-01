import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {loadLab} from './web/inference.mjs';
import weights from './web/weights.mjs';

const read = path => readFile(new URL(path, import.meta.url));
const {prompts, checks} = JSON.parse(await read('./data/parity.json'));
const wasmBytes = await read('./web/zipp/kernels.wasm');
for (const portable of [false,true]) {
  const lab = await loadLab({portable, wasmBytes});
  const errors = {state:0, gates:0, probabilities:0};
  let decisions = 0;
  function check(key, got, expected) {
    assert.equal(got.length, expected.length);
    for (let i=0; i<got.length; i++) {
      const v = Math.abs(got[i]-expected[i]);
      assert(v < 0.0001, key+' max error '+v);
      errors[key] = Math.max(errors[key],v);
    }
  }
  function compare(snapshot, expected) {
    const probs = weights.colors.map(w => snapshot.probabilities.find(r=>r.word===w).p);
    check('probabilities', probs, expected);
    const top = arr => arr.indexOf(Math.max(...arr));
    assert.equal(top(probs),top(expected));
  }
  assert.equal(lab.models.length, 3);
  for (const [i,m] of [...lab.models, lab.interrupted].entries()) {
    assert.equal(m.backend,portable?'Portable JS':'ZIPP · WASM');
    const {probs,cases} = checks[weights.records[i].id];
    for (let j=0; j<prompts.length; j++) {
      m.reset();
      for (const token of lab.tokenize(prompts[j])) m.step(token);
      compare(m.snapshot(),probs[j]);
      decisions++;
    }
    for (const {text,frames} of cases) {
      m.reset();
      const words = lab.tokenize(text);
      for (const f of frames) {
        if (f.action==='step') m.step(words.shift());
        else if (f.action==='damage') m.damage(.25);
        else m[f.action]();
        const s = m.snapshot();
        compare(s, f.probs);
        for (const key of ['fast','slow']) {
          if (!s[key]) { assert.equal(f[key],null); continue; }
          check('state', s[key].flatMap(x=>x.state), f[key]);
          check('gates', s[key].flatMap(x=>x.gates), f[key+'Gate'] || []);
        }
      }
      assert.equal(words.length,0);
    }
  }
  console.log(JSON.stringify({backend:lab.models[0].backend,decisions,errors}));
}
