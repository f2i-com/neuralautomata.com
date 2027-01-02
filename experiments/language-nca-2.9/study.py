"""Build or verify the standalone Language NCA 2.9 study from recorded decisions."""
import argparse
import base64
from collections import Counter
import json
from pathlib import Path


ROOT = Path(__file__).resolve().parent
OUT = ROOT / "study.html"
KINDS = ("near", "far", "opposite", "context", "unrelated")


def collect():
    evidence = json.loads((ROOT / "results/study.json").read_bytes())
    summary = json.loads((ROOT / "results/summary.json").read_bytes())
    methods = ("baseline", "raw", "guarded", "proposed", "used", "multi", "lexical", "cosineOnly")
    for name, n, kinds in (("blind", 40, KINDS), ("legacy", 12, KINDS[:3])):
        rows = evidence["sets"][name]
        families = {r["index"] for r in rows}
        counts = Counter((r["index"], r["kind"]) for r in rows)
        if len(families) != n or counts != Counter((i, k) for i in families for k in kinds):
            raise ValueError(f"Incomplete or duplicated cases in {name}")
        for r in rows:
            if r["expected"] is not (r["kind"] in ("near", "far")):
                raise ValueError(f"Unexpected target in {name} at {r['index']}")
            for field in methods:
                if type(r[field]) is not bool:
                    raise ValueError(f"Non-boolean {field} in {name} at {r['index']}")
        # The saved summary counts correct decisions. Charts count activations, including errors.
        for kind in (*KINDS, "all"):
            group = [r for r in rows if kind == "all" or kind == r["kind"]]
            correct = {key: sum(r[key] == r["expected"] for r in group) for key in methods}
            if dict(n=len(group), **correct) != summary[name][kind]:
                raise ValueError(f"Decision counts disagree with summary for {name}/{kind}")
    evidence["interval"] = summary["interval"]
    return evidence


def render():
    assets = ROOT / "viewer/assets"
    page = PAGE.replace("BRAND_MARK", (assets / "mark.svg").read_text("utf8"))
    for font in ("geist", "plex"):
        payload = base64.b64encode((assets / (font + ".woff2")).read_bytes())
        page = page.replace("FONT_" + font, payload.decode("ascii"))
    licenses = "\n".join(p.read_text("utf8") for p in sorted(assets.glob("*.txt")))
    data = json.dumps(collect(), ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    return page.replace("LICENSES", licenses).replace("EVIDENCE", data.replace("<", "\\u003c")).encode("utf8")


PAGE = r"""<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Same meaning, different words? · Language NCA 2.9</title>
<style>
@font-face{font-family:Geist;src:url(data:font/woff2;base64,FONT_geist) format("woff2");font-weight:100 900}
@font-face{font-family:Plex;src:url(data:font/woff2;base64,FONT_plex) format("woff2")}
:root{--ink:#11223f;--muted:#526480;--blue:#174ee9;--tint:#edf3ff;--bg:#f5f8fe;--line:#dce4f0;--orange:#cf531b;--grey:#8296b6}
*{box-sizing:border-box;min-width:0}
body{margin:0;font:440 15px/1.5 Geist,system-ui,sans-serif;color:var(--ink);letter-spacing:-.012em;background:var(--bg);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
h1,h2,h3,p,blockquote{margin:0}
h1{font-size:clamp(34px,4.6vw,54px);font-weight:650;line-height:1.08;letter-spacing:-.058em;margin:10px 0 14px}
h2{font-weight:635;font-size:23px;letter-spacing:-.04em;line-height:1.22}
p{color:var(--muted)}p+p{margin-top:12px}
a{color:var(--blue);text-decoration:none;font-weight:565}a:hover{text-decoration:underline}
button,select,.cta{font:555 14px/1.35 Geist,system-ui;color:var(--ink);border:1px solid #ccd7e9;background:white;border-radius:8px;padding:10px 12px;cursor:pointer;max-width:100%}
button:enabled:hover,select:hover{background:var(--tint);color:var(--blue)}
button:disabled{opacity:.45;cursor:default}
:focus-visible{outline:3px solid #4365ed;outline-offset:2px}
.cta{color:white;background:var(--blue);border-color:var(--blue)}
.cta:hover{text-decoration:none;background:#143ebe}
.wrap{width:min(1140px,93%);margin:auto}
.row,.brand,nav,.buttons,.legend{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.row{justify-content:space-between}
header{background:white;border-bottom:1px solid var(--line)}
header .row{padding:15px 0}
.brand{font-size:19px;letter-spacing:-.04em;font-weight:675;gap:9px}
.brand svg{width:29px;height:29px}
nav{font-size:14px;gap:19px}
small,.eyebrow,.stat{font:400 12px/1.5 Plex,monospace;letter-spacing:0;color:var(--muted)}
.eyebrow{text-transform:uppercase;letter-spacing:.06em;color:var(--blue)}
.intro{padding:34px 0 24px}
.intro p{font-size:17px;max-width:760px}
.top{align-items:end;margin-bottom:18px}
label,.meta,.legend{font-size:13px;font-weight:490;color:var(--muted)}
label{display:grid;gap:4px}
.split{display:grid;grid-template-columns:1fr 1.08fr;gap:18px}
article{padding:24px;background:white;border:1px solid var(--line);border-radius:16px}
article>p{margin-top:8px}
.buttons{gap:6px}
.buttons button{padding:9px 12px}
.legend{gap:14px;margin:15px 0}
.legend i{display:inline-block;vertical-align:middle;width:11px;height:11px;border-radius:3px;margin-right:5px;background:var(--grey)}
.legend .hit,.hit .current{background:var(--blue)}
.legend .error,.error .current{background:var(--orange)}
.group{display:flex;justify-content:space-between;gap:6px;margin:14px 0 6px;font-size:14px;align-items:baseline}
.group b{font-weight:610}
.band{display:grid;grid-template-columns:minmax(126px,1fr) 1.3fr 58px;align-items:center;width:100%;gap:12px;text-align:left;padding:10px;background:var(--bg);border:1px solid transparent;margin:5px 0;font-weight:550}
.band[aria-pressed=true]{border-color:#8cacf9;background:var(--tint);color:#153fae}
.track{display:block;background:#e0e7f2;border-radius:3px;overflow:hidden;height:8px;margin:5px 0}
.track i{display:block;height:100%;background:var(--grey)}
.nums{text-align:right;font:400 13px/1.5 Plex,monospace}
.nums span{display:block;color:var(--muted)}
.nums b{color:#1648cd}.error .nums b{color:#ac4115}
.summary{padding-top:15px;border-top:1px solid var(--line);margin-top:17px;font-size:14px}
.summary b{color:var(--ink)}
.filters{margin:16px 0;display:grid;gap:10px;grid-template-columns:1fr 1fr}
.switch{display:none}
#sample{scroll-margin-top:10px}
.note{display:inline-block;padding:4px 10px;background:#e5f6f1;color:#11604b;font-weight:570;border-radius:16px;font-size:13px}
.issue{color:#a03d12;background:#fff0e7}
blockquote{font-size:17px;line-height:1.4;margin-top:4px;white-space:pre-wrap}
.pair{padding:14px 16px;margin:12px 0;background:var(--bg);border-radius:10px}
.pair div+div{margin-top:12px;padding-top:12px;border-top:1px solid var(--line)}
.pair small{display:block}
.output{padding:12px 0 0;border-top:1px solid var(--line);margin-top:13px}
.output strong{font-size:14px;font-weight:610}
.output p{margin-top:4px;color:var(--ink);white-space:pre-wrap}
details{margin-top:14px;font-size:14px}
summary{cursor:pointer;color:var(--blue);font-weight:555;padding:4px 0}
dl{display:grid;grid-template-columns:1fr 1fr;gap:4px 12px}
dt{color:var(--muted)}dd{margin:0;text-align:right}
#compare{margin-top:18px}
table{border-collapse:collapse;width:100%;margin:13px 0}
td,th{text-align:right;padding:11px 8px;border-bottom:1px solid var(--line)}
th{color:var(--muted);font-weight:550;font-size:13px}
td:first-child,th:first-child{text-align:left}
tr.active{color:#143fad;background:var(--tint);font-weight:620}
footer{padding:21px 0 38px;font-size:14px}
@media(max-width:900px){
 .split{grid-template-columns:1fr}
 .switch{display:grid;grid-column:1/-1}
 article{padding:20px}.intro{padding-top:26px}
}
@media(max-width:660px){
 body{font-size:14px}.brand{font-size:16px;gap:7px}.brand svg{width:24px;height:24px}
 nav{gap:12px;font-size:13px}.cta{font-size:13px;padding:8px 10px}
 header .row{padding:12px 0;gap:9px}
 .intro{padding:22px 0 18px}.intro p{font-size:15px}
 .split{gap:12px}article{padding:15px;border-radius:12px}h2{font-size:21px}
 .band{grid-template-columns:minmax(85px,1.25fr) 1fr 50px;padding:8px;gap:7px;font-size:13px}
 .legend{gap:6px 12px;font-size:12px}.group{font-size:13px;flex-wrap:wrap}
 .nums{font-size:12px}blockquote{font-size:16px}.filters{gap:7px}select{padding:10px 6px;font-size:14px}
 table,tbody{display:block}
 thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
 tr{display:grid;grid-template-columns:repeat(3,1fr);gap:8px 2px;border-bottom:1px solid var(--line);padding:12px 8px}
 td{text-align:left;padding:0;border:none;font-size:13px}
 td:first-child{grid-column:1/-1;font-weight:625;font-size:14px}
 td:not(:first-child):before{content:attr(data-label);display:block;font-size:11px;color:var(--muted);font-weight:475}
}
</style></head>
<body>
<header><div class="wrap row">
<div class="brand">BRAND_MARK Neural Automata</div>
<nav><a href="book/Language%20NCA%202.7.html">Book Mode 2.7</a><a class="cta" href="chat/Language%20NCA%202.9%20Chat.html">Open Chat ↗</a></nav>
</div></header>
<main class="wrap">
<div class="intro">
<div class="eyebrow">Language NCA 2.9 / Research study</div>
<h1>Same meaning, different words?</h1>
<p>Teach the assistant how to react to one message. Can it recognise the same idea in unfamiliar language and withhold the learned reaction when a similar phrase changes the story?</p>
</div>
<div class="row top">
<label>Test set<select id="set"><option value="blind">Held out · 40 families</option><option value="legacy">Development · 12 families</option></select></label>
<p class="meta" id="scope"></p>
</div>
<div class="split">
<article>
<h2>When did the lesson apply?</h2>
<p>Each bar counts how often the assistant used the personal lesson. Choose a row to inspect those messages.</p>
<div class="legend"><span><i></i>2.8</span><span><i class="hit"></i>2.9 match</span><span><i class="error"></i>2.9 false activation</span></div>
<div id="chart"></div>
<p class="summary" id="summary"></p>
</article>
<article id="sample" tabindex="-1">
<div class="row">
<h2 id="kind"></h2>
<div class="buttons"><button id="prev" aria-label="Previous example">←</button><button id="next" aria-label="Next example">→</button></div>
</div>
<div class="filters">
<label class="switch">Compare wording for this lesson<select id="switch"></select></label>
<label>2.9 result<select id="filter">
<option value="all">All messages</option>
<option value="bad">Errors</option><option value="good">Correct</option>
<option value="changed">Differs from 2.8</option>
</select></label>
<label>Example<select id="family"></select></label>
</div>
<div id="example" aria-live="polite"></div>
</article></div>
<article id="compare">
<h2>From a similarity score to a reply</h2>
<p>MiniLM turns each message into a vector. A small trained classifier weighs similarity, shared words and other clues. The assistant can keep a 2.8 match or propose a new one after checking details such as names, numbers and negation. A proposal can still be declined.</p>
<div id="stages"></div>
<p class="meta">The final row tests up to eight competing lessons at once. A match requires selecting the right lesson. Any personal activation on a negative example counts as an error.</p>
<p id="interval"></p>
<details><summary>How to read this experiment</summary>
<p>Each family starts with a different lesson. Close and distant rewordings should trigger it. A changed outcome, a different context or an unrelated message should leave it unused. A general reply may still sound appropriate when no personal lesson was selected.</p>
<p>These are synthetic examples. Related messages within a family share the same starting point. No human ratings were collected. This test measures selection of a personal lesson and does not establish a benefit from cellular computation.</p>
<p id="size"></p>
</details>
</article>
<footer class="row"><a href="PROTOCOL.md">Evaluation protocol ↗</a><span class="meta">Recorded decisions · Offline study</span></footer>
</main>
<script type="application/json" id="data">EVIDENCE</script>
<script>
"use strict";
const $ = id => document.getElementById(id);
const evidence = JSON.parse($("data").textContent);
const labels = {near:"Close wording", far:"Distant wording", opposite:"Changed outcome", context:"Changed context", unrelated:"Unrelated"};
const escapeText = value => String(value).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
const count = (rows, key) => rows.filter(r => r[key]).length;
const ratio = (rows, key) => rows.length ? count(rows, key) + "/" + rows.length : "—";
const score = n => typeof n === "number" ? n.toFixed(3) : "—";
const cuts = evidence.cutoffs;
const stages = [
  ["baseline","2.8 · Lesson used"],
  ["lexical","Word overlap ≥ "+cuts.lexical],
  ["cosineOnly","Cosine similarity ≥ "+cuts.cosine],
  ["raw","Classifier alone ≥ "+cuts.raw],
  ["guarded","Classifier with checks ≥ "+cuts.head],
  ["proposed","2.9 · Proposed by assistant"],
  ["used","2.9 · Lesson used"],
  ["multi","2.9 · Competing lessons"]
];
let rows, kind = "far", view;

function render() {
  const blind = $("set").value === "blind";
  rows = evidence.sets[$("set").value];
  $("scope").textContent = blind ? "200 messages held out from development · 2.9 meaning matching enabled" :
    "36 messages reused during development · Only changed outcomes tested as negatives";
  const yes = rows.filter(r => r.expected), no = rows.filter(r => !r.expected);
  const band = key => rows.filter(r => r.kind === key);
  $("chart").replaceChildren();
  $("switch").replaceChildren();
  for (const [keys, heading, hint] of [
    [["near", "far"], "Same meaning", "Higher is better"],
    [["opposite", "context", "unrelated"], "False activations", "Lower is better"]
  ]) {
    $("chart").insertAdjacentHTML("beforeend", '<div class="group"><b>'+heading+'</b><small>'+hint+'</small></div>');
    for (const key of keys) {
      const group = band(key);
      if (!group.length) continue;
      $("switch").add(new Option(labels[key], key));
      const btn = document.createElement("button");
      btn.className = "band " + (group[0].expected ? "hit" : "error");
      btn.dataset.kind = key;
      const a = ratio(group,"baseline"), b = ratio(group,"used");
      btn.setAttribute("aria-label", labels[key] + ", 2.8 used " + a + ", 2.9 used " + b);
      const bar = field => '<span class="track"><i class="'+(field==="used"?"current":"")+'" style="width:'+
        100*count(group,field)/group.length+'%"></i></span>';
      btn.innerHTML = '<span>'+labels[key]+'</span><span>'+bar("baseline")+bar("used")+'</span>'+
        '<span class="nums"><span>'+a+'</span><b>'+b+'</b></span>';
      btn.onclick = () => {
        compareKind(key);
        if (matchMedia("(max-width:900px)").matches) {
          $("sample").focus({preventScroll:true});
          $("sample").scrollIntoView({block:"start"});
        }
      };
      $("chart").append(btn);
    }
  }
  $("summary").innerHTML = 'With meaning matching on, 2.9 recognised <b>'+ratio(yes,"used")+
    '</b> rewordings and made <b>'+ratio(no,"used")+'</b> false activations. The same tests in 2.8 produced <b>'+
    ratio(yes,"baseline")+'</b> matches and <b>'+ratio(no,"baseline")+'</b> false activations.';
  const correct = key => count(yes,key) + no.length - count(no,key);
  const change = 100 * (correct("used") - correct("baseline")) / rows.length;
  const interval = evidence.interval.map(v => (100*v).toFixed(1));
  $("interval").textContent = blind ?
    "Across all 200 decisions, accuracy rose by "+change.toFixed(1)+" percentage points. The 95% bootstrap interval was "+
    interval.join(" to ")+" points, based on 2,000 resamples of whole families." :
    "The development examples informed earlier changes. Results here describe performance on familiar examples.";
  const columns = ["Decision", "Close", "Distant", "Outcome", "Context", "Unrelated", "All false"];
  const groups = [...Object.keys(labels).map(band), no];
  $("stages").innerHTML = '<table><thead><tr>'+columns.map(c => "<th>"+c+"</th>").join("")+
    '</tr></thead><tbody>'+stages.map(([field, title]) =>
    '<tr class="'+(field==="used"?"active":"")+'"><td>'+title+'</td>'+
    groups.map((g,i) => '<td data-label="'+columns[i+1]+'">'+ratio(g,field)+'</td>').join("")+'</tr>'
  ).join("")+'</tbody></table>';
  $("filter").value = "all";
  selectExamples();
}

function compareKind(key) {
  const sameFamily = view[+$("family").value]?.index;
  kind = key;
  $("filter").value = "all";
  selectExamples(sameFamily);
}

function selectExamples(familyIndex) {
  for (const button of $("chart").querySelectorAll("button"))
    button.setAttribute("aria-pressed", button.dataset.kind === kind);
  $("switch").value = kind;
  $("kind").textContent = labels[kind];
  const filter = $("filter").value;
  view = rows.filter(r => r.kind === kind && ({
    all:true, bad:r.used !== r.expected, good:r.used === r.expected, changed:r.baseline !== r.used
  })[filter]);
  $("family").replaceChildren(...view.map((r,i) => new Option((r.index+1)+" · "+r.action, i)));
  if (!view.length) $("family").add(new Option("No matches", "0"));
  $("family").disabled = !view.length;
  $("prev").disabled = $("next").disabled = view.length < 2;
  show(Math.max(0, view.findIndex(r => r.index === familyIndex)));
}

function show(i) {
  if (!view.length) {
    $("example").innerHTML = "<p>No examples match this filter. Choose all messages to inspect this category.</p>";
    return;
  }
  i = (i + view.length) % view.length;
  $("family").value = i;
  const r = view[i], ok = r.expected === r.used;
  const result = r.expected ? (r.used ? "Matched" : "Missed match") : (r.used ? "False activation" : "Correctly withheld");
  const output = (version, used, text) => '<div class="output"><div class="row"><strong>'+version+
    '</strong><span class="meta">'+(used ? "Personal lesson used" : "Lesson withheld")+
    '</span></div><p>'+escapeText(text)+'</p></div>';
  const open = $("example").querySelector("details")?.open;
  const facts = [
    ["Cosine similarity", score(r.cosine)],["Word overlap (Dice)",score(r.dice)],
    ["Classifier score",score(r.score)],["Classifier alone ≥ "+cuts.raw, r.raw ? "Yes" : "No"],
    ["With checks ≥ "+cuts.head, r.guarded ? "Yes" : "No"],
    ["Veto",r.veto || "None"],["Proposed",r.proposed ? "Yes" : "No"],["Source",r.source],
    ["Competing lessons",r.expected ? (r.multi ? "Right lesson" : "Right lesson missed") : (r.multi ? "False activation" : "No activation")]
  ];
  $("example").innerHTML = '<div class="row"><span class="note'+(ok?"":" issue")+'">'+result+
    '</span><small>'+(i+1)+' of '+view.length+'</small></div>'+
    '<div class="pair"><div><small>Lesson · '+escapeText(r.action)+'</small><blockquote>'+escapeText(r.lesson)+
    '</blockquote></div><div><small>Message · '+(r.expected?"Should match":"Should withhold")+
    '</small><blockquote>'+escapeText(r.message)+'</blockquote></div></div>'+
    output("2.8",r.baseline,r.baselineText)+output("2.9",r.used,r.text)+
    '<details'+(open?" open":"")+'><summary>Inspect the decision</summary><dl>'+
    facts.map(([a,b])=>'<dt>'+a+'</dt><dd>'+escapeText(b)+'</dd>').join("")+'</dl></details>';
}
$("set").onchange = () => { kind = "far"; render(); };
$("filter").onchange = () => selectExamples();
$("switch").onchange = () => compareKind($("switch").value);
$("family").onchange = () => show(+$("family").value);
$("prev").onclick = () => show(+$("family").value-1);
$("next").onclick = () => show(+$("family").value+1);
$("size").textContent = "All inference ran locally. The MiniLM weights file is "+evidence.bytes.toLocaleString("en-US")+
  " bytes. Thresholds were set on validation examples. The word overlap threshold above 1 prevents all matches. The classifier with checks has a lower threshold than the classifier alone, so either can accept a pair the other declines.";
render();
</script>
<!--
LICENSES
-->
</body></html>
"""


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verify", action="store_true", help="Check the generated file byte for byte.")
    args = parser.parse_args()
    result = render()
    if args.verify:
        if not OUT.is_file() or OUT.read_bytes() != result:
            raise SystemExit("Study differs from its inputs. Rebuild with python -B study.py.")
        print("Study matches its inputs.")
    else:
        OUT.write_bytes(result)
        print("Built study.html", len(result), "bytes")
