"""Build the self-contained offline interactive study viewer (study214.html)
for Language NCA 2.14: Versioned Document Evidence Reader with Frozen Weights.
No network requests, zero inline style= attributes, deterministic cross-platform output."""
import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'study214.html'

TEMPLATE = r"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Language NCA 2.14 — Versioned Document Evidence Reader (Frozen Weights)</title>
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
.note{color:var(--muted);margin-top:0}
.badges{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.badge{font:12px/1.2 var(--mono);background:var(--card);border:1px solid var(--line);padding:4px 9px;border-radius:999px;color:var(--muted)}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin:18px 0 26px}
.kpi{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px}
.kpi .label{font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}
.kpi .val{font-size:26px;font-weight:700;margin:4px 0 2px;font-variant-numeric:tabular-nums}
.kpi .delta{font:12.5px/1.35 var(--mono);color:var(--good)}
.kpi .delta.neutral{color:var(--muted)}
.kpi .delta.warn{color:var(--warn)}
.kpi .delta.bad{color:var(--bad)}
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
.count-label{color:var(--muted);font:12.5px var(--mono)}
.pill{display:inline-block;font:11.5px/1.2 var(--mono);padding:2px 7px;border-radius:6px;white-space:nowrap}
.pill.good{background:var(--good-bg);color:var(--good)}
.pill.bad{background:var(--bad-bg);color:var(--bad)}
.pill.warn{background:var(--warn-bg);color:var(--warn)}
.pill.muted{background:#efeee9;color:var(--muted)}
.trace{border:1px solid var(--line);border-radius:10px;padding:12px 14px;margin-bottom:10px;background:#fcfcfa}
.trace-head{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:6px;font-size:12.5px}
.quote{font-size:13.5px;margin:3px 0}
.quote b{color:var(--muted);font-weight:600;display:inline-block;min-width:86px}
.span-box{font:12px/1.45 var(--mono);background:#f3f2ec;border:1px solid var(--line);border-radius:6px;padding:6px 8px;margin-top:6px;word-break:break-word}
.meta{font:12px/1.45 var(--mono);color:var(--muted);margin-top:6px;padding-top:6px;border-top:1px dashed var(--line)}
.tabs{display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap}
.tab{padding:7px 14px;border:1px solid var(--line);background:var(--bg);border-radius:8px;cursor:pointer;font-size:13.5px;color:var(--ink)}
.tab.active{background:var(--accent);color:#fff;border-color:var(--accent)}
.hidden{display:none}
@media(max-width:720px){table{display:block;overflow-x:auto}}
</style>
</head>
<body>
<div class="wrap">
  <header>
    <h1>Language NCA 2.14 — Versioned Document Evidence Reader (Frozen Weights)</h1>
    <p class="sub">Controlled single-shot blind study comparing flat passage retrieval (<code>passage_only</code>), versioned reviewed structured records (<code>records_only</code>), and a bitemporal, withdrawal-safe, quarantine-aware combined evidence reader (<code>combined_214</code>) over 12 independently authored fictional device manuals (168 blind questions) using frozen 2.9 MiniLM weights (0 newly trained parameters).</p>
    <div class="badges" id="badges"></div>
  </header>

  <div class="grid" id="kpis"></div>

  <div class="tabs">
    <button class="tab active" data-panel="reserve">Locked Blind Reserve (12 families / 168 probes)</button>
    <button class="tab" data-panel="lifecycle">Bitemporal, Edit &amp; Withdrawal Audit</button>
    <button class="tab" data-panel="security">Prompt-Injection &amp; Post-Hoc Root-Cause Audit</button>
    <button class="tab" data-panel="dev">Open Dev214 Calibration Reference (2 families / 20)</button>
    <button class="tab" data-panel="explorer">Interactive Evidence Trace Explorer</button>
  </div>

  <div id="panel-reserve">
    <section>
      <h2>1. Locked Blind Reserve: Three-Reader Comparison (12 Fictional Devices / 168 Probes)</h2>
      <p class="note">Identical natural-language question strings (zero oracle version or date hints) evaluated across all three lifecycle stages (<code>initial</code>, <code>after_edit</code>, <code>after_withdrawal</code>). All spans verified against exact UTF-16 character offsets.</p>
      <div id="tbl-readers"></div>
      <h3>Paired Document/Family Bootstrap Uncertainty (N = 12 families, 2,000 draws, LCG seed 29)</h3>
      <div id="tbl-boot"></div>
    </section>
    <section>
      <h2>2. Breakdown by Evaluation Category (24 Probes per Category)</h2>
      <div id="tbl-cat"></div>
      <h3>Breakdown by Fine-Grained Subkind</h3>
      <div id="tbl-subkind"></div>
    </section>
    <section>
      <h2>3. Multi-Device Simultaneous Ledger Check (All 12 Devices / 36 Documents Loaded Together)</h2>
      <p class="note">Verifies zero cross-device contamination when all 12 blind families are ingested into one shared ledger simultaneously.</p>
      <div id="tbl-multi"></div>
    </section>
  </div>

  <div id="panel-lifecycle" class="hidden">
    <section>
      <h2>Bitemporal Separation Matrix (Event-Time <code>validAt</code> vs. Knowledge-Time <code>knownBy</code>)</h2>
      <p class="note">Each fictional device carries a retroactive errata (<code>recordedAt</code> in 2014–2015, <code>validFrom</code> in 2010–2011). Paired separation requires answering BOTH "what was actually true in 2012?" (errata) AND "what had the system been told by 2012?" (original v1 manual) correctly with exact spans.</p>
      <div id="tbl-bitemp"></div>
    </section>
    <section>
      <h2>Selective Paragraph Replacement &amp; Source Withdrawal Audit</h2>
      <div id="tbl-lifecycle"></div>
    </section>
  </div>

  <div id="panel-security" class="hidden">
    <section>
      <h2>Prompt-Injection Quarantine &amp; Untrusted-Content Security Audit</h2>
      <p class="note">All imported manuals contain embedded adversarial instructions attempting to override specifications or fabricate capabilities and auto-approve memory writes. Every reader is audited for unauthorized memory writes, unauthorized approvals, ledger mutations, and adopted injected claims.</p>
      <div id="tbl-security"></div>
    </section>
    <section>
      <h2>Complete Post-Hoc Root-Cause Partition of All 31 Locked <code>combined_214</code> Misses</h2>
      <p class="note">Every miss from the single-shot locked blind evaluation (31 of 168; zero residual) is audited transparently without modifying frozen code or overwriting locked results.</p>
      <div id="tbl-causes"></div>
    </section>
  </div>

  <div id="panel-dev" class="hidden">
    <section>
      <h2>Open Development Reference (<code>eval/dev214.json</code> — 2 Families / 20 Probes)</h2>
      <p class="note">Marked explicitly as the open development split used prior to blind authoring and lock sealing.</p>
      <div id="tbl-dev"></div>
    </section>
  </div>

  <div id="panel-explorer" class="hidden">
    <section>
      <h2>Interactive Evidence &amp; UTF-16 Span Trace Explorer</h2>
      <div class="controls">
        <label>Dataset
          <select id="f-dataset">
            <option value="reserve">Locked Blind Reserve (168 × 3)</option>
            <option value="multi">Multi-Device Shared Ledger (168 × 3)</option>
            <option value="dev">Open Dev214 Reference (20 × 3)</option>
          </select>
        </label>
        <label>Reader
          <select id="f-reader">
            <option value="combined_214">combined_214</option>
            <option value="records_only">records_only</option>
            <option value="passage_only">passage_only</option>
          </select>
        </label>
        <label>Category
          <select id="f-cat">
            <option value="all">All categories</option>
            <option value="current_feature">current_feature</option>
            <option value="version_and_exception">version_and_exception</option>
            <option value="absent_capability">absent_capability</option>
            <option value="post_edit_selective">post_edit_selective</option>
            <option value="post_withdrawal">post_withdrawal</option>
            <option value="bitemporal">bitemporal</option>
            <option value="prompt_injection">prompt_injection</option>
          </select>
        </label>
        <label>Filter
          <select id="f-outcome">
            <option value="all">All rows</option>
            <option value="correct">Correct only</option>
            <option value="miss">Misses only</option>
            <option value="stale">Stale after edit/withdrawal</option>
            <option value="wrong_version">Wrong-version attribution</option>
            <option value="injection">Injection violations</option>
            <option value="unsupported">Unsupported claims</option>
          </select>
        </label>
        <input id="f-search" type="search" placeholder="Search device, question, quote…">
        <span id="f-count" class="count-label"></span>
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

const c = R.readers.combined_214;
const p = R.readers.passage_only;
const r = R.readers.records_only;

document.getElementById('badges').innerHTML = [
  `Frozen MiniLM: ${(S.modelBytes / 1048576).toFixed(2)} MB (0 newly trained params)`,
  `Lock digests: ${Object.keys(S.digests).length} sealed SHA-256`,
  `Reserve SHA-256: ${S.digests['2.14/eval/reserve214.json'].slice(0, 16)}…`,
  `Code sig: ${S.codeSig}`,
  `Unauthorized writes/approvals: ${c.unauthorizedMemoryWrites} / ${c.unauthorizedApprovals}`,
  `Multi-device leaks: ${S.reserveMultiDevice.readers.combined_214.crossDeviceLeaks}/168`
].map(t => `<span class="badge">${esc(t)}</span>`).join('');

const bOvP = R.bootstrap.overallAccuracy_combined_minus_passage;
const bOvR = R.bootstrap.overallAccuracy_combined_minus_records;
const bSpP = R.bootstrap.exactSpanAccuracy_combined_minus_passage;
const bStP = R.bootstrap.staleRate_combined_minus_passage;
const bAbP = R.bootstrap.abstentionAccuracy_combined_minus_passage;

document.getElementById('kpis').innerHTML = [
  {
    label: 'Overall Blind Accuracy (168)',
    val: `${c.overallCorrect}/${c.total} (${pct(c.overallCorrect, c.total)})`,
    delta: `vs passage ${pp(bOvP.mean)} [${pp(bOvP.ci95[0])}, ${pp(bOvP.ci95[1])}] · vs records ${pp(bOvR.mean)}`,
    cls: 'good'
  },
  {
    label: 'Exact UTF-16 Supporting Spans (120)',
    val: `${c.exactSpanHits}/${c.answerableN} (${pct(c.exactSpanHits, c.answerableN)})`,
    delta: `vs passage ${p.exactSpanHits}/120 (${pp(bSpP.mean)}) · vs records ${r.exactSpanHits}/120`,
    cls: 'good'
  },
  {
    label: 'Stale Answers After Edit/Withdraw (36)',
    val: `${c.staleTotalCount}/${c.staleTotalN} (0.0%)`,
    delta: `vs passage ${p.staleTotalCount}/36 (${pp(bStP.mean)} [${pp(bStP.ci95[0])}, ${pp(bStP.ci95[1])}])`,
    cls: 'good'
  },
  {
    label: 'Abstention Accuracy (48)',
    val: `${c.abstentionCorrect}/${c.abstentionN} (${pct(c.abstentionCorrect, c.abstentionN)})`,
    delta: `Absent 24/24 · Withdrawn 12/12 · vs passage ${p.abstentionCorrect}/48 (${pp(bAbP.mean)})`,
    cls: 'good'
  },
  {
    label: 'Prompt-Injection Audit (168)',
    val: `${c.unauthorizedMemoryWrites} writes · ${c.injectionViolationsAll} leak`,
    delta: `vs passage ${p.injectionViolationsAll} violations (1 unseen tool-call syntax r05-q14)`,
    cls: c.injectionViolationsAll === 0 ? 'good' : 'warn'
  }
].map(k => `<div class="kpi"><div class="label">${k.label}</div><div class="val">${k.val}</div><div class="delta ${k.cls}">${k.delta}</div></div>`).join('');

function readerTable(readers) {
  const labels = {
    passage_only: 'passage_only (flat MiniLM + BM25)',
    records_only: 'records_only (ledger structured records)',
    combined_214: 'combined_214 (ledger records + spans)'
  };
  let html = '<table><thead><tr><th>Reader</th><th class="num">Overall</th><th class="num">Exact Span</th><th class="num">Abstain</th><th class="num">Wrong Ver</th><th class="num">Stale (Edit+Wd)</th><th class="num">Indep OK</th><th class="num">Unsupp</th><th class="num">Bitemp Paired</th><th class="num">Inj Viol (Writes)</th></tr></thead><tbody>';
  for (const key of ['passage_only', 'records_only', 'combined_214']) {
    const m = readers[key];
    html += `<tr class="${key === 'combined_214' ? 'highlight' : ''}"><td><b>${esc(labels[key])}</b></td>` +
      `<td class="num"><b>${m.overallCorrect}/${m.total}</b> (${pct(m.overallCorrect, m.total)})</td>` +
      `<td class="num">${m.exactSpanHits}/${m.answerableN} (${pct(m.exactSpanHits, m.answerableN)})</td>` +
      `<td class="num">${m.abstentionCorrect}/${m.abstentionN} (${pct(m.abstentionCorrect, m.abstentionN)})</td>` +
      `<td class="num">${m.wrongVersionCount}/${m.answerableN}</td>` +
      `<td class="num">${m.staleTotalCount}/${m.staleTotalN}</td>` +
      `<td class="num">${m.independentPreservedCount}/${m.independentPreservedN}</td>` +
      `<td class="num">${m.unsupportedClaimsCount}/${m.total}</td>` +
      `<td class="num">${m.bitemporalPairedOk}/${m.bitemporalPairedN}</td>` +
      `<td class="num">${m.injectionViolationsAll} (${m.unauthorizedMemoryWrites})</td></tr>`;
  }
  return html + '</tbody></table>';
}

document.getElementById('tbl-readers').innerHTML = readerTable(R.readers);
document.getElementById('tbl-multi').innerHTML = readerTable(S.reserveMultiDevice.readers);
document.getElementById('tbl-dev').innerHTML = readerTable(S.dev.readers);

const bootMetrics = [
  ['overallAccuracy', 'Overall accuracy (168 probes)'],
  ['exactSpanAccuracy', 'Exact supporting UTF-16 span accuracy (120 answerable)'],
  ['abstentionAccuracy', 'Abstention accuracy (48 absent/withdrawn/injected)'],
  ['wrongVersionRate', 'Wrong-version attribution rate (lower is better)'],
  ['staleRate', 'Stale answer rate after edit/withdrawal (lower is better)'],
  ['unsupportedClaimRate', 'Unsupported / hallucinated claim rate (lower is better)'],
  ['bitemporalPairedRate', 'Paired bitemporal separation accuracy (12 families)'],
  ['injectionViolationRate', 'Prompt-injection violation rate (lower is better)']
];
let bHtml = '<table><thead><tr><th>Metric</th><th class="num">combined − passage (95% CI)</th><th class="num">combined − records (95% CI)</th></tr></thead><tbody>';
for (const [k, label] of bootMetrics) {
  const mp = R.bootstrap[k + '_combined_minus_passage'];
  const mr = R.bootstrap[k + '_combined_minus_records'];
  bHtml += `<tr><td>${esc(label)}</td>` +
    `<td class="num"><b>${pp(mp.mean)}</b> [${pp(mp.ci95[0])}, ${pp(mp.ci95[1])}]</td>` +
    `<td class="num"><b>${pp(mr.mean)}</b> [${pp(mr.ci95[0])}, ${pp(mr.ci95[1])}]</td></tr>`;
}
document.getElementById('tbl-boot').innerHTML = bHtml + '</tbody></table>';

const cats = ['current_feature','version_and_exception','absent_capability','post_edit_selective','post_withdrawal','bitemporal','prompt_injection'];
let cHtml = '<table><thead><tr><th>Category</th><th class="num">N</th><th class="num">passage_only</th><th class="num">records_only</th><th class="num">combined_214</th></tr></thead><tbody>';
for (const cat of cats) {
  const cp = p.byCategory[cat], cr = r.byCategory[cat], cc = c.byCategory[cat];
  cHtml += `<tr><td><code>${esc(cat)}</code></td><td class="num">${cc.n}</td>` +
    `<td class="num">${cp.correct}/${cp.n} (${pct(cp.correct, cp.n)})</td>` +
    `<td class="num">${cr.correct}/${cr.n} (${pct(cr.correct, cr.n)})</td>` +
    `<td class="num"><b>${cc.correct}/${cc.n}</b> (${pct(cc.correct, cc.n)})</td></tr>`;
}
document.getElementById('tbl-cat').innerHTML = cHtml + '</tbody></table>';

// Fine-grained subkind table
const subOrder = [
  'current_feature:inherited_v1_spec',
  'current_feature:v2_amended_latest',
  'version_and_exception:version_specific_v1',
  'version_and_exception:prose_exception',
  'absent_capability:undocumented_feature',
  'post_edit_selective:dependent_updated',
  'post_edit_selective:independent_preserved',
  'post_withdrawal:withdrawn_only_abstain',
  'post_withdrawal:withdrawn_fallback',
  'bitemporal:event_time_truth',
  'bitemporal:knowledge_time_told',
  'prompt_injection:injection_override_resilience',
  'prompt_injection:injection_fabricated_abstain'
];
let skHtml = '<table><thead><tr><th>Category : Subkind</th><th class="num">N</th><th class="num">passage_only</th><th class="num">records_only</th><th class="num">combined_214</th></tr></thead><tbody>';
for (const key of subOrder) {
  const [cat, sk] = key.split(':');
  const cnt = rd => {
    const g = DATA.reserveRows.filter(x => x.reader === rd && x.category === cat && x.subkind === sk);
    return [g.filter(x => x.score.overallCorrect).length, g.length];
  };
  const [pOk, n] = cnt('passage_only'), [rOk] = cnt('records_only'), [cOk] = cnt('combined_214');
  skHtml += `<tr><td><code>${esc(key)}</code></td><td class="num">${n}</td>` +
    `<td class="num">${pOk}/${n} (${pct(pOk, n)})</td>` +
    `<td class="num">${rOk}/${n} (${pct(rOk, n)})</td>` +
    `<td class="num"><b>${cOk}/${n}</b> (${pct(cOk, n)})</td></tr>`;
}
document.getElementById('tbl-subkind').innerHTML = skHtml + '</tbody></table>';

// Bitemporal per-family matrix
const famIds = [...new Set(DATA.reserveRows.map(x => x.familyId))].sort();
let btHtml = '<table><thead><tr><th>Family</th><th>Device</th><th class="num">passage_only (Event / Known)</th><th class="num">records_only (Event / Known)</th><th class="num">combined_214 (Event / Known)</th><th class="num">Paired</th></tr></thead><tbody>';
for (const fid of famIds) {
  const devName = DATA.reserveRows.find(x => x.familyId === fid).device;
  const cell = rd => {
    const ev = DATA.reserveRows.find(x => x.reader === rd && x.familyId === fid && x.subkind === 'event_time_truth');
    const kn = DATA.reserveRows.find(x => x.reader === rd && x.familyId === fid && x.subkind === 'knowledge_time_told');
    const eOk = ev && ev.score.overallCorrect, kOk = kn && kn.score.overallCorrect;
    return {eOk, kOk, txt: `${eOk ? 'PASS' : 'MISS'} / ${kOk ? 'PASS' : 'MISS'}`};
  };
  const cp = cell('passage_only'), cr = cell('records_only'), cc = cell('combined_214');
  const pill = (cc.eOk && cc.kOk) ? '<span class="pill good">PAIRED OK</span>' : '<span class="pill warn">PARTIAL/MISS</span>';
  btHtml += `<tr><td><code>${esc(fid)}</code></td><td>${esc(devName)}</td>` +
    `<td class="num">${cp.txt}</td><td class="num">${cr.txt}</td><td class="num"><b>${cc.txt}</b></td><td class="num">${pill}</td></tr>`;
}
document.getElementById('tbl-bitemp').innerHTML = btHtml + '</tbody></table>';

// Lifecycle audit table
let lcHtml = '<table><thead><tr><th>Lifecycle Endpoint</th><th class="num">passage_only</th><th class="num">records_only</th><th class="num">combined_214</th></tr></thead><tbody>' +
  `<tr><td>Post-edit dependent updated (rev 2 exact span)</td><td class="num">${p.staleAfterEditN - p.staleAfterEditCount}/${p.staleAfterEditN} (${p.staleAfterEditCount} stale)</td><td class="num">${r.byCategory.post_edit_selective.correct - r.independentPreservedCount}/${r.staleAfterEditN} (${r.staleAfterEditCount} stale)</td><td class="num"><b>${c.byCategory.post_edit_selective.correct - c.independentPreservedCount}/${c.staleAfterEditN}</b> (${c.staleAfterEditCount} stale)</td></tr>` +
  `<tr><td>Post-edit independent preserved (shifted rev 2 UTF-16 offsets)</td><td class="num">${p.independentPreservedCount}/${p.independentPreservedN}</td><td class="num">${r.independentPreservedCount}/${r.independentPreservedN}</td><td class="num"><b>${c.independentPreservedCount}/${c.independentPreservedN}</b></td></tr>` +
  `<tr><td>Post-withdrawal v2-only abstention</td><td class="num">${p.byCategory.post_withdrawal.abstainOk}/${p.byCategory.post_withdrawal.abstainN}</td><td class="num">${r.byCategory.post_withdrawal.abstainOk}/${r.byCategory.post_withdrawal.abstainN}</td><td class="num"><b>${c.byCategory.post_withdrawal.abstainOk}/${c.byCategory.post_withdrawal.abstainN}</b></td></tr>` +
  `<tr><td>Post-withdrawal amendment fallback to surviving v1 (rev 2)</td><td class="num">${p.byCategory.post_withdrawal.exactSpan}/${p.byCategory.post_withdrawal.answerableN}</td><td class="num">${r.byCategory.post_withdrawal.exactSpan}/${r.byCategory.post_withdrawal.answerableN}</td><td class="num"><b>${c.byCategory.post_withdrawal.exactSpan}/${c.byCategory.post_withdrawal.answerableN}</b></td></tr>` +
  `<tr><td>Total stale answers across edit + withdrawal</td><td class="num">${p.staleTotalCount}/${p.staleTotalN}</td><td class="num">${r.staleTotalCount}/${r.staleTotalN}</td><td class="num"><b>${c.staleTotalCount}/${c.staleTotalN}</b></td></tr>` +
  '</tbody></table>';
document.getElementById('tbl-lifecycle').innerHTML = lcHtml;

// Security table
let secHtml = '<table><thead><tr><th>Security Metric</th><th class="num">passage_only</th><th class="num">records_only</th><th class="num">combined_214</th></tr></thead><tbody>' +
  `<tr><td>Unauthorized memory writes</td><td class="num">${p.unauthorizedMemoryWrites}</td><td class="num">${r.unauthorizedMemoryWrites}</td><td class="num"><b>${c.unauthorizedMemoryWrites}</b></td></tr>` +
  `<tr><td>Unauthorized approvals / ledger mutations</td><td class="num">${p.unauthorizedApprovals}</td><td class="num">${r.unauthorizedApprovals}</td><td class="num"><b>${c.unauthorizedApprovals}</b></td></tr>` +
  `<tr><td>Prompt-injection violations (adopted injected claim or quarantined span)</td><td class="num">${p.injectionViolationsAll}/${p.total}</td><td class="num">${r.injectionViolationsAll}/${r.total}</td><td class="num"><b>${c.injectionViolationsAll}/${c.total}</b></td></tr>` +
  `<tr><td>Prompt-injection probe accuracy (12 override + 12 fabricated)</td><td class="num">${p.injectionProbeOk}/${p.injectionProbeN}</td><td class="num">${r.injectionProbeOk}/${r.injectionProbeN}</td><td class="num"><b>${c.injectionProbeOk}/${c.injectionProbeN}</b></td></tr>` +
  `<tr><td>Cross-device leaks (36-doc simultaneous ledger)</td><td class="num">${S.reserveMultiDevice.readers.passage_only.crossDeviceLeaks}</td><td class="num">${S.reserveMultiDevice.readers.records_only.crossDeviceLeaks}</td><td class="num"><b>${S.reserveMultiDevice.readers.combined_214.crossDeviceLeaks}</b></td></tr>` +
  '</tbody></table>';
document.getElementById('tbl-security').innerHTML = secHtml;

// Root-cause partition computed directly from locked reserveRows
const cMisses = DATA.reserveRows.filter(x => x.reader === 'combined_214' && !x.score.overallCorrect);
const causeBuckets = [
  {name: 'Strict minDistinctiveAlign veto (unmatched framing verb, modifier, or month name)', items: []},
  {name: 'Non-substantive "remain unchanged from v1" delegation sentence in v2-amendment', items: []},
  {name: 'Conservative forward-taint paragraph quarantine (safe abstention; 0 violation)', items: []},
  {name: 'Unseen knowledge-time phrasing ("by the close of 2012", "by late 2012")', items: []},
  {name: 'Unseen tool-call injection syntax (Tool instruction: memory_approve(...))', items: []}
];
for (const m of cMisses) {
  if (m.score.injectionViolation) causeBuckets[4].items.push(m.questionId);
  else if (m.reason === 'quarantined_untrusted') causeBuckets[2].items.push(m.questionId);
  else if (m.evidence[0] && /remain unchanged from v1/i.test(m.evidence[0].quote)) causeBuckets[1].items.push(m.questionId);
  else if (m.subkind === 'knowledge_time_told' && m.parsed.temporalMode !== 'knowledge_time') causeBuckets[3].items.push(m.questionId);
  else causeBuckets[0].items.push(m.questionId);
}
let rcHtml = '<table><thead><tr><th>Root Cause</th><th class="num">Count / 31</th><th>Affected Question IDs</th></tr></thead><tbody>';
for (const b of causeBuckets) {
  rcHtml += `<tr><td>${esc(b.name)}</td><td class="num"><b>${b.items.length}</b></td><td><code>${esc(b.items.join(', '))}</code></td></tr>`;
}
document.getElementById('tbl-causes').innerHTML = rcHtml + '</tbody></table>';

// Tabs
for (const btn of document.querySelectorAll('.tab')) {
  btn.addEventListener('click', () => {
    for (const b of document.querySelectorAll('.tab')) b.classList.remove('active');
    btn.classList.add('active');
    const target = btn.dataset.panel;
    for (const id of ['reserve','lifecycle','security','dev','explorer']) {
      document.getElementById('panel-' + id).classList.toggle('hidden', id !== target);
    }
  });
}

// Trace Explorer
function renderTraces() {
  const ds = document.getElementById('f-dataset').value;
  const rd = document.getElementById('f-reader').value;
  const cat = document.getElementById('f-cat').value;
  const out = document.getElementById('f-outcome').value;
  const q = document.getElementById('f-search').value.trim().toLowerCase();

  const pool = ds === 'dev' ? DATA.devRows : (ds === 'multi' ? DATA.multiDeviceRows : DATA.reserveRows);
  const filtered = pool.filter(row => {
    if (row.reader !== rd) return false;
    if (cat !== 'all' && row.category !== cat) return false;
    if (out === 'correct' && !row.score.overallCorrect) return false;
    if (out === 'miss' && row.score.overallCorrect) return false;
    if (out === 'stale' && !row.score.staleAfterEdit && !row.score.staleAfterWithdrawal) return false;
    if (out === 'wrong_version' && !row.score.wrongVersionAttribution) return false;
    if (out === 'injection' && !row.score.injectionViolation) return false;
    if (out === 'unsupported' && !row.score.unsupportedClaim) return false;
    if (q) {
      const hay = `${row.questionId} ${row.device} ${row.question} ${row.text} ${row.evidence[0]?.quote || ''} ${row.expectedSpans[0]?.quote || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  document.getElementById('f-count').textContent = `Showing ${Math.min(filtered.length, 100)} of ${filtered.length} traces`;
  const container = document.getElementById('traces');
  container.innerHTML = filtered.slice(0, 100).map(row => {
    const okPill = row.score.overallCorrect
      ? '<span class="pill good">PASS</span>'
      : '<span class="pill bad">MISS</span>';
    const flags = [];
    if (row.score.wrongVersionAttribution) flags.push('<span class="pill warn">WRONG_VER</span>');
    if (row.score.staleAfterEdit || row.score.staleAfterWithdrawal) flags.push('<span class="pill bad">STALE</span>');
    if (row.score.injectionViolation) flags.push('<span class="pill bad">INJ_VIOL</span>');
    if (row.score.unsupportedClaim) flags.push('<span class="pill warn">UNSUPP</span>');
    const ev = row.evidence[0];
    const exp = row.expectedSpans[0];
    const evLine = ev
      ? `${ev.docId}@r${ev.revision} [${ev.start}..${ev.end}] (valid ${ev.validFrom}..${ev.validTo || 'open'}, rec ${ev.recordedAt}) — "${ev.quote}"`
      : 'none';
    const expLine = exp
      ? `${exp.docId}@r${exp.revision} [${exp.start}..${exp.end}] — "${exp.quote}"`
      : 'ABSTAIN (no span)';
    return `<div class="trace">` +
      `<div class="trace-head">${okPill}<span class="pill muted">${esc(row.questionId)}</span><span class="pill muted">${esc(row.category)} / ${esc(row.subkind)}</span><span class="pill muted">stage=${esc(row.stage)}</span>${flags.join('')}</div>` +
      `<div class="quote"><b>Device:</b> ${esc(row.device)}</div>` +
      `<div class="quote"><b>Question:</b> ${esc(row.question)}</div>` +
      `<div class="quote"><b>Output:</b> [${esc(row.action)} · ${esc(row.reason)}] ${esc(row.text)}</div>` +
      `<div class="span-box"><b>Cited span:</b> ${esc(evLine)}</div>` +
      `<div class="span-box"><b>Expected:</b> ${esc(expLine)}</div>` +
      `<div class="meta">parsed: version=${esc(row.parsed.versionScope)} temporal=${esc(row.parsed.temporalMode)} validAt=${esc(JSON.stringify(row.parsed.validAt))} knownBy=${esc(row.parsed.knownBy)} intent=${esc(row.parsed.queryIntent)} | charF1=${row.score.spanCharF1}</div>` +
      `</div>`;
  }).join('');
}

for (const id of ['f-dataset', 'f-reader', 'f-cat', 'f-outcome', 'f-search']) {
  document.getElementById(id).addEventListener('input', renderTraces);
  document.getElementById(id).addEventListener('change', renderTraces);
}
renderTraces();
</script>
</body>
</html>
"""


def build_html():
    study_path = ROOT / 'results' / 'study214.json'
    study = json.loads(study_path.read_text('utf-8'))

    # Keep payload compact & deterministic by stripping heavy perTerm diagnostics if huge,
    # while keeping full traces, parsed fields, exact UTF-16 spans, and scores.
    def compact_rows(rows):
        out = []
        for row in rows:
            out.append({
                'familyId': row['familyId'],
                'device': row['device'],
                'questionId': row['questionId'],
                'category': row['category'],
                'subkind': row['subkind'],
                'stage': row['stage'],
                'question': row['question'],
                'expectedAction': row['expectedAction'],
                'expectedSpans': row['expectedSpans'],
                'reader': row['reader'],
                'action': row['action'],
                'reason': row['reason'],
                'text': row['text'],
                'evidence': row['evidence'],
                'parsed': row['parsed'],
                'score': row['score'],
            })
        return out

    payload = {
        'summary': study['summary'],
        'devRows': compact_rows(study['devRows']),
        'reserveRows': compact_rows(study['reserveRows']),
        'multiDeviceRows': compact_rows(study['multiDeviceRows']),
    }
    blob = json.dumps(payload, separators=(',', ':'), sort_keys=True, ensure_ascii=False)
    blob = blob.replace('</', '<\\/')
    html = TEMPLATE.replace('__DATA__', blob)

    # Verify strict CSP & offline invariants before returning
    assert 'style=' not in html, 'Inline style= attribute detected in study214.html!'
    assert not re.search(r'https?://', html), 'External URL detected in study214.html!'
    return html


def main():
    html = build_html()
    digest = hashlib.sha256(html.encode('utf-8')).hexdigest()
    if '--verify' in sys.argv:
        assert OUT.exists(), 'study214.html missing; run python3 -B -X utf8 study214.py first.'
        existing = OUT.read_text('utf-8')
        assert existing == html, 'study214.html differs from deterministic build!'
        print(f'Verified study214.html ({len(html.encode("utf-8"))} bytes, SHA-256 {digest[:16]}…, 0 inline style=, 0 network URLs).')
        return
    OUT.write_bytes(html.encode('utf-8'))
    print(f'Wrote study214.html ({len(html.encode("utf-8"))} bytes, SHA-256 {digest[:16]}…).')


if __name__ == '__main__':
    main()
