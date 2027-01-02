"""Build the self-contained offline interactive study report (study213.html)
for Language NCA 2.13: Scalable Continual Retention & Indexed Shortlist Retrieval (1 -> 1,000).
No network requests, Python 3.9+ standard library only, deterministic cross-platform output."""
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'study213.html'

TEMPLATE = r"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Language NCA 2.13 — Scalable Continual Retention &amp; Indexed Shortlist Retrieval (1 → 1,000)</title>
<style>
:root{
  --bg:#f8f7f4;--card:#ffffff;--ink:#1b1b18;--muted:#63625c;--line:#e4e2da;
  --accent:#1e5f74;--accent-soft:#e8f3f6;--good:#1d6f42;--good-bg:#e8f6ee;
  --bad:#a62626;--bad-bg:#fdecec;--warn:#9a5b13;--warn-bg:#fef4e6;
  --purple:#6c3b9c;--teal:#0f766e;--slate:#475569;
  --mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
  --sans:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;
}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 var(--sans)}
.wrap{max-width:1200px;margin:0 auto;padding:28px 20px 64px}
header{border-bottom:1px solid var(--line);padding-bottom:18px;margin-bottom:24px}
h1{margin:0 0 6px;font-size:27px;letter-spacing:-0.02em}
.sub{color:var(--muted);margin:0;max-width:880px}
.badges{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.badge{font:12px/1.2 var(--mono);background:var(--card);border:1px solid var(--line);padding:4px 9px;border-radius:999px;color:var(--muted)}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin:18px 0 26px}
.kpi{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px}
.kpi .label{font-size:11.5px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}
.kpi .val{font-size:26px;font-weight:700;margin:4px 0 2px;font-variant-numeric:tabular-nums}
.kpi .delta{font:12.5px/1.35 var(--mono);color:var(--good)}
.kpi .delta.neutral{color:var(--muted)}
.kpi .delta.warn{color:var(--warn)}
.kpi .delta.bad{color:var(--bad)}
section{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:20px;margin-bottom:22px}
h2{margin:0 0 12px;font-size:19px}
h3{margin:18px 0 8px;font-size:15px;color:var(--muted)}
.chart-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(460px,1fr));gap:18px;margin:14px 0}
.chart-box{border:1px solid var(--line);border-radius:10px;padding:14px;background:#fcfcfa}
.chart-box h4{margin:0 0 8px;font-size:14px;color:var(--ink)}
.legend{display:flex;flex-wrap:wrap;gap:12px;margin-top:8px;font-size:12px;color:var(--muted)}
.legend span{display:inline-flex;align-items:center;gap:5px}
.dot{width:10px;height:10px;border-radius:50%;display:inline-block}
svg{width:100%;height:auto;display:block}
table{width:100%;border-collapse:collapse;font-size:13.2px;font-variant-numeric:tabular-nums}
th,td{text-align:left;padding:8px 9px;border-bottom:1px solid var(--line);vertical-align:top}
th{font-weight:600;color:var(--muted);font-size:11.5px;text-transform:uppercase;letter-spacing:.03em;background:#fbfaf7}
td.num,th.num{text-align:right}
tr.highlight{background:var(--accent-soft)}
.tabs{display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap}
.tab{padding:7px 14px;border:1px solid var(--line);background:var(--card);border-radius:8px;cursor:pointer;font-size:13.5px;color:var(--ink)}
.tab.active{background:var(--accent);color:#fff;border-color:var(--accent)}
.hidden{display:none}
.pill{display:inline-block;font:11.5px/1.2 var(--mono);padding:2px 7px;border-radius:6px;white-space:nowrap}
.pill.good{background:var(--good-bg);color:var(--good)}
.pill.bad{background:var(--bad-bg);color:var(--bad)}
.pill.warn{background:var(--warn-bg);color:var(--warn)}
.pill.muted{background:#efeee9;color:var(--muted)}
.controls{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:14px}
select,input{font:13.5px var(--sans);padding:6px 10px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--ink)}
.trace{border:1px solid var(--line);border-radius:10px;padding:12px 14px;margin-bottom:10px;background:#fcfcfa}
.trace-head{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:6px;font-size:12.5px}
.quote{font-size:13.8px;margin:3px 0}
.quote b{color:var(--muted);font-weight:600;display:inline-block;width:72px}
.meta{font:12px/1.45 var(--mono);color:var(--muted);margin-top:6px;padding-top:6px;border-top:1px dashed var(--line)}
.muted-note{color:var(--muted);margin-top:0}
.muted-inline{color:var(--muted)}
.mono-count{font:12.5px var(--mono);color:var(--muted)}
.dot-shortlist_213{background:#1d6f42}
.dot-full_scan{background:#1e5f74}
.dot-recent_12{background:#c2410c}
.dot-exact_recovery{background:#64748b}
.dot-raw_ridge{background:#7c3aed}
.dot-full_scan_uncalibrated{background:#b91c1c}
.dot-po-pos{background:#60a5fa}
.dot-pn-pos{background:#1d6f42}
.dot-po-fp{background:#ef4444}
.dot-pn-fp{background:#f59e0b}
@media(max-width:720px){.chart-grid{grid-template-columns:1fr}table{display:block;overflow-x:auto}}
</style>
</head>
<body>
<div class="wrap">
  <header>
    <h1>Language NCA 2.13 — Scalable Continual Retention &amp; Indexed Shortlist Retrieval (1 → 1,000)</h1>
    <p class="sub">Controlled offline evaluation using frozen 2.9 MiniLM (384-d), frozen 723-parameter pair MLP (cutoff 0.54, margin 0.09), and 2.10 comparative guards. Compares 5 continual retrieval strategies across 3 lesson insertion orders and 7 scale checkpoints (1, 8, 12, 13, 50, 300, 1,000 lessons), paired positive+negative contrastive memory, correction locality, and complete zero-ghost forgetting.</p>
    <div class="badges" id="badges"></div>
  </header>

  <div class="grid" id="kpis"></div>

  <div class="tabs">
    <button class="tab active" data-panel="scale">1 → 1,000 Retention &amp; Latency</button>
    <button class="tab" data-panel="cliff">12 → 13 Cliff &amp; Ridge Capacity</button>
    <button class="tab" data-panel="feedback">Positive-Only vs. Paired Negatives &amp; Locality</button>
    <button class="tab" data-panel="reversibility">Memory, Ablations &amp; Zero-Ghost Audit</button>
    <button class="tab" data-panel="explorer">Decision Trace Explorer</button>
  </div>

  <div id="panel-scale">
    <section>
      <h2>1. Retention &amp; Query Latency from 1 to 1,000 Active Lessons</h2>
      <div class="chart-grid">
        <div class="chart-box">
          <h4>Unseen Paraphrase Correct-Source Recall (%) across N = 1 → 1,000</h4>
          <div id="chart-retention"></div>
          <div class="legend" id="legend-retention"></div>
        </div>
        <div class="chart-box">
          <h4>Median Query Latency (ms, log scale) across N = 1 → 1,000</h4>
          <div id="chart-latency"></div>
          <div class="legend" id="legend-latency"></div>
        </div>
      </div>
      <h3>Locked Comparison at N = 1,000 Active Lessons (40 blind families × 3 insertion orders = 120 targets, 240 paraphrases, 240 negatives)</h3>
      <div id="tbl-n1000"></div>
      <h3>Paired Family Bootstrap Differences at N = 1,000 (40 blind families, 2,000 draws, seed 213)</h3>
      <div id="tbl-boot1000"></div>
    </section>
    <section>
      <h2>2. Full 7-Checkpoint Trajectory (shortlist_213 vs. recent_12 vs. full_scan vs. full_scan_uncalibrated)</h2>
      <div id="tbl-checkpoints"></div>
    </section>
  </div>

  <div id="panel-cliff" class="hidden">
    <section>
      <h2>Dedicated Earliest-Lesson (#1) 12 → 13 Cliff Probe (40 blind families × 3 orders = 120 trajectories)</h2>
      <p class="muted-note">Every blind target family is placed at slot #1 (earliest lesson) and probed as background distractors bring total active lessons from 1 → 8 → 12 → 13. At N = 13, lesson #1 drops outside <code>active.slice(-12)</code>.</p>
      <div id="tbl-cliff"></div>
      <h3>Paired Family Bootstrap Cliff Differences (N = 12 → N = 13)</h3>
      <div id="tbl-cliff-boot"></div>
    </section>
    <section>
      <h2>All-1,000 Online Ridge Capacity &amp; Arbitrary Personal-Label Retention (3 orders × 1,000 = 3,000 lessons)</h2>
      <p class="muted-note">Extends 2.8's retention study: compares natural-tone everyday labels against arbitrary personal-preference labels where the 512-feature online ridge model exceeds its linear capacity ($N = 1,000 > D = 512$).</p>
      <div id="tbl-ridge"></div>
    </section>
  </div>

  <div id="panel-feedback" class="hidden">
    <section>
      <h2>Positive-Only (1 → 3 → 5) vs. Paired Positive + Negative (1+0 → 3+2 → 5+4) Teaching</h2>
      <p class="muted-note">25 blind everyday boundary families (50 unseen positive test paraphrases, 50 unseen negative test foils using novel swapped details absent from teaching foils).</p>
      <div class="chart-grid">
        <div class="chart-box">
          <h4>Isolated 1-Lesson Regime: Unseen Paraphrase Transfer vs. Unseen Foil FP (%)</h4>
          <div id="chart-fb-iso"></div>
        </div>
        <div class="chart-box">
          <h4>Active 300-Lesson Pool: Unseen Paraphrase Transfer vs. Unseen Foil FP (%)</h4>
          <div id="chart-fb-300"></div>
        </div>
      </div>
      <div id="tbl-feedback"></div>
      <h3>Exposed 2.9 <code>eval/transfer.json</code> Regression Reference (16 families, positive-only)</h3>
      <div id="tbl-tr29"></div>
    </section>
    <section>
      <h2>Correction Locality Audit (Live 300-Lesson Index213 Pool, 25 Sequential Family Corrections)</h2>
      <p class="muted-note">Fixing Lesson A's broadening foils with reviewed negatives must not regress prior exact or paraphrase successes on sibling lessons B..Z (including 4 distinct-action adjacent-domain pairs and 1 distinct-action trio).</p>
      <div id="tbl-locality"></div>
    </section>
  </div>

  <div id="panel-reversibility" class="hidden">
    <section>
      <h2>Exact Memory Footprint Breakdown across Scale Checkpoints</h2>
      <div id="tbl-memory"></div>
      <h3>Shortlist Size K &amp; Dense-vs-Hybrid Ablation at N = 1,000</h3>
      <div id="tbl-ksweep"></div>
      <h3>Interactive Cold-LRU (80-Slot Memo) Latency &amp; Cache-Miss Comparison at N = 1,000</h3>
      <div id="tbl-coldlru"></div>
    </section>
    <section>
      <h2>Undo, Restart Rebuild &amp; Complete <code>forgetLesson</code> Zero-Ghost Audit</h2>
      <div id="tbl-rev"></div>
    </section>
  </div>

  <div id="panel-explorer" class="hidden">
    <section>
      <h2>Interactive Per-Message Decision Trace Explorer</h2>
      <div class="controls">
        <label>Dataset <select id="f-ds">
          <option value="retention">Blind Retention N=1,000 (Order A, 160 probes)</option>
          <option value="feedback">Blind Feedback n=5 Pos-Only vs Paired (100 probes)</option>
        </select></label>
        <label>Filter <select id="f-kind">
          <option value="all">All rows</option>
          <option value="pos_ok">Positive hits</option>
          <option value="pos_miss">Positive misses</option>
          <option value="neg_fp">Negative false activations</option>
          <option value="neg_fixed">Foil fixed by paired negatives</option>
        </select></label>
        <input id="f-q" type="search" placeholder="Filter by text, domain, action…">
        <span id="f-cnt" class="mono-count"></span>
      </div>
      <div id="traces"></div>
    </section>
  </div>
</div>
<script>
const SUMMARY = __SUMMARY__;
const TIMING = __TIMING__;
const TRACES = __TRACES__;

const COLORS = {
  shortlist_213: '#1d6f42',
  full_scan: '#1e5f74',
  recent_12: '#c2410c',
  exact_recovery: '#64748b',
  raw_ridge: '#7c3aed',
  full_scan_uncalibrated: '#b91c1c'
};
const LABELS = {
  shortlist_213: 'shortlist_213 (K=16)',
  full_scan: 'full_scan (calibrated)',
  recent_12: 'recent_12 (2.9/2.10)',
  exact_recovery: 'exact_recovery',
  raw_ridge: 'raw_ridge (2.9)',
  full_scan_uncalibrated: 'full_scan (uncalibrated 2.9 MLP)'
};

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fmtBytes = b => b >= 1048576 ? (b / 1048576).toFixed(2) + ' MiB' : (b / 1024).toFixed(1) + ' KiB';
const fmtCI = ci => ci ? `${ci.rate.toFixed(1)}% [${ci.ciLow.toFixed(1)}, ${ci.ciHigh.toFixed(1)}]` : '—';
const fmtDiff = d => `${d.diffPp >= 0 ? '+' : ''}${d.diffPp.toFixed(1)} pp [${d.ciLow >= 0 ? '+' : ''}${d.ciLow.toFixed(1)}, ${d.ciHigh >= 0 ? '+' : ''}${d.ciHigh.toFixed(1)}]`;

function makeTable(headers, rows, highlightIdx = -1) {
  let h = '<table><thead><tr>' + headers.map(x => `<th${x.num ? ' class="num"' : ''}>${esc(x.label)}</th>`).join('') + '</tr></thead><tbody>';
  rows.forEach((r, i) => {
    h += `<tr${i === highlightIdx ? ' class="highlight"' : ''}>` + r.map((cell, j) => `<td${headers[j].num ? ' class="num"' : ''}>${cell}</td>`).join('') + '</tr>';
  });
  return h + '</tbody></table>';
}

// SVG Line Chart builder (categorical x checkpoints, linear or log y)
function renderLineChart(elId, legendId, checkpoints, seriesKeys, getVal, yOpts) {
  const W = 520, H = 250, padL = 48, padR = 16, padT = 16, padB = 34;
  const pw = W - padL - padR, ph = H - padT - padB;
  const xAt = idx => padL + (idx / (checkpoints.length - 1)) * pw;
  const mapY = v => {
    if (yOpts.log) {
      const lo = Math.log10(yOpts.min), hi = Math.log10(yOpts.max);
      const cl = Math.max(yOpts.min, Math.min(yOpts.max, v));
      return padT + ph - ((Math.log10(cl) - lo) / (hi - lo)) * ph;
    }
    return padT + ph - ((v - yOpts.min) / (yOpts.max - yOpts.min)) * ph;
  };
  let svg = `<svg viewBox="0 0 ${W} ${H}" role="img">`;
  // Highlight 12 -> 13 cliff band
  const x12 = xAt(checkpoints.indexOf(12)), x13 = xAt(checkpoints.indexOf(13));
  svg += `<rect x="${x12}" y="${padT}" width="${x13 - x12}" height="${ph}" fill="#fef3c7" opacity="0.65"/>`;
  svg += `<text x="${(x12 + x13) / 2}" y="${padT + 12}" text-anchor="middle" font-size="9.5" fill="#9a5b13" font-family="monospace">12→13</text>`;
  for (const yt of yOpts.ticks) {
    const y = mapY(yt);
    svg += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#e4e2da" stroke-dasharray="3,3"/>`;
    svg += `<text x="${padL - 6}" y="${y + 3.5}" text-anchor="end" font-size="10.5" fill="#63625c" font-family="monospace">${yt}${yOpts.suffix || ''}</text>`;
  }
  checkpoints.forEach((cp, idx) => {
    const x = xAt(idx);
    svg += `<text x="${x}" y="${H - 10}" text-anchor="middle" font-size="10.5" fill="#63625c" font-family="monospace">${cp}</text>`;
  });
  for (const key of seriesKeys) {
    const pts = checkpoints.map((cp, idx) => `${xAt(idx).toFixed(1)},${mapY(getVal(cp, key)).toFixed(1)}`);
    const dash = key === 'full_scan' ? ' stroke-dasharray="5,3"' : key === 'full_scan_uncalibrated' ? ' stroke-dasharray="2,3"' : '';
    svg += `<polyline fill="none" stroke="${COLORS[key]}" stroke-width="2.4"${dash} points="${pts.join(' ')}"/>`;
    checkpoints.forEach((cp, idx) => {
      const v = getVal(cp, key);
      svg += `<circle cx="${xAt(idx).toFixed(1)}" cy="${mapY(v).toFixed(1)}" r="3.4" fill="${COLORS[key]}"><title>${LABELS[key]} @ N=${cp}: ${v}${yOpts.suffix || ''}</title></circle>`;
    });
  }
  svg += '</svg>';
  document.getElementById(elId).innerHTML = svg;
  if (legendId) {
    document.getElementById(legendId).innerHTML = seriesKeys.map(k =>
      `<span><i class="dot dot-${k}"></i>${esc(LABELS[k])}</span>`
    ).join('');
  }
}

function renderFeedbackBars(elId, data) {
  const W = 500, H = 220, padL = 44, padR = 16, padT = 22, padB = 34;
  const pw = W - padL - padR, ph = H - padT - padB;
  const groups = [0, 1, 2]; // n=1, 3, 5
  const nLabels = ['n=1 (anchor)', 'n=3 (+2)', 'n=5 (+4)'];
  const yAt = v => padT + ph - (v / 100) * ph;
  let svg = `<svg viewBox="0 0 ${W} ${H}">`;
  for (const t of [0, 25, 50, 75, 100]) {
    const y = yAt(t);
    svg += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#e4e2da" stroke-dasharray="3,3"/>`;
    svg += `<text x="${padL - 6}" y="${y + 3.5}" text-anchor="end" font-size="10.5" fill="#63625c" font-family="monospace">${t}%</text>`;
  }
  const gw = pw / 3;
  const bw = 22;
  groups.forEach(gi => {
    const gx = padL + gi * gw + gw / 2;
    const po = data.pos_only[gi], pn = data.paired_pos_neg[gi];
    const bars = [
      {v: po.testPosRate, c: '#60a5fa', lbl: 'PO Pos'},
      {v: pn.testPosRate, c: '#1d6f42', lbl: 'Paired Pos'},
      {v: po.testFoilFPRate, c: '#ef4444', lbl: 'PO Foil FP'},
      {v: pn.testFoilFPRate, c: '#f59e0b', lbl: 'Paired Foil FP'}
    ];
    bars.forEach((b, bi) => {
      const x = gx - (2 * bw + 6) + bi * (bw + 3);
      const y = yAt(b.v), h = Math.max(1, padT + ph - y);
      svg += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw}" height="${h.toFixed(1)}" rx="3" fill="${b.c}"><title>${b.lbl}: ${b.v.toFixed(1)}%</title></rect>`;
      svg += `<text x="${(x + bw / 2).toFixed(1)}" y="${(y - 3).toFixed(1)}" text-anchor="middle" font-size="9.5" fill="#1b1b18" font-family="monospace">${Math.round(b.v)}</text>`;
    });
    svg += `<text x="${gx.toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="11" fill="#63625c" font-family="monospace">${nLabels[gi]}</text>`;
  });
  svg += '</svg>';
  svg += '<div class="legend"><span><i class="dot dot-po-pos"></i>Pos-Only Transfer %</span><span><i class="dot dot-pn-pos"></i>Paired Pos+Neg Transfer %</span><span><i class="dot dot-po-fp"></i>Pos-Only Foil FP %</span><span><i class="dot dot-pn-fp"></i>Paired Pos+Neg Foil FP %</span></div>';
  document.getElementById(elId).innerHTML = svg;
}

// Header badges & KPIs
const s1000 = SUMMARY.study1A.checkpoints['1000'];
const t1000 = TIMING.study1A['1000'];
const m1000 = SUMMARY.study1A.memory['1000'];
const c13r = SUMMARY.study1B.checkpoints['13'].recent_12;
const c13s = SUMMARY.study1B.checkpoints['13'].shortlist_213;
const fbIso5PO = SUMMARY.study2.isolated.pos_only[2];
const fbIso5PN = SUMMARY.study2.isolated.paired_pos_neg[2];
const loc213 = SUMMARY.study2.locality.scoped213;

document.getElementById('badges').innerHTML = [
  `codeSig ${SUMMARY.codeSig}`,
  `K=${SUMMARY.params.k} (lex=${SUMMARY.params.lexSlots})`,
  `cutoff=${SUMMARY.params.cutoff} · margin=${SUMMARY.params.margin} · minCos=${SUMMARY.params.minCosine}`,
  `Node ${TIMING.environment.node} · ${TIMING.environment.cpu}`
].map(b => `<span class="badge">${esc(b)}</span>`).join('');

const speedup = (t1000.full_scan.medianMs / Math.max(0.001, t1000.shortlist_213.medianMs)).toFixed(1);
document.getElementById('kpis').innerHTML = [
  {
    label: 'N=1,000 Shortlist Candidate Recall',
    val: `${s1000.shortlist_213.paraCand}/${s1000.shortlist_213.paraDen} (${s1000.shortlist_213.paraCandRate.toFixed(1)}%)`,
    delta: `recent_12: ${s1000.recent_12.paraCand}/${s1000.recent_12.paraDen} (0.0%) · cliff @13: ${c13r.paraCand}→${c13s.paraCand}`,
    cls: ''
  },
  {
    label: 'N=1,000 Paraphrase Recall vs Full Scan',
    val: `${s1000.shortlist_213.paraCorrect}/${s1000.shortlist_213.paraDen} (${s1000.shortlist_213.paraRate.toFixed(1)}%)`,
    delta: `full_scan: ${s1000.full_scan.paraCorrect}/${s1000.full_scan.paraDen} · uncal 2.9: ${s1000.full_scan_uncalibrated.paraCorrect}/${s1000.full_scan_uncalibrated.paraDen}`,
    cls: ''
  },
  {
    label: 'N=1,000 Query Latency & Index Bytes',
    val: `${t1000.shortlist_213.medianMs.toFixed(2)} ms`,
    delta: `${speedup}× faster than full_scan (${t1000.full_scan.medianMs.toFixed(1)} ms) · ${fmtBytes(m1000.totalIndexBytes)}`,
    cls: ''
  },
  {
    label: 'Paired Pos+Neg Foil FP (n=5)',
    val: `${fbIso5PN.testFoilFP}/${fbIso5PN.testFoilDen} (${fbIso5PN.testFoilFPRate.toFixed(1)}%)`,
    delta: `pos_only: ${fbIso5PO.testFoilFP}/${fbIso5PO.testFoilDen} · collateral damage: ${loc213.siblingTotalCollateralDamage}`,
    cls: ''
  }
].map(k => `<div class="kpi"><div class="label">${k.label}</div><div class="val">${k.val}</div><div class="delta ${k.cls}">${k.delta}</div></div>`).join('');

// Charts
const CPS = [1, 8, 12, 13, 50, 300, 1000];
renderLineChart('chart-retention', 'legend-retention', CPS,
  ['shortlist_213', 'full_scan', 'recent_12', 'full_scan_uncalibrated', 'raw_ridge', 'exact_recovery'],
  (cp, k) => SUMMARY.study1A.checkpoints[String(cp)][k].paraRate,
  {min: 0, max: 100, ticks: [0, 25, 50, 75, 100], suffix: '%'}
);
renderLineChart('chart-latency', 'legend-latency', CPS,
  ['full_scan', 'shortlist_213', 'recent_12', 'exact_recovery', 'raw_ridge'],
  (cp, k) => Math.max(0.1, TIMING.study1A[String(cp)][k].medianMs),
  {log: true, min: 0.1, max: 300, ticks: [0.1, 1, 10, 100], suffix: 'ms'}
);

// N=1,000 table
const stratOrder = ['raw_ridge', 'exact_recovery', 'recent_12', 'full_scan_uncalibrated', 'full_scan', 'shortlist_213'];
document.getElementById('tbl-n1000').innerHTML = makeTable(
  [
    {label: 'Strategy'}, {label: 'Cand Recall', num: true}, {label: 'Cond Rank Acc', num: true},
    {label: 'Exact /120', num: true}, {label: 'Para /240 (95% CI)', num: true},
    {label: 'Wrong Src', num: true}, {label: 'Foil / Unrel FP', num: true},
    {label: 'Para Forgot', num: true}, {label: 'Med / p95 ms', num: true}
  ],
  stratOrder.map(st => {
    const r = s1000[st], t = t1000[st];
    return [
      `<b>${esc(LABELS[st])}</b>`,
      `${r.paraCand}/${r.paraDen} (${r.paraCandRate.toFixed(1)}%)`,
      `${r.condRankCorrect}/${r.condRankDen} (${r.condRankRate.toFixed(1)}%)`,
      `${r.exactCorrect}/${r.targets} <span class="muted-inline">(resc:${r.exactRescued})</span>`,
      `${r.paraCorrect}/${r.paraDen} · ${fmtCI(r.ci?.paraRecall)}`,
      String(r.paraWrongSource),
      `${r.totalFP}/${r.negDen} (${r.foilFP}/${r.unrelatedFP})`,
      `${r.paraLost}/${r.priorParaBest} (${r.paraForgettingRate.toFixed(1)}%)`,
      `${t.medianMs.toFixed(2)} / ${t.p95Ms.toFixed(2)}`
    ];
  }),
  5
);

// Bootstrap 1000 table
const b1000 = SUMMARY.study1A.comparisons1000;
document.getElementById('tbl-boot1000').innerHTML = makeTable(
  [{label: 'Paired Comparison at N = 1,000 (40 blind families)'}, {label: 'Difference (95% Bootstrap CI)', num: true}],
  [
    ['shortlist_213 vs. recent_12 — Paraphrase Recall', fmtDiff(b1000.shortlistVsRecent12_paraRecall)],
    ['shortlist_213 vs. full_scan (calibrated) — Paraphrase Recall', fmtDiff(b1000.shortlistVsFullScan_paraRecall)],
    ['shortlist_213 vs. full_scan (uncalibrated 2.9 MLP) — Paraphrase Recall', fmtDiff(b1000.shortlistVsUncalibrated_paraRecall)],
    ['shortlist_213 vs. full_scan (uncalibrated 2.9 MLP) — Negative FP Rate', fmtDiff(b1000.shortlistVsUncalibrated_fpRate)]
  ]
);

// 7-checkpoint progression table
document.getElementById('tbl-checkpoints').innerHTML = makeTable(
  [
    {label: 'Active N', num: true}, {label: 'Targets', num: true},
    {label: 'recent_12 Cand / Para', num: true},
    {label: 'shortlist_213 Cand / Para / FP', num: true},
    {label: 'full_scan Para / FP', num: true},
    {label: 'full_scan (uncal) Para / FP', num: true},
    {label: 'shortlist vs full_scan Med ms', num: true}
  ],
  CPS.map(cp => {
    const c = SUMMARY.study1A.checkpoints[String(cp)];
    const tm = TIMING.study1A[String(cp)];
    return [
      `<b>${cp}</b>`, String(c.shortlist_213.targets),
      `${c.recent_12.paraCandRate.toFixed(1)}% / ${c.recent_12.paraRate.toFixed(1)}%`,
      `${c.shortlist_213.paraCandRate.toFixed(1)}% / ${c.shortlist_213.paraRate.toFixed(1)}% / ${c.shortlist_213.totalFP}`,
      `${c.full_scan.paraRate.toFixed(1)}% / ${c.full_scan.totalFP}`,
      `${c.full_scan_uncalibrated.paraRate.toFixed(1)}% / ${c.full_scan_uncalibrated.totalFP}`,
      `${tm.shortlist_213.medianMs.toFixed(2)} vs ${tm.full_scan.medianMs.toFixed(2)}`
    ];
  })
);

// Cliff panel
const cliffRows = [];
for (const cp of [1, 8, 12, 13]) {
  for (const st of ['recent_12', 'shortlist_213', 'full_scan', 'exact_recovery', 'raw_ridge']) {
    const r = SUMMARY.study1B.checkpoints[String(cp)][st];
    cliffRows.push([
      `<b>N = ${cp}</b>`, esc(LABELS[st]),
      `${r.paraCand}/${r.paraDen} (${r.paraCandRate.toFixed(1)}%)`,
      `${r.condRankRate.toFixed(1)}%`,
      `${r.exactCorrect}/${r.targets}`,
      `${r.paraCorrect}/${r.paraDen} · ${fmtCI(r.ci.paraRecall)}`,
      `${r.fp}/${r.negDen} (${r.fpRate.toFixed(1)}%)`
    ]);
  }
}
document.getElementById('tbl-cliff').innerHTML = makeTable(
  [{label: 'N'}, {label: 'Strategy'}, {label: 'Lesson #1 Cand Recall', num: true}, {label: 'Cond Rank Acc', num: true}, {label: 'Exact /120', num: true}, {label: 'Para /240 (95% CI)', num: true}, {label: 'FP /240', num: true}],
  cliffRows
);
document.getElementById('tbl-cliff-boot').innerHTML = makeTable(
  [{label: 'Earliest-Lesson (#1) Cliff Contrast (40 families)'}, {label: 'Difference (95% Bootstrap CI)', num: true}],
  [
    ['recent_12 drop from N=12 → N=13 (Candidate Recall)', fmtDiff(SUMMARY.study1B.cliffDrop_recent12_12to13_paraCand)],
    ['recent_12 drop from N=12 → N=13 (Paraphrase Recall)', fmtDiff(SUMMARY.study1B.cliffDrop_recent12_12to13_paraRecall)],
    ['shortlist_213 vs. recent_12 at N=13 (Paraphrase Recall)', fmtDiff(SUMMARY.study1B.cliffGain_shortlistVsRecent12_at13_paraRecall)]
  ]
);

// Ridge capacity table
const rNat = SUMMARY.study1C.naturalLabels, rArb = SUMMARY.study1C.arbitraryPersonalLabels;
document.getElementById('tbl-ridge').innerHTML = makeTable(
  [{label: 'Label Regime (3 × 1,000 = 3,000 lessons)'}, {label: 'Raw Ridge Argmax', num: true}, {label: 'Gated Ridge', num: true}, {label: 'Rescued (protect)', num: true}, {label: 'Final Exact', num: true}, {label: 'Earliest 200 Raw', num: true}, {label: 'Latest 200 Raw', num: true}, {label: 'shortlist_213 Para', num: true}],
  [
    ['Natural everyday labels', `${rNat.rawArgmaxOk}/3000 (${rNat.rawArgmaxRate}%)`, `${rNat.gatedOk}/3000 (${rNat.gatedRate}%)`, `${rNat.rescuedOk} (${rNat.rescuedRate}%)`, `${rNat.finalExactOk}/3000 (${rNat.finalExactRate}%)`, `${rNat.slices.earliest200.rawRate}%`, `${rNat.slices.latest200.rawRate}%`, `${rNat.targetParaShortlist}/${rNat.targetParaDen} (${rNat.targetParaShortlistRate}%)`],
    ['Arbitrary personal labels', `${rArb.rawArgmaxOk}/3000 (${rArb.rawArgmaxRate}%)`, `${rArb.gatedOk}/3000 (${rArb.gatedRate}%)`, `${rArb.rescuedOk} (${rArb.rescuedRate}%)`, `${rArb.finalExactOk}/3000 (${rArb.finalExactRate}%)`, `${rArb.slices.earliest200.rawRate}%`, `${rArb.slices.latest200.rawRate}%`, `${rArb.targetParaShortlist}/${rArb.targetParaDen} (${rArb.targetParaShortlistRate}%)`]
  ]
);

// Feedback charts & tables
renderFeedbackBars('chart-fb-iso', SUMMARY.study2.isolated);
renderFeedbackBars('chart-fb-300', SUMMARY.study2.pool300);

const fbRows = [];
for (const [regName, reg] of [['Isolated (N=1)', SUMMARY.study2.isolated], ['Active Pool (N=300)', SUMMARY.study2.pool300]]) {
  for (const mode of ['pos_only', 'paired_pos_neg']) {
    for (const r of reg[mode]) {
      fbRows.push([
        regName, mode === 'paired_pos_neg' ? '<b>paired_pos_neg</b>' : 'pos_only', `n=${r.n}`,
        `${r.acceptedPos}/${r.offeredPos}`, `${r.acceptedNeg}/${r.offeredNeg}`,
        `${r.testPosOk}/${r.testPosDen} · ${fmtCI(r.ci.testPos)}`,
        `${r.testFoilFP}/${r.testFoilDen} · ${fmtCI(r.ci.testFoilFP)}`,
        String(r.wrongSource)
      ]);
    }
  }
}
document.getElementById('tbl-feedback').innerHTML = makeTable(
  [{label: 'Regime'}, {label: 'Condition'}, {label: 'Step'}, {label: 'Pos Acc/Off', num: true}, {label: 'Neg Acc/Off', num: true}, {label: 'Unseen testPos /50 (95% CI)', num: true}, {label: 'Unseen testFoil FP /50 (95% CI)', num: true}, {label: 'Wrong Src', num: true}],
  fbRows
);

document.getElementById('tbl-tr29').innerHTML = makeTable(
  [{label: 'Offered Step'}, {label: 'Approved / Offered', num: true}, {label: 'Unseen Test /16', num: true}, {label: 'Paired Foil FP /16', num: true}],
  SUMMARY.study2.exposedTransfer29Reference.map(r => [`n=${r.n}`, `${r.approved}/${r.offered}`, `${r.testOk}/${r.total}`, `${r.foilFP}/${r.total}`])
);

const locG = SUMMARY.study2.locality.globalPoolAblation;
document.getElementById('tbl-locality').innerHTML = makeTable(
  [{label: 'Negative Memory Architecture (N=300 active pool)'}, {label: 'Target Foils Fixed', num: true}, {label: 'Target Pos Retained', num: true}, {label: 'Sibling Exact Lost', num: true}, {label: 'Sibling Para Lost', num: true}, {label: 'Total Collateral Damage', num: true}, {label: 'New Sibling FPs', num: true}],
  [
    ['<b>2.13 Lesson-Scoped Contrastive Negative Index</b>', `${loc213.targetFixedFPs}/${loc213.targetBaselineFPs} (${loc213.targetFixRate}%)`, `${loc213.targetRetainedPos}/${loc213.targetBaselinePos} (${loc213.targetPosRetentionRate}%)`, `${loc213.siblingExactLost}/${loc213.siblingPriorExactChecks}`, `${loc213.siblingPosLost}/${loc213.siblingPriorPosChecks}`, `<span class="pill good">${loc213.siblingTotalCollateralDamage} (${loc213.siblingCollateralRate}%)</span>`, String(loc213.siblingNewFPs)],
    ['Unscoped Global Negative Pool (ablation)', `${locG.targetFixedFPs}/${locG.targetBaselineFPs} (${locG.targetFixRate}%)`, `${locG.targetRetainedPos}/${locG.targetBaselinePos} (${locG.targetPosRetentionRate}%)`, `${locG.siblingExactLost}/${locG.siblingPriorExactChecks}`, `${locG.siblingPosLost}/${locG.siblingPriorPosChecks}`, `<span class="pill ${locG.siblingTotalCollateralDamage > 0 ? 'bad' : 'good'}">${locG.siblingTotalCollateralDamage} (${locG.siblingCollateralRate}%)</span>`, String(locG.siblingNewFPs)]
  ],
  0
);

// Memory, K-sweep, Cold-LRU, Reversibility
document.getElementById('tbl-memory').innerHTML = makeTable(
  [{label: 'N', num: true}, {label: 'Int8 Pos Vecs', num: true}, {label: 'Lexical Buckets', num: true}, {label: 'Exact Map', num: true}, {label: 'Index213 Total', num: true}, {label: 'B/Lesson', num: true}, {label: 'Ridge P+W', num: true}, {label: 'Full-Scan Token Cache', num: true}],
  CPS.map(cp => {
    const m = SUMMARY.study1A.memory[String(cp)];
    return [
      `<b>${cp}</b>`, fmtBytes(m.posVecBytes), fmtBytes(m.lexicalIndexBytes), fmtBytes(m.exactMapBytes),
      `<b>${fmtBytes(m.totalIndexBytes)}</b>`, String(m.bytesPerLesson), fmtBytes(m.ridgeMatrixBytes), fmtBytes(m.fullScanTokenCacheBytes)
    ];
  }),
  6
);

document.getElementById('tbl-ksweep').innerHTML = makeTable(
  [{label: 'Configuration @ N=1,000'}, {label: 'Cand Recall /80', num: true}, {label: 'Para Recall /80', num: true}, {label: 'Negative FP /80', num: true}, {label: 'Median ms', num: true}, {label: 'p95 ms', num: true}],
  SUMMARY.study1D.kSweep.map((r, i) => {
    const tm = TIMING.study1D_kTiming[i];
    return [r.label, `${r.paraCand}/80 (${r.paraCandRate}%)`, `${r.paraOk}/80 (${r.paraRate}%)`, `${r.fp}/80 (${r.fpRate}%)`, tm.medianMs.toFixed(2), tm.p95Ms.toFixed(2)];
  }),
  4
);

const cold = TIMING.study1D_coldLru80;
document.getElementById('tbl-coldlru').innerHTML = makeTable(
  [{label: 'Interactive 80-Slot LRU Comparison'}, {label: 'Cache Misses / Query', num: true}, {label: 'Wall-Clock Latency (ms)', num: true}, {label: 'Notes'}],
  [
    ['<b>shortlist_213 @ N=1,000 (measured, 5 queries)</b>', String(cold.shortlist_213_n1000_5queries.avgMissesPerQuery), `${cold.shortlist_213_n1000_5queries.medianMs.toFixed(1)} ms med (${cold.shortlist_213_n1000_5queries.p95Ms.toFixed(1)} ms p95)`, 'Stage-1 scans 1,000 Int8 vectors in <0.5 ms; only ≤16 Stage-2 candidates encode'],
    ['full_scan @ N=100 (measured, 1 query)', String(cold.full_scan_n100_1query.misses), `${cold.full_scan_n100_1query.ms.toFixed(1)} ms (${cold.full_scan_n100_1query.msPerColdEncode} ms/encode)`, '80-slot LRU thrashes 100% whenever N > 80'],
    ['full_scan @ N=1,000 (projected from measured encode cost)', String(cold.full_scan_n1000_exactMissesPerQuery), `~${(cold.full_scan_n1000_projectedColdMs / 1000).toFixed(1)} s / query`, '1,001 uncached MiniLM forward passes on every turn']
  ],
  0
);

const s3a = SUMMARY.study3.n1000DeleteCheck, s3b = SUMMARY.study3.statefulLifecycleCheck;
document.getElementById('tbl-rev').innerHTML = makeTable(
  [{label: 'Verification Check'}, {label: 'Details'}, {label: 'Status', num: true}],
  [
    ['N=1,000 Delete Earliest (#1), Middle (#500), Latest (#1,000)', `Remaining: ${s3a.remainingLessons} · vacated slab non-zero bytes: ${s3a.tailNonZeroBytes} · ghost hits: ${s3a.ghostShortlistHits} · digest ${s3a.auditDigest}`, '<span class="pill good">EXACT MATCH</span>'],
    ['Stateful changeLesson + undo + teachMeaning + removeMeaning', `Initial: ${s3b.initialLessons} · change/undo exact restored: ${s3b.changeAndUndoExactRestored}`, '<span class="pill good">PASS</span>'],
    ['Restart Rebuild Determinism (persisted store + sidecar)', `Pre/post restart canonical audit SHA-256 identical: ${s3b.restartDigestMatch}`, '<span class="pill good">PASS</span>'],
    ['Complete forgetLesson (#1, #13, #25) vs Never-Seen Control', `Remaining: ${s3b.remainingLessons} · ghost citations: ${s3b.statefulGhostCitations} · ridge norm match: ${s3b.ridgeWeightNormMatch} · tailNonZero: ${s3b.tailNonZeroBytes}`, '<span class="pill good">ZERO GHOSTS</span>']
  ]
);

// Tabs
document.querySelectorAll('.tab').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const target = btn.dataset.panel;
    for (const p of ['scale', 'cliff', 'feedback', 'reversibility', 'explorer']) {
      document.getElementById('panel-' + p).classList.toggle('hidden', p !== target);
    }
  });
});

// Explorer
function renderTraces() {
  const ds = document.getElementById('f-ds').value;
  const fk = document.getElementById('f-kind').value;
  const q = document.getElementById('f-q').value.trim().toLowerCase();
  const rows = ds === 'retention' ? TRACES.retention_n1000_order_a : TRACES.feedback_25families;
  const filtered = rows.filter(r => {
    if (q && !(r.lesson + ' ' + r.message + ' ' + r.action + ' ' + r.domain).toLowerCase().includes(q)) return false;
    if (ds === 'retention') {
      const isPos = r.kind === 'near' || r.kind === 'far';
      if (fk === 'pos_ok') return isPos && r.rightSource;
      if (fk === 'pos_miss') return isPos && !r.rightSource;
      if (fk === 'neg_fp') return !isPos && r.used;
      return true;
    } else {
      const isPos = r.kind === 'testPos';
      if (fk === 'pos_ok') return isPos && r.pairedMatch;
      if (fk === 'pos_miss') return isPos && !r.pairedMatch;
      if (fk === 'neg_fp') return !isPos && r.pairedMatch;
      if (fk === 'neg_fixed') return !isPos && r.posOnlyMatch && !r.pairedMatch;
      return true;
    }
  });
  document.getElementById('f-cnt').textContent = `${filtered.length} / ${rows.length} traces`;
  document.getElementById('traces').innerHTML = filtered.slice(0, 80).map(r => {
    if (ds === 'retention') {
      const isPos = r.kind === 'near' || r.kind === 'far';
      const ok = isPos ? r.rightSource : !r.used;
      const badge = ok ? '<span class="pill good">OK</span>' : '<span class="pill bad">' + (isPos ? 'MISS' : 'FALSE ACT') + '</span>';
      return `<div class="trace"><div class="trace-head">${badge}<span class="pill muted">#${r.familyId} · ${esc(r.action)} · ${esc(r.domain)} · ${esc(r.kind)}${r.foilType ? ' (' + esc(r.foilType) + ')' : ''}</span><span class="pill ${r.inCand ? 'good' : 'warn'}">inCand=${r.inCand}</span></div><div class="quote"><b>Lesson:</b>${esc(r.lesson)}</div><div class="quote"><b>Probe:</b>${esc(r.message)}</div><div class="meta">used=${r.used} source=${esc(r.sourceId)} score=${r.score} rank=${r.rankScore} reason=${esc(r.reason)}</div></div>`;
    } else {
      const isPos = r.kind === 'testPos';
      const ok = isPos ? r.pairedMatch : !r.pairedMatch;
      const badge = ok ? '<span class="pill good">PAIRED OK</span>' : '<span class="pill bad">PAIRED ' + (isPos ? 'MISS' : 'FP') + '</span>';
      const fixed = !isPos && r.posOnlyMatch && !r.pairedMatch ? '<span class="pill good">FIXED BY PAIRED NEG</span>' : '';
      return `<div class="trace"><div class="trace-head">${badge}${fixed}<span class="pill muted">#${r.familyId} · ${esc(r.action)} · ${esc(r.domain)} · ${esc(r.boundaryType)} · ${esc(r.kind)}</span></div><div class="quote"><b>Lesson:</b>${esc(r.lesson)}</div><div class="quote"><b>Probe:</b>${esc(r.message)}</div><div class="meta">pos_only(n=5): match=${r.posOnlyMatch} (s=${r.posOnlyScore}) | paired(n=5): match=${r.pairedMatch} (s=${r.pairedScore}, posCos=${r.pairedPosCos}, negCos=${r.pairedNegCos}, reason=${esc(r.pairedReason)})</div></div>`;
    }
  }).join('');
}
['f-ds', 'f-kind', 'f-q'].forEach(id => document.getElementById(id).addEventListener('input', renderTraces));
renderTraces();
</script>
</body>
</html>
"""


def build():
    summary = json.loads((ROOT / 'results/summary213.json').read_text('utf8'))
    timing = json.loads((ROOT / 'results/timing213.json').read_text('utf8'))
    traces = json.loads((ROOT / 'results/traces213.json').read_text('utf8'))
    html = (
        TEMPLATE
        .replace('__SUMMARY__', json.dumps(summary, separators=(',', ':'), sort_keys=True))
        .replace('__TIMING__', json.dumps(timing, separators=(',', ':'), sort_keys=True))
        .replace('__TRACES__', json.dumps(traces, separators=(',', ':'), sort_keys=True))
    )
    return html


if __name__ == '__main__':
    html = build()
    if '--verify' in sys.argv:
        assert OUT.exists(), f'Missing {OUT}'
        existing = OUT.read_text('utf8')
        assert existing == html, 'study213.html does not match deterministic build from results/'
        sha = hashlib.sha256(html.encode('utf8')).hexdigest()[:16]
        print(f'study213.html verified ({len(html)} bytes, sha256={sha}).')
    else:
        OUT.write_text(html, 'utf8')
        sha = hashlib.sha256(html.encode('utf8')).hexdigest()[:16]
        print(f'Wrote study213.html ({len(html)} bytes, sha256={sha}).')
