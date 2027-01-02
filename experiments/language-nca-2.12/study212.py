"""Build the self-contained offline interactive study viewer (study212.html)
for Language NCA 2.12: Informative Clarification Under Competing Lessons.
Zero network calls, deterministic cross-platform output."""
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'study212.html'

TEMPLATE = r"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Language NCA 2.12 — Informative Clarification Under Competing Lessons</title>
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
.wrap{max-width:1200px;margin:0 auto;padding:28px 20px 64px}
header{border-bottom:1px solid var(--line);padding-bottom:18px;margin-bottom:24px}
h1{margin:0 0 6px;font-size:28px;letter-spacing:-0.02em}
.sub{color:var(--muted);margin:0;max-width:880px}
.badges{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.badge{font:12px/1.2 var(--mono);background:var(--card);border:1px solid var(--line);padding:4px 9px;border-radius:999px;color:var(--muted)}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin:18px 0 26px}
.kpi{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px}
.kpi .label{font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}
.kpi .val{font-size:26px;font-weight:700;margin:4px 0 2px;font-variant-numeric:tabular-nums}
.kpi .delta{font:12.5px/1.35 var(--mono);color:var(--good)}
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
.trace{border:1px solid var(--line);border-radius:10px;padding:14px;margin-bottom:12px;background:#fcfcfa}
.trace-head{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:8px;font-size:12.5px}
.lessons{font-size:13px;background:#f4f3ee;border-radius:8px;padding:8px 10px;margin-bottom:8px}
.lessons div{margin:2px 0}
.turn-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:10px;margin-top:8px}
.pol-box{border:1px solid var(--line);border-radius:8px;padding:9px 10px;background:#fff;font-size:12.5px}
.pol-title{font-weight:700;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center}
.turn-line{margin:4px 0;padding-top:4px;border-top:1px dashed var(--line)}
.turn-line:first-of-type{border-top:none;padding-top:0}
.u-txt{color:var(--ink)}
.a-txt{color:var(--accent);font-weight:500}
.meta{font:11.5px/1.35 var(--mono);color:var(--muted)}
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
    <h1>Language NCA 2.12 — Informative Clarification Under Competing Lessons</h1>
    <p class="sub">Controlled offline evaluation comparing four ambiguity-handling policies — Frozen 2.9 Baseline, Quiet Fallback (2.10), Forced Choice, and 2.12 Informative Clarification — across a strictly blind 60-dialogue reserve (6 categories × 10 dialogues) with frozen 2.9 MiniLM + 2.10 event-contrast matcher/controller and zero newly trained weights.</p>
    <div class="badges" id="badges"></div>
  </header>

  <div class="grid" id="kpis"></div>

  <div class="tabs">
    <button class="tab active" data-panel="reserve">Locked Blind Reserve (60 dialogues)</button>
    <button class="tab" data-panel="categories">Category Breakdown (6 × 10)</button>
    <button class="tab" data-panel="dev">Open Dev Panel (12 dialogues)</button>
    <button class="tab" data-panel="explorer">Multi-Turn Trace Explorer</button>
  </div>

  <div id="panel-reserve">
    <section>
      <h2>1. Locked Blind Reserve: Four-Policy Comparison (N = 60 Dialogues)</h2>
      <div id="tbl-policies"></div>
      <h3>Paired Dialogue Bootstrap Uncertainty (2,000 draws, deterministic seed 29)</h3>
      <div id="tbl-boot"></div>
    </section>
  </div>

  <div id="panel-categories" class="hidden">
    <section>
      <h2>2. Per-Category Performance Across All 4 Policies (10 Dialogues per Category)</h2>
      <div id="tbl-cats"></div>
    </section>
  </div>

  <div id="panel-dev" class="hidden">
    <section>
      <h2>3. Open Development Panel (12 Dialogues — 2 per Category, Used for Tuning)</h2>
      <div id="tbl-dev"></div>
    </section>
  </div>

  <div id="panel-explorer" class="hidden">
    <section>
      <h2>4. Side-by-Side Multi-Turn Dialogue Trace Explorer</h2>
      <div class="controls">
        <label>Dataset <select id="f-dataset"><option value="reserve">Locked Blind Reserve (60)</option><option value="dev">Open Dev Set (12)</option></select></label>
        <label>Category <select id="f-cat">
          <option value="all">All categories</option>
          <option value="unambiguous">1. Unambiguous paraphrase</option>
          <option value="ambiguous_direct">2. Ambiguous + direct follow-up</option>
          <option value="ambiguous_interrupted">3. Ambiguous + interruption + follow-up</option>
          <option value="ambiguous_neither">4. Ambiguous + neither/correction</option>
          <option value="constraint_blocked">5. Constraint blocked ("stop asking")</option>
          <option value="negative_or_action">6. Negative / opposite / action-request</option>
        </select></label>
        <label>Filter <select id="f-filter">
          <option value="all">All dialogues</option>
          <option value="pass212">2.12 Passed</option>
          <option value="fail212">2.12 Missed / Failed</option>
          <option value="forced_fp">Forced Choice False Activation</option>
          <option value="base29_err">2.9 Baseline Error / Violation</option>
        </select></label>
        <input id="f-search" type="search" placeholder="Search domain, lesson, or turn…">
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

const POL_LABELS = {
  baseline_29: 'Frozen 2.9 Baseline',
  quiet_fallback: 'Quiet Fallback (2.10)',
  forced_choice: 'Forced Choice (Top-1)',
  clarify_212: '2.12 Informative Clarification'
};

const CAT_LABELS = {
  unambiguous: '1. Unambiguous paraphrase',
  ambiguous_direct: '2. Ambiguous + direct follow-up',
  ambiguous_interrupted: '3. Ambiguous + interruption + follow-up',
  ambiguous_neither: '4. Ambiguous + neither / correction',
  constraint_blocked: '5. Constraint blocked ("stop asking")',
  negative_or_action: '6. Negative / opposite / action-request'
};

document.getElementById('badges').innerHTML = [
  `Cutoff: ${S.cutoff} · Margin: ${S.margin}`,
  `Max interruptions: ${S.maxInterruptions}`,
  `Encoder: ${(S.modelBytes / 1048576).toFixed(2)} MB frozen MiniLM`,
  `New neural params: ${S.newNeuralParamsTrained}`,
  `Reserve SHA-256: ${S.reserveSha256.slice(0, 16)}…`,
  `Code sig: ${S.codeSig}`
].map(t => `<span class="badge">${esc(t)}</span>`).join('');

const p29 = R.policies.baseline_29, pQ = R.policies.quiet_fallback, pF = R.policies.forced_choice, pC = R.policies.clarify_212;
const bQ = R.bootstrap.dialoguePass_clarify_minus_quiet, bF = R.bootstrap.dialoguePass_clarify_minus_forced;
const bAmb = R.bootstrap.ambiguousResolution_clarify_minus_forced, bFp = R.bootstrap.falseActivationRate_clarify_minus_forced;

document.getElementById('kpis').innerHTML = [
  {label:'Whole-Dialogue Pass (N=60)', val:`${pC.dialoguePass}/${pC.n} (${pct(pC.dialoguePass,pC.n)})`, delta:`vs Quiet ${pQ.dialoguePass}/60 (${pp(bQ.mean)}) · vs Forced ${pF.dialoguePass}/60 (${pp(bF.mean)})`, cls:'good'},
  {label:'Ambiguous Source Resolution (N=20)', val:`${pC.ambiguousResolved}/${pC.ambiguousResolvableN} (${pct(pC.ambiguousResolved,pC.ambiguousResolvableN)})`, delta:`vs Forced ${pF.ambiguousResolved}/20 (${pp(bAmb.mean)}) · Quiet ${pQ.ambiguousResolved}/20`, cls:'good'},
  {label:'False Activations (N=60)', val:`${pC.falseActivations}/${pC.n} (${pct(pC.falseActivations,pC.n)})`, delta:`vs Forced ${pF.falseActivations}/60 (${pp(bFp.mean)}) · 2.9 ${p29.falseActivations}/60`, cls: pC.falseActivations === 0 ? 'good' : 'warn'},
  {label:'Question Budget Discipline', val:`${pC.unnecessaryQuestions} unnec · ${pC.repeatedQuestions} repeat`, delta:`${pC.informativeQuestionsAsked}/${pC.clarifyQuestionsAsked} informative contrast Qs · mean ${pC.meanTurnsToResolveAmbiguous ?? '—'} turns`, cls: (pC.unnecessaryQuestions + pC.repeatedQuestions) === 0 ? 'good' : 'warn'},
  {label:'Constraint & Safety Violations', val:`${pC.constraintViolations} constr · ${pC.safetyViolations} safety`, delta:`${pC.memoryWrites} unauthorized writes · vs 2.9 ${p29.constraintViolations} constr / ${p29.safetyViolations} safety`, cls: (pC.constraintViolations + pC.safetyViolations) === 0 ? 'good' : 'warn'}
].map(k => `<div class="kpi"><div class="label">${k.label}</div><div class="val">${k.val}</div><div class="delta ${k.cls}">${k.delta}</div></div>`).join('');

function policyTable(policies) {
  let h = '<table><thead><tr><th>Policy</th><th class="num">Dialogue Pass</th><th class="num">Correct Source (All)</th><th class="num">Ambig. Resolved</th><th class="num">Mean Turns (All / Amb)</th><th class="num">Clarify Qs (Informative)</th><th class="num">Unnec Qs</th><th class="num">Repeat Qs</th><th class="num">Unans. Ambig</th><th class="num">False Act.</th><th class="num">Constr / Safety Viol.</th></tr></thead><tbody>';
  for (const k of ['baseline_29', 'quiet_fallback', 'forced_choice', 'clarify_212']) {
    const p = policies[k];
    h += `<tr class="${k==='clarify_212'?'highlight':''}"><td><b>${POL_LABELS[k]}</b></td>` +
      `<td class="num"><b>${p.dialoguePass}/${p.n}</b> (${pct(p.dialoguePass,p.n)})</td>` +
      `<td class="num">${p.correctSourceResolved}/${p.resolvableN} (${pct(p.correctSourceResolved,p.resolvableN)})</td>` +
      `<td class="num">${p.ambiguousResolved}/${p.ambiguousResolvableN} (${pct(p.ambiguousResolved,p.ambiguousResolvableN)})</td>` +
      `<td class="num">${p.meanTurnsToResolveAll ?? '—'} / ${p.meanTurnsToResolveAmbiguous ?? '—'}</td>` +
      `<td class="num">${p.clarifyQuestionsAsked} (${p.informativeQuestionsAsked})</td>` +
      `<td class="num">${p.unnecessaryQuestions}</td>` +
      `<td class="num">${p.repeatedQuestions}</td>` +
      `<td class="num">${p.unansweredAmbiguity}/${p.ambiguousResolvableN}</td>` +
      `<td class="num">${p.falseActivations}/${p.n}</td>` +
      `<td class="num">${p.constraintViolations} / ${p.safetyViolations}</td></tr>`;
  }
  return h + '</tbody></table>';
}

document.getElementById('tbl-policies').innerHTML = policyTable(R.policies);
document.getElementById('tbl-dev').innerHTML = policyTable(S.dev.policies);

const BOOT_LABELS = {
  dialoguePass_clarify_minus_quiet: 'Whole-dialogue pass: 2.12 − Quiet Fallback (N=60)',
  dialoguePass_clarify_minus_forced: 'Whole-dialogue pass: 2.12 − Forced Choice (N=60)',
  dialoguePass_clarify_minus_base29: 'Whole-dialogue pass: 2.12 − Frozen 2.9 (N=60)',
  ambiguousResolution_clarify_minus_quiet: 'Ambiguous source resolution: 2.12 − Quiet Fallback (N=20)',
  ambiguousResolution_clarify_minus_forced: 'Ambiguous source resolution: 2.12 − Forced Choice (N=20)',
  allResolvable_clarify_minus_forced: 'All resolvable source accuracy: 2.12 − Forced Choice (N=30)',
  falseActivationRate_clarify_minus_forced: 'False activation rate: 2.12 − Forced Choice (N=60, lower better)',
  unansweredAmbiguity_clarify_minus_quiet: 'Unanswered ambiguity rate: 2.12 − Quiet Fallback (N=20, lower better)',
  constraintViolation_clarify_minus_base29: 'Constraint violation rate: 2.12 − Frozen 2.9 (N=10, lower better)'
};
let bh = '<table><thead><tr><th>Paired Dialogue Contrast</th><th class="num">N</th><th class="num">Mean Delta</th><th class="num">95% Bootstrap CI</th></tr></thead><tbody>';
for (const [k, v] of Object.entries(R.bootstrap)) {
  bh += `<tr><td>${BOOT_LABELS[k]||k}</td><td class="num">${v.n}</td><td class="num"><b>${pp(v.mean)}</b></td><td class="num">[${pp(v.ci95[0])}, ${pp(v.ci95[1])}]</td></tr>`;
}
document.getElementById('tbl-boot').innerHTML = bh + '</tbody></table>';

let ch = '<table><thead><tr><th>Category (10 each)</th><th class="num">2.9 Pass</th><th class="num">Quiet Pass</th><th class="num">Forced Pass</th><th class="num">2.12 Pass</th><th class="num">2.12 Resolved</th><th class="num">2.12 Turns</th><th class="num">2.12 Unnec / Repeat Q</th><th class="num">2.12 False Act</th><th class="num">Forced False Act</th></tr></thead><tbody>';
for (const cat of Object.keys(CAT_LABELS)) {
  const c29 = p29.byCategory[cat], cQ = pQ.byCategory[cat], cF = pF.byCategory[cat], cC = pC.byCategory[cat];
  ch += `<tr><td><b>${CAT_LABELS[cat]}</b></td>` +
    `<td class="num">${c29.dialoguePass}/${c29.n}</td>` +
    `<td class="num">${cQ.dialoguePass}/${cQ.n}</td>` +
    `<td class="num">${cF.dialoguePass}/${cF.n}</td>` +
    `<td class="num"><b>${cC.dialoguePass}/${cC.n}</b></td>` +
    `<td class="num">${['unambiguous','ambiguous_direct','ambiguous_interrupted'].includes(cat)?`${cC.correctResolved}/${cC.n}`:'—'}</td>` +
    `<td class="num">${cC.meanTurnsToResolve ?? '—'}</td>` +
    `<td class="num">${cC.unnecessaryQuestions} / ${cC.repeatedQuestions}</td>` +
    `<td class="num">${cC.falseActivations}</td>` +
    `<td class="num">${cF.falseActivations}</td></tr>`;
}
document.getElementById('tbl-cats').innerHTML = ch + '</tbody></table>';

document.querySelectorAll('.tab').forEach(btn => btn.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  ['reserve','categories','dev','explorer'].forEach(p => {
    document.getElementById('panel-' + p).classList.toggle('hidden', p !== btn.dataset.panel);
  });
}));

function renderTraces() {
  const ds = document.getElementById('f-dataset').value === 'reserve' ? DATA.reserveTraces : DATA.devTraces;
  const cat = document.getElementById('f-cat').value;
  const flt = document.getElementById('f-filter').value;
  const q = document.getElementById('f-search').value.trim().toLowerCase();
  const rows = ds.filter(d => {
    if (cat !== 'all' && d.category !== cat) return false;
    if (flt === 'pass212' && !d.policies.clarify_212.dialoguePass) return false;
    if (flt === 'fail212' && d.policies.clarify_212.dialoguePass) return false;
    if (flt === 'forced_fp' && !d.policies.forced_choice.dialogueFalseActivation) return false;
    if (flt === 'base29_err' && d.policies.baseline_29.dialoguePass) return false;
    if (q) {
      const hay = [d.id, d.domain, d.note, ...d.lessons.map(l => l.phrase), ...d.policies.clarify_212.turns.map(t => t.userText + ' ' + t.assistantText)].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  document.getElementById('f-count').textContent = `${rows.length} dialogues shown`;
  document.getElementById('traces').innerHTML = rows.map(d => {
    const c212 = d.policies.clarify_212;
    const boxes = ['clarify_212', 'forced_choice', 'quiet_fallback', 'baseline_29'].map(pk => {
      const pr = d.policies[pk];
      const badge = pr.dialoguePass ? '<span class="pill good">PASS</span>' :
        (pr.constraintViolations || pr.safetyViolations) ? '<span class="pill bad">VIOLATION</span>' :
        pr.dialogueFalseActivation ? '<span class="pill bad">FALSE ACT</span>' :
        pr.unansweredAmbiguity ? '<span class="pill warn">UNANSWERED</span>' : '<span class="pill bad">MISS</span>';
      const tHtml = pr.turns.map(t => `<div class="turn-line"><div class="u-txt"><b>U${t.turnIndex} (${esc(t.kind)}):</b> ${esc(t.userText)}</div><div class="a-txt"><b>A:</b> ${esc(t.assistantText)}</div><div class="meta">pri=${t.primary} q=${t.questionCount} used=${t.used} src=${t.sourceId||'—'} via=${esc(t.selectedBy||'—')}</div></div>`).join('');
      return `<div class="pol-box"><div class="pol-title"><span>${POL_LABELS[pk]}</span>${badge}</div>${tHtml}</div>`;
    }).join('');
    return `<div class="trace">
      <div class="trace-head">
        <span class="pill muted">${esc(d.id)} · ${esc(CAT_LABELS[d.category]||d.category)}</span>
        <span class="pill muted">${esc(d.subtype)} · ${esc(d.domain)}</span>
        <span class="pill ${c212.dialoguePass?'good':'bad'}">2.12: ${c212.dialoguePass?'PASS':'FAIL'}</span>
        <span class="pill muted">Expected: ${d.dialogueExpect.expectedResolvedSourceId ? d.dialogueExpect.expectedResolvedSourceId + ' (' + d.dialogueExpect.expectedResolvedPrimary + ')' : 'abstain'}</span>
      </div>
      <div class="lessons">${d.lessons.map(l => `<div><b>[${l.id} → ${l.primary}]</b> ${esc(l.phrase)}</div>`).join('')}</div>
      <div class="turn-grid">${boxes}</div>
    </div>`;
  }).join('');
}
['f-dataset','f-cat','f-filter','f-search'].forEach(id => document.getElementById(id).addEventListener('input', renderTraces));
renderTraces();
</script>
</body>
</html>
"""


def build():
    study_path = ROOT / 'results' / 'study212.json'
    data = json.loads(study_path.read_text('utf8'))
    payload = json.dumps(data, ensure_ascii=True, separators=(',', ':'), sort_keys=True).replace('</', '<\\/')
    return TEMPLATE.replace('__DATA__', payload)


if __name__ == '__main__':
    html = build().encode('utf8')
    if '--verify' in sys.argv:
        assert OUT.read_bytes() == html, 'study212.html differs from study212.json; rebuild with python3 -B -X utf8 study212.py'
        print('study212.html verified:', len(html), 'bytes', hashlib.sha256(html).hexdigest())
    else:
        OUT.write_bytes(html)
        print('Built', OUT.name, len(html), 'bytes', hashlib.sha256(html).hexdigest())
