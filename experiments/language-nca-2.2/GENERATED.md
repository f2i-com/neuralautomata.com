# Generated conversation regression

Both graph readers gave **the same final text on all 32,206 turns**. The evidence list changed on 494 turns. Under the original requirement for an exact ordered proof, 2.2 gained 319 correct turns and lost none. This particular difference measures citation handling. It offers no evidence of a change in answer content.

| Graph reader | Fact sets with spans | Context | Pairs | Proof | Raw reply proxy | Mean | Complete dialogues |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2.1 without advisory scores | 100% | 100% | 84.44% | 91.76% | 91.76% | 93.59% | 0/2,000 |
| 2.2 Mini | 100% | 100% | 85.11% | 92.63% | 92.63% | 94.08% | 0/2,000 |

The paired difference of **+0.48 percentage points** in the mean has a 95% interval from +0.40 to +0.56 points. Each of 10,000 resamples draws 250 paired families with replacement within each of the four panels, retaining both passages, all turns and both systems together. The estimates describe these fixed readers and this generator. Differences between independent training runs are outside the interval.

| Synthetic panel | 2.1 mean | Mini mean | 2.1 proof | Mini proof |
| --- | ---: | ---: | ---: | ---: |
| Familiar wording | 93.23% | 93.90% | 91.36% | 92.54% |
| Unfamiliar wording | 93.41% | 93.94% | 91.57% | 92.54% |
| New combinations | 94.10% | 94.50% | 92.06% | 92.53% |
| Longer stories | 93.62% | 93.96% | 92.06% | 92.91% |

## Why no whole dialogues passed

A follow-up asks “And where does she live?” in `test-00000-base-q2`. Both systems reply “Ethel lives in Canberra.” The reference cites only sentence 2. Both readers also cite sentence 1 to establish who “she” refers to. That extra citation fails the ordered proof check. It is a useful explanation for a person inspecting the answer.

This pattern of extra evidence occurred at least once in every dialogue. Of 18,320 factual answers per system, 2,546 in 2.1 and 2,227 in Mini failed the exact proof requirement. All of them had the correct content and required path. Conversely, when the systems disagreed on citations, Mini sometimes removed a redundant record. In one travel case it kept the ownership link, companion link and destination, omitting an additional fact associated with the journey. Neither system fell back from its raw conversational reply. The mechanical reply score therefore tracked the proof score exactly.

When extra labelled citations were permitted, both systems passed **32,156/32,206 turns and 1,950/2,000 dialogues**. All 50 remaining failures involved a wrong internal subject on an unknown answer. For “Where does the person Ziaeri trusts work?” in `test-00026-edit-q7`, the records identify Ziaeri instead of Rhiuna when the employment link is missing. Both systems returned an appropriate abstention yet failed the subject check. This case was outside the generator’s narrower context subset.

Both readers recovered all 2,000 generated fact sets and their offsets. The original 2.0 application rules [already did this](../language-nca-2.0/results/rules-test.json) before neural filtering. The generator therefore provides very little evidence for extraction gains on independently authored prose. In particular its “unfamiliar” panel uses reserved generator templates. It remains useful for finding regressions and clarifying what the metrics mean.

## What this comparison measures

The old 2.0 test set had already been opened and scored. This comparison treats it as a regression panel. The two systems replay every generated world in graph and conversation mode. Neither sees a reference plan or a labelled answer. Only raw passage text and ordered questions enter the workers. The dialogue uses each system’s predicted state and the original fixed turn sequence, including scripted replies to clarification questions. A new read clears that state.

The 2.1 control loads its archived reader, grammar tagger, movement tagger and reply composer. Its base-model query returns an empty record, and its evidence scores are absent. The 2.2 run calls the actual Mini worker through `runtime.cjs`. Both systems still use learned taggers. The comparison does not exercise the 5M INT8 backend, grid switches or frame decoder. Any separate Full versus Mini parity result applies to its own replay set.

### Five scores

The unit for each percentage is an average over paired worlds within each panel, then an equal average of the four panel means. A world’s five percentages receive equal weight in the main mean. The count summaries use individual passages or turns instead. Distinct denominators can produce different percentages.

1. **Facts** requires the exact multiset of named subjects, relations, literal values, statuses, sentence spans, subject spans and object spans for each passage. The reader’s explicitly rejected `unverified` proposals are excluded. Superseded, negated and possible records remain labelled. Separate F1 scores compare distinct mention spans, tuples with statuses and those tuples with offsets.
2. **Context** follows the original action, referent and candidate check on context-dependent turns. A supplied subject must match and all requested clarification choices must be present. A matching question action can still receive context credit if its factual value is wrong.
3. **Pairs** requires strict correctness for both the base and edited version of each designated semantic question. Changing an answer and preserving an answer are counted separately.
4. **Proof** requires the intended action, subject when given, value, required clarification choices, relation on answers and unknowns, and the complete **ordered** sequence of supporting facts including all three spans. Each version’s local IDs are resolved to its own records. Every turn contributes, including abstentions. A whole dialogue passes only if all turns pass.
5. **Reply** is a mechanical proxy for raw conversational wording. It requires a strict turn, a nonempty draft without fallback, the literal answer value ignoring letter case or all required clarification names, and no “lives in” claim from a location-only terminal fact. This check cannot verify arbitrary additional assertions or judge naturalness. These drafts come from the deterministic composer. The old neural decoder’s response score describes a different renderer.

The secondary citation diagnostic allows extra references only if the answer’s actual path still matches the exact required sequence, all required facts are cited and each additional citation maps to a labelled passage fact with matching spans. It cannot establish whether an extra citation is necessary. It is excluded from the mean. First-failure labels are a fixed diagnostic priority over missing required records, reference resolution, action, relation or value, proof and wording. This priority does not establish causality.

### Reproduction

Run in `experiments/language-nca-2.2`. The scoring checks and verification use Node's built-in modules. Verification replays the scorer and resampling over saved labels and predictions without rerunning the networks. Rebuilding predictions additionally needs the sibling 2.1 viewer and the 2.0 generated file at `../language-nca-2.0/runs/data/test.jsonl`. Regenerate that data using the original preparation command if needed.

```sh
node generated.cjs --self-test
node generated.cjs --verify
node generated.cjs --run --jobs 4
```

The [summary](results/generated.json) records the data and runtime digests, per-panel scores, counts, paired intervals and examples. The [compressed traces](results/generated.jsonl.gz) have one JSON line per world with both passages, annotations and both systems’ predictions, including raw and final wording. The script checks all runtime file digests again before saving. Replays may differ in elapsed time.

### Independent cross-check

The following Node script, run from the same directory with the 2.0 source available, checks the trace using the original scorer and its strict adjustment for an unknown answer with the wrong relation. As all predicted fact sets exactly match the labels here, the secondary count can be checked by comparing each path to the required evidence and allowing extra citations of locally present facts.

```js
const fs=require('node:fs'), z=require('node:zlib'), assert=require('node:assert/strict');
const {compare,scoreFacts}=require('../language-nca-2.0/viewer/audit.cjs');
const rows=z.gunzipSync(fs.readFileSync('results/generated.jsonl.gz')).toString().trim().split('\n').map(JSON.parse);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const totals=[{},{}],complete=[0,0],strict=[0,0],extra=[0,0];
let gains=0,losses=0,changedCitations=0;
for(const w of rows)for(const p of w.passages){
 const tests=[p.baseline,p.mini].map((d,k)=>{
  d.stats={truncated:0,duplicates:0};
  scoreFacts(totals[k],p,d);
  let all=true;
  const scores=p.turns.map((t,i)=>{
   const a=d.turns[i],correct=y=>compare(d,y,p,t).ok&&(t.action!=='UNKNOWN'||a.relation===t.relation);
   const ok=correct(a);
   assert.equal(a.action,t.action);
   const more=!ok&&a.action==='ANSWER'&&a.evidence.length>a.path.length&&
    a.path.every(id=>a.evidence.includes(id))&&a.evidence.every(id=>d.facts.some(f=>f.id===id))&&
    correct({...a,evidence:a.path});
   strict[k]+=Number(ok);
   extra[k]+=Number(more);
   if(!ok&&!more)all=false;
   return ok;
  });
  complete[k]+=Number(all);
  return scores;
 });
 for(let i=0;i<p.turns.length;i++){
  const a=p.baseline.turns[i],b=p.mini.turns[i];
  for(const field of ['action','subject','value','relation','final'])assert.equal(a[field],b[field]);
  changedCitations+=Number(!same(a.evidence,b.evidence));
  gains+=Number(tests[1][i]&&!tests[0][i]);
  losses+=Number(!tests[1][i]&&tests[0][i]);
 }
}
for(const c of totals)assert.equal(c.exactFactsAndSpans,2000);
console.log({strict,extra,complete,gains,losses,changedCitations});
```
