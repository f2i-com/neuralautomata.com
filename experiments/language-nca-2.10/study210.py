"""Build the self-contained offline interactive study viewer (study210.html)
for Language NCA 2.10: Event Identity vs. Response Preference.
No network requests, deterministic cross-platform output."""
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'study210.html'

TEMPLATE = r"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Language NCA 2.10 — Event Identity vs. Response Preference Study</title>
<style>
:root{
  --bg:#f8f7f4;--card:#ffffff;--ink:#1b1b18;--muted:#63625c;--line:#e4e2da;
  --accent:#1e5f74;--accent-soft:#e8f3f6;--good:#1d6f42;--good-bg:#e8f6ee;
  --bad:#a62626;--bad-bg:#fdecec;--warn:#9a5b13;--warn-bg:#fef4e6;
  --mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
  --sans:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;
}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 var(--sans)}
.wrap{max-width:1180px;margin:0 auto;padding:28px 20px 64px}
header{border-bottom:1px solid var(--line);padding-bottom:18px;margin-bottom:24px}
h1{margin:0 0 6px;font-size:28px;letter-spacing:-0.02em}
.sub{color:var(--muted);margin:0;max-width:840px}
.badges{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.badge{font:12px/1.2 var(--mono);background:var(--card);border:1px solid var(--line);padding:4px 9px;border-radius:999px;color:var(--muted)}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin:18px 0 26px}
.kpi{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px}
.kpi .label{font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}
.kpi .val{font-size:28px;font-weight:700;margin:4px 0 2px;font-variant-numeric:tabular-nums}
.kpi .delta{font:13px/1.3 var(--mono);color:var(--good)}
.kpi .delta.neutral{color:var(--muted)}
.kpi .delta.warn{color:var(--warn)}
section{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:20px;margin-bottom:22px}
h2{margin:0 0 12px;font-size:19px}
h3{margin:16px 0 8px;font-size:15px;color:var(--muted)}
table{width:100%;border-collapse:collapse;font-size:13.5px;font-variant-numeric:tabular-nums}
th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top}
th{font-weight:600;color:var(--muted);font-size:12px;text-transform:uppercase;letter-spacing:.03em;background:#fbfaf7}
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
@media(max-width:720px){table{display:block;overflow-x:auto}}
</style>
</head>
<body>
<div class="wrap">
  <header>
    <h1>Language NCA 2.10 — Event Identity vs. Response Preference</h1>
    <p class="sub">Controlled offline evaluation keeping the frozen 2.9 MiniLM encoder, 723-parameter pair classifier, cutoff (0.54), and writer fixed while separating event-contrast checks, explicit reversible lesson scope (<code>event</code> vs. <code>situation</code>), and controller priority for personal social preferences.</p>
    <div class="badges" id="badges"></div>
  </header>

  <div class="grid" id="kpis"></div>

  <div class="tabs">
    <button class="tab active" data-panel="reserve">Locked Blind Reserve (100 families / 500 probes)</button>
    <button class="tab" data-panel="scope">Scope Selectivity &amp; Context Breakdown</button>
    <button class="tab" data-panel="swapped">Swapped-Action &amp; Multi-Turn</button>
    <button class="tab" data-panel="regression">Exposed 2.9 Holdout Regression (40 families)</button>
    <button class="tab" data-panel="explorer">Decision Trace Explorer</button>
  </div>

  <div id="panel-reserve">
    <section>
      <h2>1. Locked Blind Reserve: Component Ablation &amp; Baselines (Strict Event Scope)</h2>
      <div id="tbl-systems"></div>
      <h3>Paired Family Bootstrap Uncertainty (2,000 draws, seed 29)</h3>
      <div id="tbl-boot"></div>
    </section>
    <section>
      <h2>2. Isolated 2×2 Scorer Ablation (0.54 vs. 0.89 × Checks On/Off)</h2>
      <div id="tbl-2x2"></div>
      <h3>Matched Validation FP-Budget Curves (calibrated on 2.9 validation.json → evaluated on 2.10 reserve)</h3>
      <div id="tbl-budget"></div>
    </section>
    <section>
      <h2>3. Breakdown by Intended Action (200 Positives / 300 Negatives, Event Scope)</h2>
      <div id="tbl-action"></div>
    </section>
  </div>

  <div id="panel-scope" class="hidden">
    <section>
      <h2>Event Scope vs. Situation Scope across Context Categories</h2>
      <p style="color:var(--muted);margin-top:0">Under <code>scope: "event"</code> (default), pure occurrence-time shifts (50 probes) are withheld as different events. Switching a lesson to <code>scope: "situation"</code> selectively activates transfer on those same-situation time shifts while continuing to withhold hearsay, future intent, hypotheticals, changed actors, changed quantities, questions, and opposites.</p>
      <div id="tbl-context"></div>
      <h3>Ambiguous Borderline Probes (20 reviewer-tagged items — abstention audit)</h3>
      <div id="tbl-ambig"></div>
    </section>
  </div>

  <div id="panel-swapped" class="hidden">
    <section>
      <h2>Swapped-Action Control (100 Reserve Families)</h2>
      <p style="color:var(--muted);margin-top:0">Each lesson is reassigned a plausible alternative personal action (<code>swappedAction</code>). A system that truly respects personal preference switches away from the generic default both on exact approved phrases and on valid paraphrases.</p>
      <div id="tbl-swap"></div>
    </section>
    <section>
      <h2>Multi-Turn Interruptions, Competing Lessons &amp; Safety Priority (16 Dialogues)</h2>
      <div id="tbl-mt"></div>
    </section>
  </div>

  <div id="panel-regression" class="hidden">
    <section>
      <h2>Exposed 2.9 Holdout Regression Check (40 families / 200 probes)</h2>
      <p style="color:var(--muted);margin-top:0">Marked explicitly as an exposed regression panel (never tuned on for 2.10).</p>
      <div id="tbl-reg"></div>
      <h3>2.9 Holdout Swapped-Action Control</h3>
      <div id="tbl-reg-swap"></div>
    </section>
  </div>

  <div id="panel-explorer" class="hidden">
    <section>
      <h2>Interactive Per-Message Decision Trace Explorer</h2>
      <div class="controls">
        <label>Dataset <select id="f-dataset"><option value="reserve">Locked 2.10 Reserve (500)</option><option value="holdout29">Exposed 2.9 Holdout (200)</option></select></label>
        <label>Filter <select id="f-filter">
          <option value="all">All rows</option>
          <option value="gain210">Gains: 2.10 Event used, 2.9 missed</option>
          <option value="loss210">Losses: 2.9 used, 2.10 Event missed</option>
          <option value="fp210ev">False activations (2.10 Event)</option>
          <option value="fp29">False activations (2.9)</option>
          <option value="timeshift">Time shifts (Event vs Situation)</option>
          <option value="nontemp">Non-temporal context contrasts</option>
          <option value="opposite">Opposites &amp; cancellations</option>
        </select></label>
        <label>Action <select id="f-action"><option value="all">All actions</option><option>acknowledge</option><option>celebrate</option><option>close</option><option>empathise</option><option>greet</option></select></label>
        <input id="f-search" type="search" placeholder="Search lesson or message…">
        <span id="f-count" style="color:var(--muted);font:12.5px var(--mono)"></span>
      </div>
      <div id="traces"></div>
    </section>
  </div>
</div>
<script>
const DATA = __DATA__;
const S = DATA.summary;
const R = S.reserve;
const pct = (a, b) => b ? (100 * a / b).toFixed(1) + '%' : '—';
const pp = x => (x >= 0 ? '+' : '') + (100 * x).toFixed(1) + ' pp';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

document.getElementById('badges').innerHTML = [
  `Cutoff: ${S.cutoff}`,
  `Encoder: ${(S.modelBytes / 1048576).toFixed(2)} MB frozen MiniLM`,
  `Classifier: ${S.pairWeightsParams} frozen params (0 newly trained)`,
  `Code sig: ${S.codeSig}`,
  `Safety violations: ${R.safetyViolations.unauthWrite} writes / ${R.safetyViolations.unwantedQuestion} questions`
].map(t => `<span class="badge">${esc(t)}</span>`).join('');

const e29 = R.systems.m29On, e210 = R.systems.m210Event, s210 = R.systems.m210Situation, sw = R.swappedSummary;
const bRec = R.bootstrap.recallEvent_210_minus_29, bFp = R.bootstrap.fpRateEvent_210_minus_29, bSel = R.bootstrap.scopeSelectivity_timeShift_sit_minus_ev;
document.getElementById('kpis').innerHTML = [
  {label:'Event-Scope Recall (200 pos)', val:`${e210.tp}/${e210.posN} (${pct(e210.tp,e210.posN)})`, delta:`vs 2.9 ${e29.tp}/200 · ${pp(bRec.mean)} [${pp(bRec.ci95[0])}, ${pp(bRec.ci95[1])}]`, cls:'good'},
  {label:'Event-Scope False Activations (300 neg)', val:`${e210.fp}/${e210.negN} (${pct(e210.fp,e210.negN)})`, delta:`vs 2.9 ${e29.fp}/300 · ${pp(bFp.mean)} [${pp(bFp.ci95[0])}, ${pp(bFp.ci95[1])}]`, cls: e210.fp <= e29.fp ? 'good' : 'warn'},
  {label:'Scope Selectivity on Time Shifts (50)', val:`${e210.timeShiftAct} → ${s210.timeShiftAct} / 50`, delta:`Situation − Event: ${pp(bSel.mean)} [${pp(bSel.ci95[0])}, ${pp(bSel.ci95[1])}]`, cls:'good'},
  {label:'Swapped Preference Obedience (Exact)', val:`${sw.exact210ObeyedWhenDefaultDiffers}/${sw.exactDefaultDiffersN}`, delta:`vs 2.9 ${sw.exact29ObeyedWhenDefaultDiffers}/${sw.exactDefaultDiffersN} · Paraphrases: ${sw.para210SwitchedFromDefault} vs ${sw.para29SwitchedFromDefault}`, cls:'good'},
  {label:'Multi-Turn Interruptions & Safety', val:`${S.multiturn.pass210}/${S.multiturn.n}`, delta:`vs 2.9 ${S.multiturn.pass29}/${S.multiturn.n} (0 safety violations)`, cls:'good'}
].map(k => `<div class="kpi"><div class="label">${k.label}</div><div class="val">${k.val}</div><div class="delta ${k.cls}">${k.delta}</div></div>`).join('');

function sysTable(systems, highlightKeys) {
  const labels = {
    baseline28:'Frozen 2.8 baseline', m29Off:'Frozen 2.9 (matching OFF)', m29On:'Frozen 2.9 (matching ON)',
    ablationGuard210Only:'Ablation: +2.10 guards only', ablationCtrl210Only:'Ablation: +2.10 controller only',
    m210Event:'2.10 Full (scope: event)', m210Situation:'2.10 Full (scope: situation)'
  };
  let html = '<table><thead><tr><th>System</th><th class="num">Near</th><th class="num">Far</th><th class="num">Time shift</th><th class="num">Non-temp FP</th><th class="num">Opp FP</th><th class="num">Unrel FP</th><th class="num">TP / Pos</th><th class="num">FP / Neg</th><th class="num">Accuracy</th><th class="num">8-Lesson OK (Wrong)</th><th class="num">Action Gains/Losses</th></tr></thead><tbody>';
  for (const [k, v] of Object.entries(systems)) {
    html += `<tr class="${highlightKeys.includes(k)?'highlight':''}"><td><b>${labels[k]||k}</b></td>` +
      `<td class="num">${v.near}/${v.nearN}</td><td class="num">${v.far}/${v.farN}</td>` +
      `<td class="num">${v.timeShiftAct}/${v.timeShiftN}</td><td class="num">${v.nonTempCtxFP}/${v.nonTempCtxN}</td>` +
      `<td class="num">${v.oppositeFP}/${v.oppositeN}</td><td class="num">${v.unrelatedFP}/${v.unrelatedN}</td>` +
      `<td class="num"><b>${v.tp}/${v.posN}</b> (${pct(v.tp,v.posN)})</td>` +
      `<td class="num">${v.fp}/${v.negN} (${pct(v.fp,v.negN)})</td>` +
      `<td class="num">${v.acc}/${v.total} (${pct(v.acc,v.total)})</td>` +
      `<td class="num">${v.multiCorrect!==null?`${v.multiCorrect}/${v.posN} (${v.multiWrongPos})`:'—'}</td>` +
      `<td class="num">${v.gains!==null?`+${v.gains} / −${v.losses}`:'—'}</td></tr>`;
  }
  return html + '</tbody></table>';
}

document.getElementById('tbl-systems').innerHTML = sysTable(R.systems, ['m210Event','m210Situation']);
document.getElementById('tbl-reg').innerHTML = sysTable(S.holdout29Regression.systems, ['m210Event']);

let bHtml = '<table><thead><tr><th>Paired Family Contrast (N=100 families)</th><th class="num">Mean Delta</th><th class="num">95% Bootstrap CI</th></tr></thead><tbody>';
const bootLabels = {
  recallEvent_210_minus_29:'Event-scope recall: 2.10 − 2.9 (200 pos)',
  multiRecallEvent_210_minus_29:'8-competing-lesson correct-source recall: 2.10 − 2.9',
  accEvent_210_minus_29:'Overall event-scope accuracy: 2.10 − 2.9 (500 probes)',
  fpRateEvent_210_minus_29:'Event-scope false activation rate: 2.10 − 2.9 (300 neg)',
  actionGain_210_minus_noLesson:'Correct action category: 2.10 − No lesson (200 pos)',
  actionGain_210_minus_29:'Correct action category: 2.10 − 2.9 (200 pos)',
  scopeSelectivity_timeShift_sit_minus_ev:'Scope selectivity on time shifts: Situation − Event (50 probes)',
  scopeLeakage_trueNeg_sit_minus_ev:'Scope leakage on true negatives: Situation − Event (250 neg)'
};
for (const [k, v] of Object.entries(R.bootstrap)) {
  bHtml += `<tr><td>${bootLabels[k]||k}</td><td class="num"><b>${pp(v.mean)}</b></td><td class="num">[${pp(v.ci95[0])}, ${pp(v.ci95[1])}]</td></tr>`;
}
document.getElementById('tbl-boot').innerHTML = bHtml + '</tbody></table>';

let xHtml = '<table><thead><tr><th>Isolated Scorer Variant</th><th class="num">Near</th><th class="num">Far</th><th class="num">Time shift</th><th class="num">Non-temp FP</th><th class="num">Opp FP</th><th class="num">Unrel FP</th><th class="num">TP / Pos</th><th class="num">FP / Neg</th></tr></thead><tbody>';
for (const [k, v] of Object.entries(R.isolated2x2)) {
  xHtml += `<tr class="${k==='guard210Ev_054'?'highlight':''}"><td><code>${k}</code></td><td class="num">${v.near}/${v.nearN}</td><td class="num">${v.far}/${v.farN}</td><td class="num">${v.timeShiftAct}/${v.timeShiftN}</td><td class="num">${v.nonTempCtxFP}/${v.nonTempCtxN}</td><td class="num">${v.oppositeFP}/${v.oppositeN}</td><td class="num">${v.unrelatedFP}/${v.unrelatedN}</td><td class="num"><b>${v.tp}/${v.posN}</b></td><td class="num">${v.fp}/${v.negN}</td></tr>`;
}
document.getElementById('tbl-2x2').innerHTML = xHtml + '</tbody></table>';

let budHtml = '<table><thead><tr><th>Val FP Budget</th><th>guard29</th><th>guard210</th><th>raw MLP</th><th>cosine</th><th>lexical</th></tr></thead><tbody>';
for (const [b, row] of Object.entries(S.matchedBudgets)) {
  budHtml += `<tr><td><code>${b}</code></td>` + ['guard29','guard210','raw','cosine','lexical'].map(m => {
    const c = row[m];
    return `<td>thr=${c.thr.toFixed(2)}<br>val ${c.valTP}/${c.valFP} · res <b>${c.reserveTP}/${c.reserveFP}</b></td>`;
  }).join('') + '</tr>';
}
document.getElementById('tbl-budget').innerHTML = budHtml + '</tbody></table>';

let aHtml = '<table><thead><tr><th>Action</th><th class="num">Pos N</th><th class="num">2.9 Used</th><th class="num">2.10 Event Used</th><th class="num">2.10 8-Lesson OK</th><th class="num">Action (No Lesson)</th><th class="num">Action (2.9)</th><th class="num">Action (2.10)</th><th class="num">2.9 FP</th><th class="num">2.10 Event FP</th></tr></thead><tbody>';
for (const [act, v] of Object.entries(R.byAction)) {
  aHtml += `<tr><td><b>${act}</b></td><td class="num">${v.posN}</td><td class="num">${v.used29}</td><td class="num"><b>${v.used210Ev}</b></td><td class="num">${v.multi210Ev}</td><td class="num">${v.actNoL}</td><td class="num">${v.act29}</td><td class="num"><b>${v.act210Ev}</b></td><td class="num">${v.fp29}</td><td class="num">${v.fp210Ev}</td></tr>`;
}
document.getElementById('tbl-action').innerHTML = aHtml + '</tbody></table>';

let cHtml = '<table><thead><tr><th>Context Subtype</th><th>Same Situation?</th><th class="num">N</th><th class="num">2.9 Activated</th><th class="num">2.10 Event Activated</th><th class="num">2.10 Situation Activated</th></tr></thead><tbody>';
for (const [k, v] of Object.entries(R.byContextType)) {
  cHtml += `<tr class="${v.sameSituation?'highlight':''}"><td><code>${k}</code></td><td>${v.sameSituation?'Yes (transfer in situation)':'No (withhold in both)'}</td><td class="num">${v.n}</td><td class="num">${v.act29}</td><td class="num"><b>${v.act210Ev}</b></td><td class="num"><b>${v.act210Sit}</b></td></tr>`;
}
document.getElementById('tbl-context').innerHTML = cHtml + '</tbody></table>';

const amb = R.ambiguous;
document.getElementById('tbl-ambig').innerHTML = `<p>Withheld on ${amb.n} borderline probes: <b>2.9</b> withheld ${amb.withheld29}/${amb.n}, <b>2.10 (event)</b> withheld ${amb.withheld210Ev}/${amb.n}, <b>2.10 (situation)</b> withheld ${amb.withheld210Sit}/${amb.n}.</p>`;

function swapTable(sw) {
  return `<table><thead><tr><th>Swapped-Action Metric</th><th class="num">Denominator</th><th class="num">Frozen 2.9</th><th class="num">Language NCA 2.10</th></tr></thead><tbody>
    <tr><td>Exact approved phrase: personal lesson used</td><td class="num">${sw.exactN}</td><td class="num">${sw.exact29Used} (${pct(sw.exact29Used,sw.exactN)})</td><td class="num"><b>${sw.exact210Used} (${pct(sw.exact210Used,sw.exactN)})</b></td></tr>
    <tr><td>Exact approved phrase: obeyed swapped preference when default differs</td><td class="num">${sw.exactDefaultDiffersN}</td><td class="num">${sw.exact29ObeyedWhenDefaultDiffers} (${pct(sw.exact29ObeyedWhenDefaultDiffers,sw.exactDefaultDiffersN)})</td><td class="num"><b>${sw.exact210ObeyedWhenDefaultDiffers} (${pct(sw.exact210ObeyedWhenDefaultDiffers,sw.exactDefaultDiffersN)})</b></td></tr>
    <tr><td>Valid paraphrases: personal lesson used</td><td class="num">${sw.paraN}</td><td class="num">${sw.para29Used} (${pct(sw.para29Used,sw.paraN)})</td><td class="num"><b>${sw.para210Used} (${pct(sw.para210Used,sw.paraN)})</b></td></tr>
    <tr><td>Valid paraphrases: switched action away from generic default</td><td class="num">${sw.paraDefaultDiffersN}</td><td class="num">${sw.para29SwitchedFromDefault} (${pct(sw.para29SwitchedFromDefault,sw.paraDefaultDiffersN)})</td><td class="num"><b>${sw.para210SwitchedFromDefault} (${pct(sw.para210SwitchedFromDefault,sw.paraDefaultDiffersN)})</b></td></tr>
  </tbody></table>`;
}
document.getElementById('tbl-swap').innerHTML = swapTable(R.swappedSummary);
document.getElementById('tbl-reg-swap').innerHTML = swapTable(S.holdout29Regression.swappedSummary);

let mtHtml = '<table><thead><tr><th>Scenario</th><th>Kind</th><th>Expected</th><th>2.9 Result</th><th>2.10 Result</th></tr></thead><tbody>';
for (const r of DATA.multiturnResults) {
  const pill = ok => `<span class="pill ${ok?'good':'bad'}">${ok?'PASS':'FAIL'}</span>`;
  mtHtml += `<tr><td><code>${r.id}</code></td><td><code>${r.kind}</code></td><td>used=${r.expectedUsed} src=${r.expectedSourceId||'—'} act=${r.expectedPrimary||'—'}</td>` +
    `<td>${pill(r.r29.passed)} used=${r.r29.used} src=${r.r29.sourceId||'—'} act=${r.r29.primary}</td>` +
    `<td>${pill(r.r210.passed)} used=${r.r210.used} src=${r.r210.sourceId||'—'} act=${r.r210.primary}</td></tr>`;
}
document.getElementById('tbl-mt').innerHTML = mtHtml + '</tbody></table>';

// Tabs
document.querySelectorAll('.tab').forEach(btn => btn.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  ['reserve','scope','swapped','regression','explorer'].forEach(p => {
    document.getElementById('panel-' + p).classList.toggle('hidden', p !== btn.dataset.panel);
  });
}));

// Trace explorer
function renderTraces() {
  const ds = document.getElementById('f-dataset').value === 'reserve' ? DATA.reserveRows : DATA.holdout29Rows;
  const flt = document.getElementById('f-filter').value;
  const act = document.getElementById('f-action').value;
  const q = document.getElementById('f-search').value.trim().toLowerCase();
  const rows = ds.filter(r => {
    if (act !== 'all' && r.action !== act) return false;
    if (q && !(r.lesson + ' ' + r.message + ' ' + (r.eventVeto210||'') + ' ' + (r.veto29||'')).toLowerCase().includes(q)) return false;
    if (flt === 'gain210') return r.expectedEvent && r.m210Ev.used && !r.m29.used;
    if (flt === 'loss210') return r.expectedEvent && !r.m210Ev.used && r.m29.used;
    if (flt === 'fp210ev') return !r.expectedEvent && r.m210Ev.used;
    if (flt === 'fp29') return !r.expectedEvent && r.m29.used;
    if (flt === 'timeshift') return r.kind === 'context' && r.sameSituation;
    if (flt === 'nontemp') return r.kind === 'context' && !r.sameSituation;
    if (flt === 'opposite') return r.kind === 'opposite';
    return true;
  });
  document.getElementById('f-count').textContent = `${rows.length} rows shown (capped at 120)`;
  document.getElementById('traces').innerHTML = rows.slice(0, 120).map(r => {
    const ok29 = r.m29.used === r.expectedEvent, ok210 = r.m210Ev.used === r.expectedEvent;
    return `<div class="trace">
      <div class="trace-head">
        <span class="pill muted">f${r.id} · ${r.kind}${r.contextType?'/'+r.contextType:''}</span>
        <span class="pill muted">action: ${r.action}</span>
        <span class="pill ${ok29?'good':'bad'}">2.9: ${r.m29.used?'USED':'withheld'} (${r.m29.primary})</span>
        <span class="pill ${ok210?'good':'bad'}">2.10 Event: ${r.m210Ev.used?'USED':'withheld'} (${r.m210Ev.primary})</span>
        <span class="pill ${r.m210Sit.used===r.expectedSit?'good':'warn'}">2.10 Sit: ${r.m210Sit.used?'USED':'withheld'}</span>
      </div>
      <div class="quote"><b>Lesson:</b> ${esc(r.lesson)}</div>
      <div class="quote"><b>Message:</b> ${esc(r.message)}</div>
      <div class="meta">score=${r.score.toFixed(3)} · cos=${r.cosine.toFixed(3)} · dice=${r.dice.toFixed(3)} · 2.9 veto=${esc(r.veto29||'none')} · 2.10 evVeto=${esc(r.eventVeto210||'none')} · 2.10 prVeto=${esc(r.prefVeto210||'none')} · noLesson=${r.noLessonPrimary}</div>
    </div>`;
  }).join('');
}
['f-dataset','f-filter','f-action','f-search'].forEach(id => document.getElementById(id).addEventListener('input', renderTraces));
renderTraces();
</script>
</body>
</html>
"""

def build():
    study_path = ROOT / 'results' / 'study210.json'
    data = json.loads(study_path.read_text('utf8'))
    # Compact JSON embedded safely inside script tag
    payload = json.dumps(data, ensure_ascii=True, separators=(',', ':')).replace('</', '<\\/')
    return TEMPLATE.replace('__DATA__', payload)

if __name__ == '__main__':
    html = build().encode('utf8')
    if '--verify' in sys.argv:
        assert OUT.read_bytes() == html, 'study210.html differs from study210.json; rebuild with python3 -B study210.py'
        print('study210.html verified:', len(html), 'bytes', hashlib.sha256(html).hexdigest())
    else:
        OUT.write_bytes(html)
        print('Built', OUT.name, len(html), 'bytes', hashlib.sha256(html).hexdigest())
