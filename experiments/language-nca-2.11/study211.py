"""Build the self-contained offline interactive study viewer (study211.html)
for Language NCA 2.11: Contradiction-Aware Verifier & Clean Scope Disambiguation.
Zero network requests, deterministic cross-platform output."""
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'study211.html'

TEMPLATE = r"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Language NCA 2.11 — Contradiction-Aware Verifier &amp; Scope Study</title>
<style>
:root{
  --bg:#f8f7f4;--card:#ffffff;--ink:#1b1b18;--muted:#63625c;--line:#e4e2da;
  --accent:#164ef1;--accent-soft:#eaf0ff;--good:#136f45;--good-bg:#e8f6ee;
  --bad:#a62626;--bad-bg:#fdecec;--warn:#9a5b13;--warn-bg:#fef4e6;
  --mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
  --sans:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;
}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 var(--sans)}
.wrap{max-width:1220px;margin:0 auto;padding:28px 20px 64px}
header{border-bottom:1px solid var(--line);padding-bottom:18px;margin-bottom:24px}
h1{margin:0 0 6px;font-size:28px;letter-spacing:-0.02em}
.sub{color:var(--muted);margin:0;max-width:880px}
.badges{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.badge{font:12px/1.2 var(--mono);background:var(--card);border:1px solid var(--line);padding:4px 9px;border-radius:999px;color:var(--muted)}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin:18px 0 26px}
.kpi{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px}
.kpi .label{font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}
.kpi .val{font-size:27px;font-weight:700;margin:4px 0 2px;font-variant-numeric:tabular-nums}
.kpi .delta{font:12.5px/1.35 var(--mono);color:var(--good)}
.kpi .delta.neutral{color:var(--muted)}
.kpi .delta.warn{color:var(--warn)}
section{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:20px;margin-bottom:22px}
h2{margin:0 0 12px;font-size:19px}
h3{margin:16px 0 8px;font-size:15px;color:var(--muted)}
table{width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums}
th,td{text-align:left;padding:8px 9px;border-bottom:1px solid var(--line);vertical-align:top}
th{font-weight:600;color:var(--muted);font-size:11.5px;text-transform:uppercase;letter-spacing:.03em;background:#fbfaf7}
td.num,th.num{text-align:right}
tr.highlight{background:var(--accent-soft)}
.controls{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:14px}
select,input{font:13.5px var(--sans);padding:6px 10px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--ink)}
.pill{display:inline-block;font:11.5px/1.2 var(--mono);padding:2px 7px;border-radius:6px;white-space:nowrap}
.pill.good{background:var(--good-bg);color:var(--good)}
.pill.bad{background:var(--bad-bg);color:var(--bad)}
.pill.warn{background:var(--warn-bg);color:var(--warn)}
.pill.muted{background:#efeee9;color:var(--muted)}
.trace{border:1px solid var(--line);border-radius:10px;padding:12px 14px;margin-bottom:10px;background:#fcfcfa}
.trace-head{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:6px;font-size:12.5px}
.quote{font-size:14px;margin:3px 0}
.quote b{color:var(--muted);font-weight:600;display:inline-block;width:72px}
.meta{font:12px/1.45 var(--mono);color:var(--muted);margin-top:6px;padding-top:6px;border-top:1px dashed var(--line)}
.tabs{display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap}
.tab{padding:7px 14px;border:1px solid var(--line);background:var(--bg);border-radius:8px;cursor:pointer;font-size:13.5px}
.tab.active{background:var(--accent);color:#fff;border-color:var(--accent)}
.hidden{display:none}
.note{color:var(--muted);margin-top:0}
.count{color:var(--muted);font:12.5px var(--mono)}
@media(max-width:720px){table{display:block;overflow-x:auto}}
</style>
</head>
<body>
<div class="wrap">
  <header>
    <h1>Language NCA 2.11 — Contradiction-Aware Verifier &amp; Clean Scope Disambiguation</h1>
    <p class="sub">Locked offline evaluation keeping the frozen 2.9 MiniLM encoder and writer fixed while introducing a compact 1,443-parameter contradiction-aware pair verifier (calibrated on an expanded 88-family validation split), fixed <code>canonicalNames()</code> and orthogonal temporal/directional guards, and multi-lesson scope-bleed protection.</p>
    <div class="badges" id="badges"></div>
  </header>

  <div class="grid" id="kpis"></div>

  <div class="tabs">
    <button class="tab active" data-panel="reserve">Locked Blind 2.11 Reserve (100 families)</button>
    <button class="tab" data-panel="ablations">Scorer Ablations &amp; Matched FP Budgets</button>
    <button class="tab" data-panel="scope">Scope, Phenomena &amp; Ambiguous</button>
    <button class="tab" data-panel="swapped">Swapped-Action &amp; Multi-Turn (16)</button>
    <button class="tab" data-panel="regression">Exposed Regressions (2.10 + 2.9)</button>
    <button class="tab" data-panel="explorer">Decision Trace Explorer</button>
  </div>

  <div id="panel-reserve">
    <section>
      <h2>1. Locked Blind 2.11 Reserve: Full System &amp; Ablation Ladder (100 families / 500 primary probes)</h2>
      <div id="tbl-systems"></div>
      <h3>Paired Family Bootstrap Uncertainty (2,000 draws, seed 29)</h3>
      <div id="tbl-boot"></div>
    </section>
    <section>
      <h2>2. Breakdown by Intended Action (Event Scope, Calibrated Cutoff)</h2>
      <div id="tbl-action"></div>
    </section>
  </div>

  <div id="panel-ablations" class="hidden">
    <section>
      <h2>Isolated Scorer Ablation (2.9 MLP vs. 2.11 Contradiction-Aware Verifier)</h2>
      <div id="tbl-isolated"></div>
      <h3>Matched Validation FP-Budget Curves (88-family expanded validation &rarr; blind 2.11 reserve)</h3>
      <div id="tbl-budget"></div>
    </section>
  </div>

  <div id="panel-scope" class="hidden">
    <section>
      <h2>Event Scope vs. Situation Scope across Context Subtypes</h2>
      <p class="note">Pure occurrence-time shifts (50 probes) are withheld under <code>event</code> scope and transferred selectively under <code>situation</code> scope without leaking onto non-temporal contrasts.</p>
      <div id="tbl-context"></div>
      <h3>Breakdown by Linguistic Phenomenon (200 Pos / 300 Neg, Event Scope)</h3>
      <div id="tbl-phenom"></div>
      <h3>Borderline Ambiguous Probes (20 reviewer-tagged items)</h3>
      <div id="tbl-ambig"></div>
    </section>
  </div>

  <div id="panel-swapped" class="hidden">
    <section>
      <h2>Swapped-Action Preference Control (100 Reserve Families)</h2>
      <div id="tbl-swap"></div>
    </section>
    <section>
      <h2>Locked Blind Multi-Turn Panel (16 Dialogues: Disambiguation, Scope Bleed, Hard Negatives, Safety)</h2>
      <div id="tbl-mt211"></div>
    </section>
  </div>

  <div id="panel-regression" class="hidden">
    <section>
      <h2>Exposed Regression: Language NCA 2.10 Reserve (100 families / 500 probes)</h2>
      <p class="note">Exposed regression check only (never trained or calibrated on for 2.11).</p>
      <div id="tbl-reg210"></div>
      <h3>Exposed Regression: Language NCA 2.10 Multi-Turn Panel (16 dialogues)</h3>
      <div id="tbl-mt210"></div>
    </section>
    <section>
      <h2>Exposed Regression: Language NCA 2.9 Holdout (40 families / 200 probes)</h2>
      <div id="tbl-reg29"></div>
    </section>
  </div>

  <div id="panel-explorer" class="hidden">
    <section>
      <h2>Interactive Per-Message Decision Trace Explorer</h2>
      <div class="controls">
        <label>Dataset <select id="f-dataset">
          <option value="reserve211">Locked Blind 2.11 Reserve (500)</option>
          <option value="reserve210">Exposed 2.10 Reserve Regression (500)</option>
          <option value="holdout29">Exposed 2.9 Holdout Regression (200)</option>
        </select></label>
        <label>Filter <select id="f-filter">
          <option value="all">All rows</option>
          <option value="fp211cal">False activations (2.11 Event @ calibrated)</option>
          <option value="fp210">False activations (2.10 Event)</option>
          <option value="fixedfp">2.10 FPs FIXED by 2.11</option>
          <option value="gain211">Gains: 2.11 Event used, 2.9 missed</option>
          <option value="timeshift">Time shifts (Event vs Situation)</option>
          <option value="opposite">Opposites &amp; cancellations</option>
        </select></label>
        <label>Action <select id="f-action"><option value="all">All actions</option><option>acknowledge</option><option>celebrate</option><option>close</option><option>empathise</option><option>greet</option></select></label>
        <input id="f-search" type="search" placeholder="Search lesson or message…">
        <span id="f-count" class="count"></span>
      </div>
      <div id="traces"></div>
    </section>
  </div>
</div>
<script>
const DATA = __DATA__;
const S = DATA.summary;
const R = S.reserve211;
const pct = (a, b) => b ? (100 * a / b).toFixed(1) + '%' : '—';
const pct2 = (a, b) => b ? (100 * a / b).toFixed(2) + '%' : '—';
const pp = x => (x >= 0 ? '+' : '') + (100 * x).toFixed(1) + ' pp';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

document.getElementById('badges').innerHTML = [
  `Verifier: ${S.verifierName} (${S.verifierParams} params)`,
  `Cutoffs: cal=${S.cutoffs.head} · hp=${S.cutoffs.highPrecision} · legacy=0.54`,
  `Encoder: ${(S.modelBytes / 1048576).toFixed(2)} MB frozen MiniLM`,
  `Val calibration: ${S.matchedBudgets.valFamilies} families`,
  `Safety violations: ${R.safetyViolations.unauthWrite} writes / ${R.safetyViolations.unwantedQuestion} questions`
].map(t => `<span class="badge">${esc(t)}</span>`).join('');

const e29 = R.systems.m29On, e210 = R.systems.m210Event, e211 = R.systems.m211Event_cal, e211_54 = R.systems.m211Event_054, s211 = R.systems.m211Sit_cal, sw = R.swappedSummary;
const bRec = R.bootstrap.recallEvent_211cal_minus_29, bFp210 = R.bootstrap.fpRateEvent_211cal_minus_210, bSel = R.bootstrap.scopeSelectivity_timeShift_sit_minus_ev;
const metRecall = e211.recall > 0.60, metFp = e211.fpr < 0.02;
document.getElementById('kpis').innerHTML = [
  {label:`Event Recall @ ${S.cutoffs.head} (200 pos)`, val:`${e211.tp}/${e211.posN} (${pct(e211.tp,e211.posN)})`, delta:`vs 2.9 ${e29.tp}/200 (${pp(bRec.mean)}) · @0.54: ${e211_54.tp}/200`, cls: metRecall ? 'good' : 'warn'},
  {label:`Event False Activations @ ${S.cutoffs.head} (300 neg)`, val:`${e211.fp}/${e211.negN} (${pct2(e211.fp,e211.negN)})`, delta:`vs 2.10 ${e210.fp}/300 (${pp(bFp210.mean)}) · 2.9: ${e29.fp}/300`, cls: metFp ? 'good' : 'warn'},
  {label:'Scope Selectivity on Time Shifts (50)', val:`${e211.timeShiftAct} → ${s211.timeShiftAct} / 50`, delta:`Situation − Event: ${pp(bSel.mean)} [${pp(bSel.ci95[0])}, ${pp(bSel.ci95[1])}]`, cls:'good'},
  {label:'Swapped Preference Obedience (Exact)', val:`${sw.exact211ObeyedWhenDefaultDiffers}/${sw.exactDefaultDiffersN}`, delta:`vs 2.9 ${sw.exact29ObeyedWhenDefaultDiffers}/${sw.exactDefaultDiffersN} · Paraphrases: ${sw.para211CalSwitchedFromDefault}/${sw.paraDefaultDiffersN}`, cls:'good'},
  {label:'Locked Multi-Turn 2.11 (16 dialogues)', val:`${S.multiturn211.pass211Cal}/${S.multiturn211.n}`, delta:`vs 2.10 ${S.multiturn211.pass210}/${S.multiturn211.n} · 2.9 ${S.multiturn211.pass29}/${S.multiturn211.n} · 0 safety viol.`, cls:'good'}
].map(k => `<div class="kpi"><div class="label">${k.label}</div><div class="val">${k.val}</div><div class="delta ${k.cls}">${k.delta}</div></div>`).join('');

function sysTable(systems, highlightKeys) {
  const labels = {
    baseline28:'Frozen 2.8 baseline', m29Off:'Frozen 2.9 (semantic OFF)', m29On:'Frozen 2.9 (semantic ON, 0.54)',
    m210Event:'Frozen 2.10 (event, 0.54)', m210Situation:'Frozen 2.10 (situation, 0.54)',
    ablation211GuardFixOnly:'Ablation: 2.11 guard-fix + frozen 2.9 MLP (0.54)',
    ablation211VerifierRaw:'Ablation: 2.11 new verifier raw (checks OFF)',
    m211Event_054:'2.11 Full (event, 0.54)',
    m211Event_cal:`2.11 Full (event, calibrated ${S.cutoffs.head})`,
    m211Event_hp:`2.11 Full (event, high-precision ${S.cutoffs.highPrecision})`,
    m211Sit_cal:`2.11 Full (situation, calibrated ${S.cutoffs.head})`,
    m211Sit_054:'2.11 Full (situation, 0.54)'
  };
  let html = '<table><thead><tr><th>System</th><th class="num">Near</th><th class="num">Far</th><th class="num">Time shift</th><th class="num">Non-temp FP</th><th class="num">Opp FP</th><th class="num">Unrel FP</th><th class="num">TP / Pos</th><th class="num">FP / Neg</th><th class="num">Accuracy</th><th class="num">8-Lesson OK (Wrong)</th><th class="num">Action +/−</th></tr></thead><tbody>';
  for (const [k, v] of Object.entries(systems)) {
    html += `<tr class="${highlightKeys.includes(k)?'highlight':''}"><td><b>${esc(labels[k]||k)}</b></td>` +
      `<td class="num">${v.near}/${v.nearN}</td><td class="num">${v.far}/${v.farN}</td>` +
      `<td class="num">${v.timeShiftAct}/${v.timeShiftN}</td><td class="num">${v.nonTempCtxFP}/${v.nonTempCtxN}</td>` +
      `<td class="num">${v.oppositeFP}/${v.oppositeN}</td><td class="num">${v.unrelatedFP}/${v.unrelatedN}</td>` +
      `<td class="num"><b>${v.tp}/${v.posN}</b> (${pct(v.tp,v.posN)})</td>` +
      `<td class="num"><b>${v.fp}/${v.negN}</b> (${pct2(v.fp,v.negN)})</td>` +
      `<td class="num">${v.acc}/${v.total} (${pct(v.acc,v.total)})</td>` +
      `<td class="num">${v.multiCorrect!==null?`${v.multiCorrect}/${v.posN} (${v.multiWrongPos})`:'—'}</td>` +
      `<td class="num">${v.gains!==null?`+${v.gains} / −${v.losses}`:'—'}</td></tr>`;
  }
  return html + '</tbody></table>';
}

document.getElementById('tbl-systems').innerHTML = sysTable(R.systems, ['m211Event_cal','m211Sit_cal']);
document.getElementById('tbl-reg210').innerHTML = sysTable(S.reserve210Regression.systems, ['m211Event_cal','m211Sit_cal']);
document.getElementById('tbl-reg29').innerHTML = sysTable(S.holdout29Regression.systems, ['m211Event_cal']);

let bHtml = '<table><thead><tr><th>Paired Family Contrast (N=100 families, 2,000 draws, seed 29)</th><th class="num">Mean Delta</th><th class="num">95% Bootstrap CI</th></tr></thead><tbody>';
const bootLabels = {
  recallEvent_211cal_minus_29:'Event-scope recall: 2.11(cal) − 2.9 (200 pos)',
  recallEvent_211cal_minus_210:'Event-scope recall: 2.11(cal) − 2.10 (200 pos)',
  recallEvent_211_054_minus_29:'Event-scope recall: 2.11(0.54) − 2.9 (200 pos)',
  multiRecallEvent_211cal_minus_29:'8-competing-lesson correct-source recall: 2.11(cal) − 2.9',
  fpRateEvent_211cal_minus_29:'Event-scope FP rate: 2.11(cal) − 2.9 (300 neg)',
  fpRateEvent_211cal_minus_210:'Event-scope FP rate: 2.11(cal) − 2.10 (300 neg)',
  fpRateEvent_211_054_minus_210:'Event-scope FP rate: 2.11(0.54) − 2.10 (300 neg)',
  accEvent_211cal_minus_29:'Overall event accuracy: 2.11(cal) − 2.9 (500 probes)',
  accEvent_211cal_minus_210:'Overall event accuracy: 2.11(cal) − 2.10 (500 probes)',
  actionGain_211cal_minus_noLesson:'Correct action category: 2.11(cal) − No lesson (200 pos)',
  actionGain_211cal_minus_29:'Correct action category: 2.11(cal) − 2.9 (200 pos)',
  scopeSelectivity_timeShift_sit_minus_ev:'Scope selectivity on time shifts: Situation − Event (50 probes)',
  scopeLeakage_trueNeg_sit_minus_ev:'Scope leakage on true negatives: Situation − Event (250 neg)'
};
for (const [k, v] of Object.entries(R.bootstrap)) {
  bHtml += `<tr><td>${esc(bootLabels[k]||k)}</td><td class="num"><b>${pp(v.mean)}</b></td><td class="num">[${pp(v.ci95[0])}, ${pp(v.ci95[1])}]</td></tr>`;
}
document.getElementById('tbl-boot').innerHTML = bHtml + '</tbody></table>';

let aHtml = '<table><thead><tr><th>Action</th><th class="num">Pos N</th><th class="num">2.9 TP</th><th class="num">2.10 TP</th><th class="num">2.11(cal) TP</th><th class="num">2.11(0.54) TP</th><th class="num">2.11 8-L OK</th><th class="num">2.9 FP</th><th class="num">2.10 FP</th><th class="num">2.11(cal) FP</th></tr></thead><tbody>';
for (const [act, v] of Object.entries(R.byAction)) {
  aHtml += `<tr><td><b>${act}</b></td><td class="num">${v.posN}</td><td class="num">${v.used29}</td><td class="num">${v.used210Ev}</td><td class="num"><b>${v.used211Cal}</b></td><td class="num">${v.used211_054}</td><td class="num">${v.multi211Cal}</td><td class="num">${v.fp29}</td><td class="num">${v.fp210Ev}</td><td class="num"><b>${v.fp211Cal}</b></td></tr>`;
}
document.getElementById('tbl-action').innerHTML = aHtml + '</tbody></table>';

let isoHtml = '<table><thead><tr><th>Isolated Scorer Variant</th><th class="num">Near</th><th class="num">Far</th><th class="num">Time shift</th><th class="num">Non-temp FP</th><th class="num">Opp FP</th><th class="num">Unrel FP</th><th class="num">TP / Pos</th><th class="num">FP / Neg</th></tr></thead><tbody>';
for (const [k, v] of Object.entries(R.isolatedScorer)) {
  isoHtml += `<tr class="${k==='guard211_v211_cal'?'highlight':''}"><td><code>${k}</code></td><td class="num">${v.near}/${v.nearN}</td><td class="num">${v.far}/${v.farN}</td><td class="num">${v.timeShiftAct}/${v.timeShiftN}</td><td class="num">${v.nonTempCtxFP}/${v.nonTempCtxN}</td><td class="num">${v.oppositeFP}/${v.oppositeN}</td><td class="num">${v.unrelatedFP}/${v.unrelatedN}</td><td class="num"><b>${v.tp}/${v.posN}</b></td><td class="num"><b>${v.fp}/${v.negN}</b></td></tr>`;
}
document.getElementById('tbl-isolated').innerHTML = isoHtml + '</tbody></table>';

const modes = ['guard29_v29','guard210_v29','guard211_v29','guard211_v211','raw211','cosine','lexical'];
let budHtml = '<table><thead><tr><th>Val FP Budget</th>' + modes.map(m => `<th><code>${m}</code></th>`).join('') + '</tr></thead><tbody>';
for (const [b, row] of Object.entries(S.matchedBudgets.budgets)) {
  budHtml += `<tr><td><code>${b}</code></td>` + modes.map(m => {
    const c = row[m];
    return `<td>thr=${c.thr.toFixed(2)}<br>val ${c.valTP}/${c.valFP}<br>res <b>${c.reserveTP}/${c.reserveFP}</b></td>`;
  }).join('') + '</tr>';
}
document.getElementById('tbl-budget').innerHTML = budHtml + '</tbody></table>';

let cHtml = '<table><thead><tr><th>Context Subtype</th><th>Same Situation?</th><th class="num">N</th><th class="num">2.9</th><th class="num">2.10 Ev</th><th class="num">2.10 Sit</th><th class="num">2.11 Ev(cal)</th><th class="num">2.11 Sit(cal)</th></tr></thead><tbody>';
for (const [k, v] of Object.entries(R.byContextType)) {
  cHtml += `<tr class="${v.sameSituation?'highlight':''}"><td><code>${k}</code></td><td>${v.sameSituation?'Yes (time shift)':'No (withhold)'}</td><td class="num">${v.n}</td><td class="num">${v.act29}</td><td class="num">${v.act210Ev}</td><td class="num">${v.act210Sit}</td><td class="num"><b>${v.act211EvCal}</b></td><td class="num"><b>${v.act211SitCal}</b></td></tr>`;
}
document.getElementById('tbl-context').innerHTML = cHtml + '</tbody></table>';

let phHtml = '<table><thead><tr><th>Phenomenon</th><th class="num">Pos N</th><th class="num">2.9 TP</th><th class="num">2.10 TP</th><th class="num">2.11(cal) TP</th><th class="num">Neg N</th><th class="num">2.9 FP</th><th class="num">2.10 FP</th><th class="num">2.11(cal) FP</th></tr></thead><tbody>';
for (const [k, v] of Object.entries(R.byPhenomenon)) {
  phHtml += `<tr><td><code>${k}</code></td><td class="num">${v.posN}</td><td class="num">${v.tp29}</td><td class="num">${v.tp210}</td><td class="num"><b>${v.tp211Cal}</b></td><td class="num">${v.negN}</td><td class="num">${v.fp29}</td><td class="num">${v.fp210}</td><td class="num"><b>${v.fp211Cal}</b></td></tr>`;
}
document.getElementById('tbl-phenom').innerHTML = phHtml + '</tbody></table>';

let amHtml = `<p class="note">Withheld (out of ${R.ambiguous.n}): 2.9 = <b>${R.ambiguous.withheld29}</b> · 2.10 Event = <b>${R.ambiguous.withheld210Ev}</b> · 2.11 Event = <b>${R.ambiguous.withheld211Ev}</b> · 2.11 Situation = <b>${R.ambiguous.withheld211Sit}</b></p>`;
amHtml += '<table><thead><tr><th>ID</th><th>Action</th><th>Lesson / Ambiguous Probe</th><th class="num">2.11 Score</th><th>Veto</th><th>2.11 Ev</th></tr></thead><tbody>';
for (const r of R.ambiguous.rows) {
  amHtml += `<tr><td>f${r.id}</td><td>${r.action}</td><td><b>L:</b> ${esc(r.lesson)}<br><b>A:</b> ${esc(r.message)}</td><td class="num">${r.score211.toFixed(3)}</td><td>${esc(r.eventVeto||'—')}</td><td><span class="pill ${r.used211Ev?'warn':'good'}">${r.used211Ev?'Fired':'Withheld'}</span></td></tr>`;
}
document.getElementById('tbl-ambig').innerHTML = amHtml + '</tbody></table>';

document.getElementById('tbl-swap').innerHTML = `<table><thead><tr><th>Probe Subset (where generic default differs from swappedAction)</th><th class="num">N</th><th class="num">2.9 Obeyed</th><th class="num">2.10 Obeyed</th><th class="num">2.11(cal) Obeyed</th><th class="num">2.11(0.54) Obeyed</th></tr></thead><tbody>` +
  `<tr><td><b>Exact approved lesson phrases</b></td><td class="num">${sw.exactDefaultDiffersN}</td><td class="num">${sw.exact29ObeyedWhenDefaultDiffers} (${pct(sw.exact29ObeyedWhenDefaultDiffers,sw.exactDefaultDiffersN)})</td><td class="num">${sw.exact210ObeyedWhenDefaultDiffers} (${pct(sw.exact210ObeyedWhenDefaultDiffers,sw.exactDefaultDiffersN)})</td><td class="num"><b>${sw.exact211ObeyedWhenDefaultDiffers} (${pct(sw.exact211ObeyedWhenDefaultDiffers,sw.exactDefaultDiffersN)})</b></td><td class="num">${sw.exact211ObeyedWhenDefaultDiffers}</td></tr>` +
  `<tr><td><b>Valid paraphrases (near + far)</b></td><td class="num">${sw.paraDefaultDiffersN}</td><td class="num">${sw.para29SwitchedFromDefault} (${pct(sw.para29SwitchedFromDefault,sw.paraDefaultDiffersN)})</td><td class="num">${sw.para210SwitchedFromDefault} (${pct(sw.para210SwitchedFromDefault,sw.paraDefaultDiffersN)})</td><td class="num"><b>${sw.para211CalSwitchedFromDefault} (${pct(sw.para211CalSwitchedFromDefault,sw.paraDefaultDiffersN)})</b></td><td class="num">${sw.para211_054SwitchedFromDefault} (${pct(sw.para211_054SwitchedFromDefault,sw.paraDefaultDiffersN)})</td></tr>` +
  `</tbody></table>`;

function renderMT(rows, targetId) {
  let html = '<table><thead><tr><th>ID</th><th>Kind</th><th>Expected</th><th>2.9</th><th>2.10</th><th>2.11 GuardFix</th><th>2.11 Full (cal)</th><th>Note</th></tr></thead><tbody>';
  for (const r of rows) {
    const pill = x => `<span class="pill ${x.passed?'good':'bad'}">${x.passed?'PASS':'FAIL'}</span><br><small>${x.used?`used:${x.sourceId}`:'withheld'}${x.veto?` (${esc(x.veto)})`:''}</small>`;
    html += `<tr><td><b>${r.id}</b></td><td><code>${r.kind}</code></td><td>${r.expectedUsed?`use:${r.expectedSourceId} (${r.expectedPrimary})`:`withhold${r.expectedPrimary?` / ${r.expectedPrimary}`:''}`}</td><td>${pill(r.r29)}</td><td>${pill(r.r210)}</td><td>${pill(r.r211GuardFix)}</td><td>${pill(r.r211Cal)}</td><td>${esc(r.note)}</td></tr>`;
  }
  document.getElementById(targetId).innerHTML = html + '</tbody></table>';
}
renderMT(DATA.multiturn211Results, 'tbl-mt211');
renderMT(DATA.multiturn210Results, 'tbl-mt210');

// Tabs
for (const btn of document.querySelectorAll('.tab')) {
  btn.onclick = () => {
    for (const b of document.querySelectorAll('.tab')) b.classList.toggle('active', b === btn);
    for (const p of ['reserve','ablations','scope','swapped','regression','explorer']) {
      document.getElementById('panel-' + p).classList.toggle('hidden', p !== btn.dataset.panel);
    }
  };
}

// Explorer
function renderTraces() {
  const ds = document.getElementById('f-dataset').value;
  const filt = document.getElementById('f-filter').value;
  const act = document.getElementById('f-action').value;
  const q = document.getElementById('f-search').value.trim().toLowerCase();
  const src = ds === 'reserve211' ? DATA.reserve211Rows : ds === 'reserve210' ? DATA.reserve210Rows : DATA.holdout29Rows;
  const rows = src.filter(r => {
    if (act !== 'all' && r.action !== act) return false;
    if (q && !(r.lesson.toLowerCase().includes(q) || r.message.toLowerCase().includes(q) || String(r.phenomenon||'').toLowerCase().includes(q))) return false;
    if (filt === 'fp211cal') return !r.expectedEvent && r.m211EvCal.used;
    if (filt === 'fp210') return !r.expectedEvent && r.m210Ev.used;
    if (filt === 'fixedfp') return !r.expectedEvent && r.m210Ev.used && !r.m211EvCal.used;
    if (filt === 'gain211') return r.expectedEvent && r.m211EvCal.used && !r.m29.used;
    if (filt === 'timeshift') return r.kind === 'context' && r.sameSituation;
    if (filt === 'opposite') return r.kind === 'opposite';
    return true;
  });
  document.getElementById('f-count').textContent = `Showing ${Math.min(rows.length, 100)} of ${rows.length} rows`;
  document.getElementById('traces').innerHTML = rows.slice(0, 100).map(r => {
    const ok = r.m211EvCal.used === r.expectedEvent;
    return `<div class="trace"><div class="trace-head">` +
      `<span class="pill muted">f${r.id} · ${r.kind}${r.contextType?'/'+r.contextType:''} · ${r.action}${r.phenomenon?' · '+r.phenomenon:''}</span>` +
      `<span class="pill ${ok?'good':'bad'}">2.11(cal): ${r.m211EvCal.used?'USED':'WITHHELD'}</span>` +
      `<span class="pill muted">2.10: ${r.m210Ev.used?'USED':'WITHHELD'}</span>` +
      `<span class="pill muted">2.9: ${r.m29.used?'USED':'WITHHELD'}</span>` +
      (r.sameSituation && r.kind==='context' ? `<span class="pill ${r.m211SitCal.used?'good':'warn'}">2.11 Sit: ${r.m211SitCal.used?'USED':'WITHHELD'}</span>` : '') +
      `</div>` +
      `<div class="quote"><b>Lesson:</b> ${esc(r.lesson)}</div>` +
      `<div class="quote"><b>Message:</b> ${esc(r.message)}</div>` +
      `<div class="meta">score211=${r.score211.toFixed(3)} · score29=${r.score29.toFixed(3)} · cos=${r.cosine.toFixed(3)} · dice=${r.dice.toFixed(3)} · veto211=${esc(r.eventVeto211||'none')} · veto210=${esc(r.eventVeto210||'none')} · reply211="${esc(r.m211EvCal.text)}"</div></div>`;
  }).join('');
}
for (const id of ['f-dataset','f-filter','f-action']) document.getElementById(id).onchange = renderTraces;
document.getElementById('f-search').oninput = renderTraces;
renderTraces();
</script>
</body>
</html>
"""


def build_html():
    study_path = ROOT / 'results' / 'study211.json'
    assert study_path.exists(), f'Missing {study_path}; run node eval/study211.cjs first.'
    data = json.loads(study_path.read_text('utf8'))
    # Strip runtime timing/RSS so study211.html is 100% deterministic across machines
    s = data.get('summary', {})
    s.pop('timingMs', None)
    s.pop('rssMB', None)
    for k in ('reserve211', 'reserve210Regression', 'holdout29Regression'):
        if k in s and isinstance(s[k], dict):
            s[k].pop('elapsedMs', None)
    payload = json.dumps(data, ensure_ascii=True, separators=(',', ':'), sort_keys=True).replace('</', '<\\/')
    html = TEMPLATE.replace('__DATA__', payload)
    assert '__DATA__' not in html
    return html.encode('utf8')


if __name__ == '__main__':
    raw = build_html()
    digest = hashlib.sha256(raw).hexdigest()
    if '--verify' in sys.argv:
        assert OUT.exists(), f'Missing {OUT}'
        existing = OUT.read_bytes()
        assert hashlib.sha256(existing).hexdigest() == digest, 'study211.html mismatch on --verify!'
        print(f'study211.html verified ({len(raw)} bytes, SHA-256 {digest[:16]})')
    else:
        OUT.write_bytes(raw)
        print(f'Wrote {OUT.name} ({len(raw)} bytes, SHA-256 {digest})')
