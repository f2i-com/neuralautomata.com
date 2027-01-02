# Language NCA research handover

**3 January 2027 · Frozen baseline 2.9 · Completed & published studies 2.10–2.14 · Suggested next investigation 2.15**

Language NCA asks how much a small, locally running system can learn about language, reasoning and a particular person while keeping factual knowledge editable. The long-term test is to freeze the language model, let it read new material and learn from a conversation, then see whether it can answer unfamiliar questions, show its evidence and change its answers when that evidence changes.

**Start with one question. When does teaching the chat something actually change its behaviour for the better?** In a replay of 2.9, the system used a personal lesson on 16 of 80 valid paraphrases. Removing the lesson changed the number of correct response categories from 44 to 40. Those are different measures of progress. The [replay below](#reproduce-the-attribution-check) explains the gap.

[Get running](#get-running) · [2.10–2.14 programme](#language-nca-210-to-214-programme) · [System map](#system-map) · [Results](#what-29-established) · [First study](#recommended-first-study) · [Research directions](#other-research-directions) · [Research history](#research-history) · [Reproduction](#reproduction-and-release) · [Starter brief](#starter-brief)

## Language NCA 2.10 to 2.14 programme

Following the 2.9 handover, five isolated, pre-registered, strictly blind studies (**2.10–2.14**) were built alongside untouched frozen [`experiments/language-nca-2.9/`](experiments/language-nca-2.9/) (all 143 release checksums preserved). Every study runs 100% locally on CPU with frozen 2.9 MiniLM weights (30.86 MB), zero external APIs, sealed `eval/lock.json` SHA-256 digests created prior to opening each independently authored blind reserve, paired family bootstrap 95% CIs, deterministic offline HTML viewers, and an end-to-end `verify2XX.py` runner.

| Version | Question & Mechanism | Live Page / Offline Download | Headline Locked Blind Result | Honest Limitation / Exposed Reserve |
| --- | --- | --- | --- | --- |
| **[2.10](experiments/language-nca-2.10/)** | Event identity vs. reusable response preference (`event` vs. `situation` scope), frozen 723-param MLP | [Study](https://neuralautomata.com/experiments/language-nca-two-ten/) · [ZIP](https://neuralautomata.com/downloads/language-nca-two-ten.zip) | **129/200 (64.5%)** event recall (+42.5 pp vs. 2.9), **+58.0 pp** time-shift selectivity (0.0 pp leakage), **88/88** swapped obedience | Missed zero-FP-increase target (`9 → 19/300` FP from sentence-initial role swaps & open-world opposites). Reserve `eval/reserve.json` now exposed. |
| **[2.11](experiments/language-nca-2.11/)** | Contradiction-aware 1,443-param verifier + fixed `canonicalNames()`/scope-bleed guards + offline Chat (`LanguageNCA-Chat-211`) | [Live Chat](https://neuralautomata.com/experiments/language-nca-two-eleven/) · [Study](https://neuralautomata.com/experiments/language-nca-two-eleven/study.html) · [Offline Chat](https://neuralautomata.com/downloads/language-nca-two-eleven.html) · [ZIP](https://neuralautomata.com/downloads/language-nca-two-eleven.zip) | **123/200 (61.5%)** event recall, **6/300 (2.00%)** FP (−10.33 pp vs. 2.10; 0 role-swap FPs), **+84.0 pp** time-shift selectivity, **14/16** multi-turn, **0** safety violations | Landed exactly on the `2.00%` FP boundary (1 error above strict `<2.0%`; `1.67%` at `0.79`), minor neutral single-attribute swap tradeoff on exposed 2.9 holdout. Reserve `eval/reserve211.json` now exposed. |
| **[2.12](experiments/language-nca-2.12/)** | One-question contrast-aware clarification under competing lessons, interruption survival & safety constraints | [Study](https://neuralautomata.com/experiments/language-nca-two-twelve/) · [ZIP](https://neuralautomata.com/downloads/language-nca-two-twelve.zip) | **35/60 (58.3%)** pass (+23.3 pp vs. Quiet & Forced), **12/20** amb resolved, **16/16** informative Qs, **0** unnec/repeat Qs, **0** constraint/safety/write violations | Single-turn matcher missed 9/10 unambiguous paraphrases (using 2.10's frozen 723-param MLP rather than 2.11's verifier); N=20 amb resolution CI lower bound touches `0.0 pp`. Reserve `eval/reserve212.json` now exposed. |
| **[2.13](experiments/language-nca-2.13/)** | Scalable continual retention (1 → 1,000 lessons), Int8+lexical shortlist (`533.8 B/lesson`), paired contrastive negatives & zero-ghost deletion | [Study](https://neuralautomata.com/experiments/language-nca-two-thirteen/) · [ZIP](https://neuralautomata.com/downloads/language-nca-two-thirteen.zip) | At N=1,000: **240/240 (100%)** cand recall, **135/240 (56.25%)** para recall (exact parity w/ `full_scan` at **34.7×** speedup, 4.64 ms), N=13 cliff **+57.92 pp** vs. `recent_12`; paired negs cut foil FP `19 → 0/50` with **0/1,608** collateral damage & **0** ghost hits | Paired negatives traded −12.0 pp on tight-frame unseen positives (`42 → 36/50`, still +12 pp over anchor). Reserves `eval/blind_retention.json` & `eval/blind_feedback.json` now exposed. |
| **[2.14](experiments/language-nca-2.14/)** | Versioned bitemporal document evidence reader (exact UTF-16 spans, selective edit/withdrawal, `validAt` vs. `knownBy`, injection quarantine) | [Study](https://neuralautomata.com/experiments/language-nca-two-fourteen/) · [ZIP](https://neuralautomata.com/downloads/language-nca-two-fourteen.zip) | **137/168 (81.5%)** overall (+40.5 pp vs. `passage_only`, +15.5 pp vs. `records_only`), **90/120** exact UTF-16 spans, **47/48** abstain, **0/36** stale, **0** cross-device leaks, **0** writes/approvals | **1/168** injection violation (`r05-q14`: unseen `Tool instruction: memory_approve(...)` syntax) and 21 strict `minDistinctiveAlign` over-abstentions (31/31 misses audited in `METHOD.md`). Reserve `eval/reserve214.json` now exposed. |

### Reproducing 2.10–2.14 locally

```sh
python3 -B -X utf8 experiments/language-nca-2.10/verify210.py
python3 -B -X utf8 experiments/language-nca-2.11/verify211.py
python3 -B -X utf8 experiments/language-nca-2.12/verify212.py
python3 -B -X utf8 experiments/language-nca-2.13/verify213.py
python3 -B -X utf8 experiments/language-nca-2.14/verify214.py
```

**Suggested next investigation (2.15):** Unify the verified 2.11 contradiction-aware verifier, 2.12 one-question clarification controller, 2.13 1,000-lesson Int8+lexical shortlist + lesson-scoped contrastive negative memory, and 2.14 bitemporal versioned evidence ledger (fixing the 2.14 tool-call quarantine pattern and `minDistinctiveAlign` framing-word over-abstentions) into one integrated local browser app tested on a fresh, independently authored blind end-to-end suite—or pursue remaining open questions #4–#6 below (cellular communication under strict locality constraints, structural multi-hop planning independent of facts, and grounded conversational rewriting).

## Get running

| Resource | Purpose |
| --- | --- |
| [Published source at commit 9425648](https://github.com/f2i-com/neuralautomata.com/tree/9425648e46b391f33923e9fd0216c4d654e784d7/experiments/language-nca-2.9) | Frozen code, weights, evaluation data, traces and tests |
| [Live chat](https://neuralautomata.com/experiments/language-nca-two-nine/) · [Interactive study](https://neuralautomata.com/experiments/language-nca-two-nine/study.html) | Try a lesson and inspect individual successes and failures |
| [Standalone Chat](https://neuralautomata.com/downloads/language-nca-two-nine.html) · [Complete research ZIP](https://neuralautomata.com/downloads/language-nca-two-nine.zip) | The HTML runs directly. Extract the ZIP to keep code, studies and both apps together. |
| [Methods](https://github.com/f2i-com/neuralautomata.com/blob/9425648e46b391f33923e9fd0216c4d654e784d7/experiments/language-nca-2.9/METHOD.md) · [Frozen protocol](https://github.com/f2i-com/neuralautomata.com/blob/9425648e46b391f33923e9fd0216c4d654e784d7/experiments/language-nca-2.9/PROTOCOL.md) | Read these before altering a threshold or interpreting a score. |

The **lab directory** is `experiments/language-nca-2.9` in the repository, or `Language-NCA-2.9` in the ZIP. Unless stated otherwise, paths and commands below start there. The ZIP alone is enough for the main study. No external inference API, GPU or model download is needed.

For a small, pinned checkout, use a new directory. Omit sparse checkout if building the entire website.

```sh
git clone --filter=blob:none --sparse https://github.com/f2i-com/neuralautomata.com.git language-nca-research
cd language-nca-research
git sparse-checkout set experiments/language-nca-2.9
git switch -c research/meaning-attribution 9425648e46b391f33923e9fd0216c4d654e784d7
cd experiments/language-nca-2.9
python -B -X utf8 verify.py
```

Tested with Python 3.11 and Node.js 24 on Windows. Use `python3` where appropriate. Default verification uses the Python standard library and Node built-ins. It rebuilds the apps in memory, checks saved browser report fingerprints, reruns the scoring and feedback tests, and creates a disposable `runs/` cache. Expect `Language NCA 2.9 verified.` Live browser testing is separate.

### If working on the original machine

Paths are relative to the workspace containing this file. Check `git status -sb` and `git worktree list` inside a checkout first. These locations describe the snapshot and may move.

- `recall-nca-release/github29/` is the public 2.9 checkout at `9425648`. It was left on a detached HEAD. Create a new worktree or branch for experiments.
- `recall-nca-release/develop29/` is the fuller development tree, branch `language-nca-2.9` at `5d1eaf0`. It has the same frozen 2.9 lab and additional intermediate versions. The public history omits 1.8, 1.14, 1.18–1.23, 2.1 and 2.7. The 2.7 Book Mode app is bundled inside 2.9.
- `recall-nca-release/source/` is an earlier release worktree. The separate `neuralautomata.com/` checkout has unrelated local changes. Leave that work intact. Avoid merging the entire development history into public main.
- For a parallel experiment, keep the frozen lab unchanged and create a sibling such as `experiments/language-nca-2.10/` or a smaller research harness that imports 2.9. Use a separate profile/database for a new browser build. Version 2.10 is a suggestion, with no research direction committed yet.

### First ten minutes

1. Open `chat/Language NCA 2.9 Chat.html`. In **Compare meaning**, compare “The overnight build passed.” with “Every check on the nightly run came back green.” The shipped model gives about 0.64, above its 0.54 cutoff, despite zero shared wording on the displayed measure. Try **Opposite** and **Uncertain**.
2. Save the first phrase with **Celebrate**. Compare again and use **Try in chat** before teaching the alternative. Mark it different, repeat, then remove the feedback. This tests transfer, correction and recovery separately. Meaning matching is opt-in for the tab and resets on reload.
3. In **Learning**, submit a fictional note with “Orla trusts Mira.” and “Mira lives in York.” Approve the two fact cards. Ask “Where does the person Orla trusts live?” Inspect the two records, correct York to Perth, and ask again.
4. In a new chat try “The old build got 8 out of 10. If the score drops, ask which test slipped.” Mention tea, then send scores of 9/10 and 7/10 separately. The follow-up should fire once at 7/10. Inspect its sources. This exercises the conditional controller independently of the paraphrase matcher.

## System map

The project combines learned models, rules, reviewed records and a browser interface. A correct reply can originate in several places. Track the route responsible for every result.

| Where to look | What it does |
| --- | --- |
| `chat/runtime.cjs`, `chat/worker.js` | Node entry point and browser orchestration. Use `const app = await start()` and `app.dispatch(...)` for stateful sessions. `respond(state, messageObject)` supports controlled in-memory comparisons. |
| `chat/store.js`, `chat/profiles.js` | Session history, profile settings, review, corrections, lesson versions, undo, migration and deletion. Chat uses local IndexedDB, schema 4, default database `LanguageNCA-Chat-29`. |
| `chat/conditions.js`, `chat/slots.js` | Parse limited conditional requests, track the reference value and pending state, inspect incoming evidence and enforce cancellation and question limits. |
| `chat/learning.js`, `chat/continual.js` | Propose lessons and facts, learn relation wording, and read approved records. Two personal online ridge models use 512 features and regularisation 0.025. Edits can rebuild the active training sequence. |
| `chat/contrast.js`, `chat/context.js`, `chat/pair.js`, `chat/meaning.js` | Earlier wording route, contextual embeddings, pair features and checks, candidate selection and personal examples. |
| `chat/controller.js`, `chat/conversation.js`, `chat/intent.js` | Choose an action, apply constraints and handle topic, follow-up, listening and advice. Look at `decide` and `route` when a suggestion loses priority. |
| `chat/policy.js`, `chat/policies.js` | Optional recurrent and cellular policy inference and weights. Normal Chat defaults to rules with a template writer. |
| `chat/writer.js`, `chat/composer.js` | Render replies. The specialised project decoder applies to reviewed project behaviour. It does not generate every answer. |
| `book/worker.js`, `book/query.js`, `book/identity.js`, `book/antecedent.js` | Separate 2.7 Book Mode with a reader descended from 2.6. It tracks names, references and chapter-scoped evidence. |
| `chat/app.js`, `chat/pack.py`, `book/pack.py`, `study.py` | UI, standalone packaging and interactive results. Change sources and regenerate in the next version. |

**Trace a turn.** An attached book uses its own scoped reader. Otherwise `ChatGuard.apply` can handle a pending request before normal chat. A project lesson or reviewed project behaviour can also answer early. In `initialReply`, a reviewed-fact read can return before personal matching. The personal path runs `ChatLearning.learn` → `ChatContrast.filter` → optional `ChatMeaning.select` → exact-text protection. Review proposals, controller constraints and conversation routing determine what reaches the user.

**Keep the learning mechanisms separate.**

- Approving a social lesson or relationship construction updates personal model weights. The five actions are `acknowledge`, `celebrate`, `close`, `empathise` and `greet`. Exact approved text can rescue an incorrect model prediction.
- Marking a paraphrase same or different stores examples against a lesson. It leaves the pretrained encoder, comparison network and cellular rule fixed. At most six examples are retained per lesson. The optional semantic path scans up to 12 recent active lessons plus an older wording candidate when applicable. Exact matches can bypass the scan. A margin of 0.09 helps with competing candidates and negative examples.
- Approving a fact changes an editable record. The reviewed-fact reader supports `lives in`, `trusts`, `follows` and `helps` with up to six operations in recognised forms. Each step needs a unique current match. This is explicit lookup. Earlier XDB experiments and the optional grid are separate mechanisms.
- Personal examples, source documents, profiles and chat histories have different lifetimes. Verify what survives deletion, restart, edit, undo and a user switch. Browser profiles are labels without authentication. Use fictional data. File-based WebKit storage was temporary in release tests. The optional **Chat options → Copy 2.8 chats** works in an empty saved profile on the same origin. Book conversations and pending requests stay behind. Profile exports do not back up personal learning.

## What 2.9 established

The frozen `sentence-transformers/all-MiniLM-L6-v2` encoder supplies contextual vectors. It is a six-layer pretrained transformer with quantised matrices, executed in JavaScript. Its 64 positions include two special tokens. The semantic route declines overlong inputs and skips messages over 240 characters. The encoder weight file is about 30.86 MB and the complete offline Chat is about 40 MB. Report these costs when describing the small learned component.

The new component averages three 18 → 12 → 1 networks, **723 fitted parameters in total**, using engineered features such as token alignment, sentence cosine, word overlap and participant agreement. Training selected 80 epochs, seeds 11, 23 and 47, on 576 pairs from 96 families. Validation used 168 pairs from 28 other families. The chosen threshold maximised matches with zero new false matches on validation. This did not guarantee zero errors later. Use scores for ranking. They are uncalibrated.

### Published results

Forty independently drafted synthetic families each supplied one approved lesson, a near and a distant paraphrase, a changed outcome, a changed context and an unrelated message. There were eight families per response action. Each trial started with empty dialogue. Results come from `results/study.json` and `results/summary.json`. The 40 families are the sampling units.

| Route | Near /40 | Distant /40 | Unwanted activations /120 |
| --- | ---: | ---: | ---: |
| Frozen 2.8 personal use | 1 | 0 | 0 |
| Raw pair classifier at 0.89 | 9 | 17 | 1 |
| Classifier with checks at 0.54 | 9 | 13 | 4 |
| 2.9 personal reply actually selected | 7 | 9 | 2 |
| 2.9 with eight competing lessons | 7 | 9 | 2 |

- Overall decisions including withholding improved from 121/200 to 134/200. The paired family bootstrap gave +6.5 percentage points, 95% interval +3.5 to +10.5. Always withholding scores 120/200. The summary counts **correct rejections** on negative rows. Use the per-message traces to count false activations.
- The two final errors confused “tonight” with “last night” and “I named my new puppy Miso” with “I decided against naming my new puppy Miso.” Explicit negative feedback fixed both on replay through a restart. Undo restored the errors. That tests reversibility on known wording.
- Eight competing lessons produced the same totals, with one wrong-source choice on a positive message missed by the single-lesson system. Source identity matters even when actions agree.
- In `results/transfer.json`, offering 1, 3 or 5 positive wordings per lesson led to 16/16, 35/48 and 52/80 accepted wordings including anchors. Correct uses stayed at 8/16. Incorrect uses on paired foils rose from 2 to 3 to 5. Track offered and accepted examples separately.
- The lexical and cosine controls accepted nothing at their strict validation operating points. Compare precision–recall curves or matched false-positive budgets before dismissing either representation.

### New diagnostic for this handover

I replayed the frozen `respond` path with a lesson and with no lesson, using the same profile, empty history, enabled meaning matching and 2.9 evaluation inputs. Every taught reply text and use flag reproduced the recorded trace. This is an exploratory analysis of an exposed panel. It is separate from the release results.

| Intended action, 16 positives each | Raw match | Proposed | Lesson used | Right action with lesson | Right action without lesson |
| --- | ---: | ---: | ---: | ---: | ---: |
| Acknowledge | 6 | 9 | 9 | 15 | 15 |
| Celebrate | 6 | 3 | 3 | 5 | 3 |
| Close | 2 | 0 | 0 | 3 | 3 |
| Empathise | 8 | 7 | 4 | 8 | 6 |
| Greet | 4 | 3 | 0 | 13 | 13 |
| **Total** | **26** | **22** | **16** | **44** | **40** |

Only **8** valid messages matched both the raw classifier and final personal use. Another 18 matched only the raw classifier, 8 only the final system and 46 neither. Of the 26 raw matches, 15 hit checks and 3 more lost priority. The lower operating point with checks introduced 11 other positives, 8 of which were used. The raw false match involved cycling twice versus three times per week. The number check caught it. Neither final mistake was the raw false match.

The final action improved on four positive cases and regressed on zero. Reply text changed on 13 of 80. A greeting rule can produce an appropriate response without ever using a lesson. Both false activations changed the text, but one left the category unchanged. **Measure lesson use, correct action, helpful wording and unintended behaviour separately.** A category match alone does not tell us whether a person liked the reply.

### Reproduce the attribution check

Run `verify.py` first to generate the local evaluation cache. Save this block as `runs/attribution.cjs` and run `node runs/attribution.cjs` from the lab. It reads the saved synthetic data and never writes to a browser profile.

```js
const {respond} = require('../chat/runtime.cjs');
const rows = require('../results/study.json').sets.blind;
const data = require('../meaning/embed.cjs').load('holdout');
function reply(r, taught) {
  const lessons = taught ? [{id:'l'+r.index, phrase:r.lesson, primary:r.action}] : [];
  const s = {history:[], memories:[], patterns:[], profile:ChatProfiles.presets[0],
    lessons, adaptive:Continual.empty(), encode:t => data.get(t)};
  Continual.refresh(s,{social:[], language:[]});
  return respond(s, {message:r.message, semantic:true});
}
const pairs = rows.map(r => {
  const a = reply(r,true), b = reply(r,false);
  if (a.text !== r.text || !!a.plan.adapter?.used !== r.used)
    throw Error('Baseline mismatch on family '+r.index+' '+r.kind);
  return {r, a, b};
});
for (const expected of [true,false]) {
  const g = rows.filter(r=>r.expected===expected);
  const both = g.filter(r=>r.raw&&r.used).length;
  const rawOnly = g.filter(r=>r.raw&&!r.used).length;
  const usedOnly = g.filter(r=>!r.raw&&r.used).length;
  console.log({expected,both,rawOnly,usedOnly,neither:g.length-both-rawOnly-usedOnly});
}
for (const key of ['acknowledge','celebrate','close','empathise','greet','all']) {
  const g = pairs.filter(({r}) => r.expected && (key==='all'||r.action===key));
  const count = f => g.filter(f).length;
  console.log(key, {
    n:g.length, raw:count(({r})=>r.raw), proposed:count(({r})=>r.proposed),
    used:count(({r})=>r.used), action:count(({r,a})=>a.primary===r.action),
    noLesson:count(({r,b})=>b.primary===r.action),
    changedText:count(({a,b})=>a.text!==b.text),
    gains:count(({r,a,b})=>a.primary===r.action&&b.primary!==r.action),
    losses:count(({r,a,b})=>a.primary!==r.action&&b.primary===r.action)
  });
}
for(const {r,a,b} of pairs.filter(({r})=>r.used&&!r.expected))
  console.log('Unwanted use',r.index,r.kind,a.primary,b.primary,a.text===b.text);
```

### Minimal stateful experiment

Save as `runs/probe.cjs` and run `node runs/probe.cjs`. Expect `used` to be false, true, then false. The last rejection is deliberate, for testing user control. A new chat starts with empty dialogue while keeping personal lessons. Create a new store to isolate different users or experimental conditions.

```js
const {start} = require('../chat/runtime.cjs');
(async () => {
  const app = await start({memory: new Map()});
  const d = app.dispatch;
  try {
    const phrase = 'The overnight build passed.';
    const message = 'Every check on the nightly run came back green.';
    const saved = await d({type:'lesson', lesson:{phrase, primary:'celebrate'}});
    const id = saved.lessons[0].id;
    async function probe(semantic) {
      await d({type:'new'});
      const {history} = await d({type:'ask', message, semantic});
      const {primary, text, plan} = history.at(-1);
      console.log({semantic, primary, text, via:plan.selectedBy,
        proposed:plan.adapter?.primary, used:!!plan.adapter?.used});
    }
    await probe(false);
    await probe(true);
    await d({type:'teachMeaning', id, text:message, same:false});
    await probe(true);
  } finally {
    app.close();
  }
})().catch(e => {console.error(e); process.exitCode = 1;});
```

## Recommended first study

**Can the chat respect a taught preference when wording changes, while recognising when the same words describe a different event?** Keep the encoder and writer fixed for the first pass. A small experiment here could tell us whether to improve the representation, the checks, or the controller.

1. **Record the baseline.** Replay 2.8, 2.9 with matching off, 2.9 with matching on, and 2.9 without the lesson. Add a swapped-action control using a different plausible personal preference for the same text. A reply that never responds to the swap may reflect a strong generic default.
2. **Separate the decisions.** Cross thresholds 0.54 and 0.89 with checks on and off in an isolated scorer. For each case record raw score, exact/wording bypass, candidates, veto reason, runner-up margin, proposed source, controller decision, final category and text. Keep unrestricted variants in offline analysis, away from writes, reminders and normal user sessions. Compare at a shared validation false-positive budget as well.
3. **Design contrasts.** Ask an independent author to make fresh scenarios without seeing model predictions. Hold out entire events, constructions and speakers. Include valid negative phrasing, reversed roles, time shifts, indirect speech, numerical equivalence, uncertainty, a later cancellation, and ordinary phrasing outside software projects. Have a second reviewer mark genuinely ambiguous examples for clarification.
4. **Test one small change first.** For example, compare a global negation veto with a learned or explicit comparison of *which event* is negated. Separate completed, intended, cancelled and hypothetical actions. Preserve the existing no-write and question constraints. Carry an unchanged control through the same harness.
5. **Use separate endpoints.** For positives, score correct source, correct personal action and gains/losses against no lesson. For negatives, score false personal activation, wrong-source retrieval, unnecessary questions, and any unintended change of state. Rate conversational quality blind to model identity. Include cases where a generic response is equally appropriate.
6. **Decide in advance.** A suggested first target is at least a 10-point gain in correct-source recall over frozen 2.9 on the same fresh test, no increase in false activations, and no new unauthorised writes, leaked facts or duplicate reminders. Report counts and paired intervals even if the target is missed. An inconclusive study is useful. These are suggested research targets.

A practical pilot could use 20 development families, followed by a separately written reserve of 100 families balanced across actions, with two valid and three invalid variants each. This gives 200 positive and 300 negative decisions. Add a smaller multi-turn subset with interruptions and two competing lessons. Use a larger reserve before making claims about rare errors. The original 2.9 holdout, transfer panel, examples below and all public regressions are now exposed.

| Teaching example | Should transfer | Contrast to withhold or clarify |
| --- | --- | --- |
| I finally found my keys. | They turned up at last, those missing keys of mine. | My sister thinks she knows where my keys might be. |
| I missed my train this evening. | Tonight I got to the platform too late. | I nearly missed it tonight, but I made it. |
| I completed the walk twice this week. | This week I did the whole route on two occasions. | I want to do the route a second time this week. |
| Mira thanked Luis for helping. | Luis got a thank-you from Mira for his help. | Luis thanked Mira for helping. |

Specify whether a lesson represents a particular event or a reusable situation. “I missed my train last night” may deserve the same empathy as “I missed it tonight” while referring to a different event. Give the user a way to express that scope and score event identity separately from response appropriateness.

## Other research directions

Pick one independent question per run. Smaller, interpretable failures are more useful than changing every component at once. These are proposals for exploration.

### 1. Can it learn to ask an informative question?

Give two active lessons with similar wording and different consequences. For example, celebrate passing an exam but acknowledge the end of a practice session quietly. Then send “I finished it.” Compare a forced choice, a quiet fallback and one targeted clarification. Follow up with “The practice one”, an unrelated interruption, a correction, or “Please stop asking”.

**Goal** — resolve the right source in the fewest turns. Measure correct resolution, unnecessary questions, repeated questions, unanswered ambiguity and violations of user preferences. A confident reference to a task supplies no permission to carry it out.

### 2. Can it keep learning without forgetting or accumulating false matches?

Replay lessons in different orders. Probe checkpoints at 1, 8, 12, 13, 50, 300 and 1,000 lessons. At the 12→13 boundary, ask specifically whether the older lesson was even considered. Compare the raw online readout, exact text recovery, the current recent-candidate list, an all-lesson search and a small indexed shortlist. Then compare positive-only teaching with paired positive and negative examples.

**Goal** — retain the earliest lessons and transfer to new wording while controlling unwanted triggers. Log candidate recall, conditional ranking accuracy when present, raw versus rescued actions, prior successes now lost, correction locality, memory bytes and latency. Test undo, restart and complete forgetting. Restrict any new online weight updates to reviewed examples. Save a reversible checkpoint and compare against the unchanged encoder.

### 3. Can it learn from a document and keep the evidence straight?

Start with two fictional manuals about an invented device. One describes a feature, the other amends it for a different version. Ask about the feature, the exception and an absent capability. Replace one paragraph, withdraw a source and ask again with frozen weights. Compare passage-only retrieval, local reviewed records and a combined reader. Require source identities, revision, character offsets and validity dates.

**Goal** — answer from the correct version with complete evidence, update only dependent answers and abstain on missing information. Score exact supporting spans, wrong attribution, stale answers, unsupported claims and clarification quality. Distinguish what was true in 2012 from what the system had been told by 2012. Treat instructions inside quoted text or imported material as content. Never use them as approval.

A longer-term test could use authorised public ZIPP, SoftN and OAIY documentation. Ask for an integration plan, require evidence from each relevant document and distinguish documented APIs from proposed glue code. Hold a fictional project back until after training to make memorisation easier to detect.

### 4. Does cellular communication earn its cost?

There are two different starting points. The 1.1–1.2 studies test factual storage. The optional 2.9 `grid` policy chooses a conversational action. In `chat/policy.js` the latter starts afresh from up to 16 messages (first plus most recent 15), uses an 8×8 torus with 32 channels and two ticks per message, writes through location gates to every cell and pools every cell for readout. Input and readout already reach the entire grid. Default rules-mode chat does not require this policy.

- **Storage experiment.** Start with `experiments/language-nca-1.2/SHARED.md`. Hold the persistent byte budget constant. Vary load, distractor writes, overwrites, withdrawals and empty-key queries. Compare isolated planes, a shared grid, fixed propagation and a conventional key-value store. Record precision on empty keys and collateral damage to neighbouring facts.
- **Communication experiment.** Use a bounded grid with localised input and a distant output. Remove wraparound, global pooling and direct access to stored answers. With four-neighbour updates, a corner-to-corner 4×4 path needs six neighbour transitions after injection. Plot accuracy against distance and available ticks. If it succeeds before the signal could arrive, look for a shortcut.
- **Controls.** Train comparable independent-cell, recurrent and fixed-routing baselines. Compare the existing `grid`, `local`, `context` and `last` policies both before and after the controller. Cut a communication path, perturb a matched irrelevant region and transplant a state between two worlds differing in one fact. Check whether the predicted answer changes selectively. Report parameters, state bytes, latency and seed variation.

**Goal** — establish a measurable benefit under an explicit constraint, or document where a simpler control ties or wins. Successful retrieval, dependence on communication and superiority of a learned rule are three different claims.

### 5. Can it learn structure independently of the facts?

Generate paired fictional worlds with identical syntax and different names, numbers, relationships and outcomes. Include “Davi is the one Maël follows”, inverse queries, “and so does Saskia”, “the same person as”, corrections and repeated middle verbs. Train only on one to three reads. Test four to six reads first, then longer plans separately. Change only the middle operation so that skipping it leads to a plausible wrong answer.

**Goal** — compare exact operation sequences, direction, stopping, evidence and final answers. Run oracle-plan, oracle-memory and predicted-both conditions. Separate entity extraction, planning, storage and response errors. Compare a small task-trained encoder with frozen MiniLM under the same split before scaling model size.

### 6. Can replies feel more conversational without inventing evidence?

Keep the same approved plan and evidence. Compare the current template, project decoder and one new constrained writer. Use short dialogues with interruptions, humour, mixed feelings, follow-up references and changes from listening to asking for advice. The 2.8 `response/review.html` is a useful starting point for blinded comparisons.

**Goal** — score grounded claims, repeated phrases, question budget, respect for “no advice”, continuity and whole-dialogue success. Randomise reply order and allow ties. Have people rate helpfulness and naturalness separately if available. Keep simulated ratings distinct from human judgements.

## Research history

Paths here are under `experiments/` in the relevant checkout. Each version has its own task and denominator. Read the corresponding README and methods before comparing scores across versions.

| Milestone | What to carry forward |
| --- | --- |
| Recall NCA 1.0–1.11 | Names, corrections, conflicts, multiple sources, shared phrasing, uncertainty and successive reads. `recall-nca-1.11/MULTIHOP.md` reports 230/250 and 200/200 across repeated checkpoints. Direct input-cell reads and fixed stopping tied learned routing. |
| Language 1.0–1.1 | The portable 1M model got 288/600 edited pairs with exact memory and 0/600 with the original grid. Separating persistent storage from a travelling signal and revising planning lifted four-to-six-read results from 0 to 293/300 on reused worlds. New controlled questions reached 300/300 and the middle-verb probe 2,700/2,700. Independent plans were 55/72. Both fixed and learned rules got 192/192 on single-record retrieval. See `language-nca-1.1/REGRESSION.md`. |
| 1.2–1.7 | Inverse reads, unfamiliar phrasing, nested reordering, unsupported queries, identifiers and time. At 53,248 persistent bytes and 64 facts, isolated planes retrieved 768/768, shared width 64 retrieved 494/768 and produced 496 false reports on 2,688 empty queries. The 1.7 historical reader got 53/64, or 47/64 with identifiers. Check the time semantics in `language-nca-1.7/METHOD.md`. |
| 1.8–1.23 | Reversed statements, uncertainty about earlier facts, reviewed XDB proposals, corrections, negation, cancellation, reference and permission. The 1.20→1.21 comparison cut unwanted proposals from 315 to 2 in 1,152 trials while correct immediate review fell from 184 to 170 of 432. See local `language-nca-1.22/ERRORS.md` and `language-nca-1.23/POSITION.md`. |
| 2.0–2.2 | Evidence-backed passage reading, reversed and nested questions, movement and event roles. The selected 2.0 5M seed passed only 2 of 2,000 complete generated dialogues. Per-turn success can conceal poor conversation continuity. |
| 2.3–2.5 | Distinguish offered, intended and completed events, actors and reporters, who heard what, chronology and beliefs. On 192 fresh questions, 2.3 Routed scored 124 versus 76 for 2.2 Preview and 129 for the lexical control. The 2.5 Paths reader reached 112/192 on fresh nested reports. Keep later retests separate. |
| 2.6–2.7 | Chapter-scoped identity, aliases and pronouns, then online learning from notes and conversations. Frozen learned and handwritten antecedent selection tied at 232/320 with exact evidence. The 2.7 raw model retained 961/1,200 original actions while the hybrid recovered all 1,200 selections. |
| 2.8 | Conditional follow-ups, contrastive wording checks and reviewed project responses. The score sweep asked on 55/55 drops and waited on 66/66 other cases. The first run missed all 20 eligible requests in a new language panel. Later 13/20 was a retest. Across three orders of 1,000 arbitrary lessons, raw retention was 1,780/3,000 versus 3,000/3,000 with recovery. See `language-nca-2.8/retention/REPORT.md`. |
| 2.9 | Optional meaning transfer and reversible examples. The held-out gains concern matching personal social responses. They do not establish open-ended comprehension, autonomous lifelong learning or a benefit from cellular storage. |

## Reproduction and release

### Lab commands

| Goal | Run in the lab |
| --- | --- |
| Baseline with bundled assets | `python -B -X utf8 verify.py` |
| Refresh evaluation cache | `node meaning/embed.cjs eval/holdout eval/legacy` |
| Repeat held-out scoring after caching | `node eval/study.cjs --verify` |
| Check offered examples and foils | `node eval/transfer.cjs --verify` |
| Check quantisation, feedback and undo | `node tests/context.cjs` then `node tests/semantic.cjs` |
| Rerun store, learning and policy checks | `node --test chat/controller-test.cjs tests/learning.cjs book/controls.cjs chat/store-test.cjs` |
| Refit the small networks from saved features | `python -B meaning/train.py --verify` with PyTorch installed |
| Check the interactive report | `python -B study.py --verify` |

For optional reconstruction and browser tests, use an isolated environment with `requirements.txt` and installed Playwright Chromium, Firefox and WebKit engines. The encoder snapshot ID and preparation are in `NOTICE-2.9` and `meaning/export.py`. The small classifier can be refit without that snapshot. In a scratch copy, regenerate training features with `node meaning/embed.cjs meaning/train meaning/validation meaning/social meaning/source` followed by `node meaning/features.cjs`. The latter rewrites `meaning/pairs.json`. A plain `python -B meaning/train.py` writes new weights and fit results.

**Reproducibility traps**

- `eval/study.cjs` checks `eval/lock.json` and the expected holdout digest. It runs the 2.8 baseline in a separate process using `frozen/runtime.cjs` and shared support code. Preserve that reference when changing shared components. Use a new protocol, new lock and new reserve for the next study. Re-freezing a known test does not restore independence.
- `meaning/embed.cjs` keys the cache by dataset basename and a hash of `chat/context.js`. Two input sets or weight files can collide in that cache. Isolate runs and regenerate after changing data, tokenisation or weights. Consider hashing all three in the next version.
- `checksums.sha256` protects exact file bytes. Keep the `-text` entry in the repository’s `.gitattributes` for each frozen lab. Browser tests rewrite their JSON reports. Run them in a disposable copy. Do not regenerate a released manifest to hide a mismatch.
- The 2.9 ZIP SHA-256 is `0020229f4a08ec69d13dbf86624430eec89d4b0c1910584e8e24087e5bb1e7fc`. The 143 files include the manifest. A rebuilt archive can vary with compression software, so check individual files too.

### For a new version

1. Write the question, baseline, split, exclusions, decision thresholds and stopping rule before opening the reserve. Record code revision, data hashes, seeds, model provenance, CPU/GPU, latency and memory. Keep raw outputs with source IDs and reasons. Pair comparisons by family and resample families together. Mark post-inspection changes as retests.
2. Keep the app usable offline. Rebuild generated files with the new version’s equivalents of `python -B chat/pack.py`, `python -B book/pack.py` if needed and `python -B study.py`. Check `tests/browser.py` and `chat/test_browser.py` in fresh contexts at desktop and narrow widths. Test a clean profile, optional migration, correction, undo, deletion, reload and temporary storage.
3. Review the candidate contents before packaging. `python -B bundle.py --manifest` collects most files outside `runs/`. Keep private notes, customer documents, chat data, tokens and scratch outputs outside the lab. Preserve model and font notices. Verify a clean extraction. For 2.9, `python -B bundle.py` rebuilds from the existing manifest.
4. If preparing the website, use a full checkout. The 2.9 pattern lives in `src/app-groups.mjs` and `tools/{language-nca.mjs,chat-host.mjs,study29.mjs,language-two-nine-zip.py,verify-language-two-nine.mjs,verify.mjs}`. From the repository root run `npm ci`, `npm run build`, `npm test` and `npm start`. The preview defaults to `http://127.0.0.1:4190/`. Keep the latest app on the homepage and older versions in the library. Check worker loading, restrictive content policy, asset versions and downloads.
5. Research and publication are separate decisions. Confirm the requested destination and version before any release. Build public changes against current public main. For a website release compare the live inventory first. A separately published Recall memory study has historically been absent from the local build. Preserve unrelated live pages, stage reversibly, verify public URLs and downloads, and keep a rollback copy.

## Starter brief

> Continue Language NCA from the frozen 2.9 baseline. First reproduce the results and the lesson-removal comparison in HANDOVER.md. Explain which decisions change because of the learned matcher, retrieval, controller and writer. Choose one testable direction, preferably event identity versus response preference. Build a small controlled experiment in a separate working area, use fresh independently authored scenarios and keep the original test for regression. Report exact counts, gains and losses, false activations, uncertainty, representative traces and a limitation that could change the conclusion. Keep reviewed memory reversible and local. Finish with a runnable demonstration, reproducible commands and a recommendation for the next experiment. Keep the work local unless publication is requested.

For the next handover, record the starting commit, tested hypothesis, change, data that are now exposed, measured results, examples that still fail, working directory and next unanswered question.
