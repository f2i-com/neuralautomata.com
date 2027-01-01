import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {dataHash,digest,lines,locked,jsonl,norm} from '../../eval/io.mjs';
import {cases} from './cases.mjs';
import {words} from './score.mjs';

const here=fileURLToPath(new URL('.',import.meta.url));

export function freeze(out){
  assert.equal(cases.length,36);
  assert.equal(new Set(cases.map(t=>t.id)).size,36);
  assert.equal(new Set(cases.map(t=>dataHash(t.history))).size,36);
  for(const style of ['plain','casual','noisy']){
    for(const family of ['title','people','topic','unknown']){
      assert.equal(cases.filter(t=>t.style===style&&t.family===family).length,3);
    }
  }
  for(const t of cases){
    assert(t.history.length>=2&&t.history.length<=4);
    for(const pair of t.history)assert(pair.length===2&&pair.every(s=>s.trim()));
    assert(t.question.trim()&&t.rivals.length);
    if(t.sourceTurn===null){
      assert.equal(t.response,'abstain');
      assert.equal(t.aliases.length,0);
      assert(words(t,'I do not know.'));
      assert(words(t,'Could you clarify that?'));
      assert(!words(t,'Sounds good.'));
    }else{
      assert(t.aliases.length>0&&t.history[t.sourceTurn][0].includes(t.aliases[0]));
      assert(['answer','ask'].includes(t.response));
      for(const alias of t.aliases){
        assert(norm(alias)&&words(t,alias+(t.response==='ask'?'?':'.')));
        assert(!words(t,alias+(t.response==='ask'?'.':'?')));
        assert(!words(t,'Maybe '+alias+(t.response==='ask'?'?':'.')));
      }
    }
    for(const rival of t.rivals)assert(!words(t,'I do not know about '+rival+'.'));
  }
  const at=path=>resolve(out,path);
  if(existsSync(at('cases.jsonl')))assert.deepEqual(lines(at('cases.jsonl')),cases);
  else jsonl(at('cases.jsonl'),cases);
  const files=['cases.mjs','score.mjs','freeze.mjs','METHOD.md','../../eval/io.mjs','../../v64/eval/engine.mjs',
    '../../v70/review.mjs','../../v70/chat.mjs','../chat.mjs','../context.mjs','../state.mjs','../gate.mjs','../gate-weights.mjs'];
  const receipt={mode:'D',seed:0,cases:cases.length,data:digest(at('cases.jsonl')),
    source:Object.fromEntries(files.map(path=>[path,digest(resolve(here,path))]))};
  locked(at('freeze.json'),receipt);
  return {cases,digest:digest(at('freeze.json')),data:receipt.data};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  assert(process.argv[2],'Pass output directory');
  const locked=freeze(process.argv[2]);
  console.log({cases:locked.cases.length,data:locked.data,digest:locked.digest});
}
