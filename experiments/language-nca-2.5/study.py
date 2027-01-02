"""Build a self-contained attribution study from recorded Language NCA 2.5 comparisons."""
import argparse
import gzip
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
READERS = ("previous", "current", "rules", "learned")


def load(path):
    rows = []
    with gzip.open(path, "rt", encoding="utf8") as stream:
        for number, line in enumerate(stream, 1):
            row = json.loads(line)
            if row["set"] not in ("panel", "stress"):
                raise ValueError(f"Unknown test set on line {number}")
            for key in READERS:
                if not all(isinstance(row[key][flag], bool) for flag in ("correct", "content")):
                    raise ValueError(f"Missing score for {key} on line {number}")
            if not all(isinstance(row["discourse"][key], list) for key in ("turns", "stances")):
                raise ValueError(f"Invalid discourse on line {number}")
            discourse = row["discourse"]
            records = [entry["source"] for entry in discourse["turns"] + discourse["stances"]]
            for source in row["sentences"] + records:
                start, end = source["span"]
                if not 0 <= start <= end <= len(row["text"]):
                    raise ValueError(f"Invalid passage span on line {number}")
            rows.append(row)
    if not rows:
        raise ValueError("No recorded turns")
    return rows


def build(source=ROOT / "results/comparison.jsonl.gz", output=ROOT / "study.html"):
    rows = load(source)
    payload = json.dumps(dict(rows=rows), ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    # Never treat a source passage, quotation or speaker name as executable markup.
    payload = payload.replace("<", r"\u003c").replace("&", r"\u0026")
    output.write_text(PAGE.replace("<!--DATA-->", payload), encoding="utf8", newline="\n")
    print(output.name, len(rows), "turns", output.stat().st_size, "bytes")


PAGE = r"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>Who heard what? · Frozen Language NCA 2.5 study</title>
<style>
:root{--ink:#101c30;--muted:#52647c;--blue:#134ae8;--line:#d9e3f0;--soft:#edf3ff;--green:#006b56;--red:#a33424;--mono:ui-monospace,"SFMono-Regular",Consolas,monospace;color-scheme:light}
*{box-sizing:border-box;min-width:0}
body{margin:0;font:16px/1.46 system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--ink);background:#f7f9fd;letter-spacing:-.012em}
h1,h2,h3,p{margin:0}h1,h2,h3{line-height:1.16;letter-spacing:-.035em}
a{color:var(--blue);text-decoration:none}a:hover{text-decoration:underline;text-underline-offset:3px}
button,select,input{font:inherit;letter-spacing:inherit;color:inherit}
button,select{cursor:pointer}
button{border:0;background:transparent;padding:0;text-align:left}
button:disabled{opacity:.55;cursor:default}
:focus-visible{outline:3px solid #5183fa;outline-offset:3px}
[hidden]{display:none!important}
.wrap{width:min(1120px,92%);margin:auto}
header{background:white;border-bottom:1px solid var(--line)}
header .wrap,.brand,.headlinks,.buttons,.counter,.nav,.kicker,.answer b,.studyTitle,.stats{display:flex;align-items:center;gap:12px}
header .wrap{justify-content:space-between;min-height:67px}
.brand{font-size:18px;font-weight:700;letter-spacing:-.04em;color:var(--ink)}
.brand svg{width:32px;flex-shrink:0}
.headlinks{font-size:14px;font-weight:600;gap:20px}
.cta{background:var(--blue);color:white;padding:9px 14px;border-radius:9px}
.cta:hover{text-decoration:none;background:#0d37ba}
.hero{display:grid;grid-template-columns: .84fr 1.16fr;align-items:center;gap:4%;padding:36px 0 30px}
.kicker,.small{font:600 12px/1.4 var(--mono);letter-spacing:.015em;color:var(--muted)}
.kicker{color:var(--blue);margin-bottom:10px}
h1{font-size:clamp(40px,4vw,55px);letter-spacing:-.055em;margin-bottom:12px}
h1 span{color:var(--blue)}
.hero p,.note,footer{color:var(--muted)}
.hero p{max-width:46ch}.hero p+p{font-size:14px;margin-top:10px}
.card{border:1px solid var(--line);border-radius:17px;background:#fff;overflow:hidden}
table{width:100%;border-spacing:0;table-layout:fixed;text-align:left;font-size:14px;font-variant-numeric:tabular-nums}
th,td{padding:10px 13px;border-top:1px solid #e6ecf5;vertical-align:middle}
th{font-weight:600}
thead th{background:#f8faff;color:var(--muted);font-size:13px;border-top:none}
th:first-child{width:25%}
[data-model=current]{background:#f0f5ff;color:#1037af}
td>span{display:flex;align-items:baseline;flex-wrap:wrap;gap:0 6px}td i{font-style:normal;font-size:12px;color:var(--muted)}
.meter{height:4px;border-radius:6px;margin-top:5px;background:#dfe7f3;overflow:hidden}
.meter div{height:100%;border-radius:inherit;background:#798da7}
[data-model=current] .meter div{background:var(--blue)}
.stats{font-size:13px;margin:10px 0 0;line-height:1.45;color:var(--muted);justify-content:space-between;flex-wrap:wrap;gap:2px 8px}
.stats b{color:var(--ink)}
#explore{scroll-margin:12px}
h2{font-size:24px}
.studyTitle{justify-content:space-between;border-top:1px solid #d7e1ef;padding:23px 0 14px;gap:8px;flex-wrap:wrap}
.note{font-size:14px;line-height:1.55}
.filters{display:grid;grid-template-columns:.72fr .95fr 1.45fr 1.15fr auto;align-items:end;gap:14px;margin-bottom:12px}
label{font-size:13px;display:block;font-weight:600;color:var(--muted)}
input,select,.btn{display:block;border-radius:9px;border:1px solid #ccd8e8;background:white;font-size:14px;font-weight:500;height:40px;color:var(--ink)}
input,select{width:100%;margin-top:5px;padding:0 9px;text-overflow:ellipsis}
.btn{padding:0 12px;text-align:center}
.btn:enabled:hover,.choice:hover,.fact:hover{background:var(--soft);border-color:#adc4f9}
.buttons{flex-wrap:wrap;gap:8px}
.buttons button{font-size:13px;font-weight:550;border:1px solid #d2dfef;border-radius:26px;color:#344c70;background:white;padding:6px 12px}
.buttons button[aria-pressed=true]{color:var(--blue);background:var(--soft);border-color:#9dbbff}
.buttons button:enabled:hover{border-color:var(--blue)}
@media(max-width:440px){.buttons{display:grid;grid-template-columns:1fr 1fr}.buttons button{height:100%;text-align:center}}
.nav{margin:17px 0 12px;justify-content:space-between;gap:10px;flex-wrap:wrap}
#caseID{font:13px/1.4 var(--mono);color:var(--muted);overflow-wrap:anywhere}
.counter{gap:9px;flex-shrink:0}
.counter button{min-width:40px;height:34px;font-size:18px}
#count{font-size:14px;font-variant-numeric:tabular-nums;text-align:center}
#empty{padding:28px;text-align:center;border:1px dashed #afbed4;border-radius:12px;color:var(--muted)}
#turn{display:grid;grid-template-columns:1fr 1fr;grid-template-rows:auto 1fr}
.passage,.answers{padding:clamp(16px,2vw,26px)}
h3{font-size:19px;margin-bottom:14px}
.passage{border-right:1px solid var(--line)}
#question{font-weight:620;font-size:21px;line-height:1.34;letter-spacing:-.024em;margin:0 0 16px;overflow-wrap:anywhere}
#text{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.85}
mark{background:#fff0a8;color:inherit;border-bottom:2px solid #dca61a;border-radius:3px}
#citation{margin-top:16px;font-size:13px;line-height:1.55;color:var(--muted)}
#citation strong{display:block;font-weight:620;color:var(--ink)}
.answers{grid-column:2;grid-row:1/3;background:#fafcff;display:flex;flex-direction:column;gap:9px}
#answers{display:grid;gap:8px}
.answers h3{margin-bottom:2px}
.answer{display:block;width:100%;background:white;border:1px solid var(--line);border-radius:11px;padding:12px 14px;overflow-wrap:anywhere}
.answer b{justify-content:space-between;gap:8px;font-size:14px;font-weight:600;flex-wrap:wrap}
.answer strong{font-weight:500;font-size:15px;display:block;margin-top:6px}
.answer .detail{display:block;color:var(--muted);font-size:12px;line-height:1.45;margin-top:5px}
.answer .tag{display:inline-block;font-size:12px;border-radius:6px;line-height:1.6;padding:1px 7px}
.pass{color:var(--green);background:#e0f7ef}
.fail{color:var(--red);background:#ffebe6}
.choice[aria-pressed=true]{border-color:var(--blue);box-shadow:0 0 0 1px var(--blue)}
.timeline{grid-column:1;grid-row:2;border-right:1px solid var(--line);border-top:1px solid var(--line);padding:20px clamp(16px,2vw,26px)}
.timeline h3{margin-bottom:6px}
#facts{display:grid;gap:6px;margin-top:12px}
.fact{display:grid;align-items:start;grid-template-columns:30px minmax(0,1fr) auto;gap:9px;border-radius:8px;padding:10px;border:1px solid var(--line);font-size:13px;overflow-wrap:anywhere}
.fact .small{color:var(--blue);padding-top:1px}
.fact[aria-pressed=true]{background:#f6f9ff}
.fact .badge{font:600 11px/1.4 var(--mono);background:#e8effb;color:#315277;padding:3px 7px;border-radius:7px}
.fact .detail{display:block;color:var(--muted);font-size:12px;margin-top:3px}
#impact{margin-top:10px}
#citation{overflow-wrap:anywhere}
.operator{padding:8px 10px;margin:8px 0 3px;background:var(--soft);color:#244d94;border-radius:7px}
#family{margin:14px 0 0}
footer{margin:26px 0 38px;font-size:14px;max-width:95ch}
footer p+p{margin-top:8px}
@media(max-width:1000px){
.hero{grid-template-columns:.78fr 1.22fr;gap:3%}th,td{padding:8px 10px}td>span{display:grid}
}
@media(max-width:960px) and (min-width:801px){.filters{grid-template-columns:.8fr 1.15fr 1.45fr}.filters label:nth-child(4){grid-column:1/3}}
@media(max-width:800px){
.hero{grid-template-columns:1fr;padding:25px 0;gap:16px}.hero p{max-width:64ch}
td>span{display:flex}.filters{grid-template-columns:1fr 1.15fr}.filters .btn{justify-self:stretch;grid-column:1/-1}
#turn{grid-template-columns:1fr;grid-template-rows:auto}.passage{border-right:0;border-bottom:1px solid var(--line)}.answers,.timeline{grid-column:1;grid-row:auto;border-right:0}
#caseID{font-size:12px}.nav{align-items:flex-start}.studyTitle{align-items:flex-start}
}
@media(max-width:540px){
body{font-size:15px}.headlinks a:first-child{display:none}.cta{padding:8px 10px;font-size:13px}.brand{font-size:16px;gap:7px}.brand svg{width:25px}
header .wrap{min-height:58px}h1{font-size:38px;margin-bottom:7px}.hero{padding:20px 0}
table{font-size:13px}thead th,td i{font-size:11px}th,td{padding:8px 5px}th:first-child{width:30%;padding-left:9px}td>span{display:grid}
.studyTitle{padding-top:16px}.filters{grid-template-columns:1fr 1fr;gap:8px}
.filters{grid-template-columns:1fr 1fr 66px;margin-bottom:9px}.filters label:nth-child(2){grid-column:2/-1}.filters label:nth-child(3){grid-column:1/-1}.filters label:nth-child(4){grid-column:1/3}.filters .btn{grid-column:3;grid-row:3;font-size:12px;padding:0 3px;line-height:1.25}
.buttons{gap:6px}.buttons button{font-size:12px;padding:6px 9px}.nav{margin-top:14px}.counter{width:100%;justify-content:space-between}
#question{font-size:19px}
.fact{grid-template-columns:26px 1fr;gap:5px}.fact .badge{grid-column:2;justify-self:start}
}
.filters .btn{min-height:40px;height:auto;padding-top:7px;padding-bottom:7px}
#roles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;padding:0 0 24px}
.role{padding:13px 15px;display:grid;gap:4px;border-radius:13px;overflow-wrap:anywhere;align-content:start}
.role .line{display:flex;justify-content:space-between;gap:4px;align-items:baseline;flex-wrap:wrap}
.role b{font-size:16px;font-weight:620;letter-spacing:-.03em}
.role .score{color:var(--blue);font-size:14px;font-variant-numeric:tabular-nums}
.role .note{font-size:13px}
.role strong{font-size:12px;color:var(--muted);font-weight:550}
.role:hover,.role[aria-pressed=true]{border-color:#92b3ff;background:#f1f6ff}
#export{font-size:13px;height:34px;font-weight:600;color:var(--blue)}
#export:disabled{color:var(--muted)}
#filtered{margin:12px 0 0}
#question{scroll-margin-top:18px}
@media(max-width:1000px){#roles{grid-template-columns:1fr 1fr}}
@media(max-width:540px){
 #roles{gap:7px;padding-bottom:14px}.role{padding:10px 11px;gap:2px}.role .line{display:grid;gap:2px}.role b{font-size:15px}.role .score{font-size:14px}.role .note{display:none}
 .filters .btn{padding:3px 1px}
 #export{width:100%;height:auto;padding:8px 10px}
}
</style>
</head>
<body>
<header>
 <div class="wrap">
  <div class="brand"><svg viewBox="0 0 32 32" fill="#134ae8" aria-hidden="true"><path d="M13 0h6v6h-6zM6.5 6.5h6v6h-6zM19.5 6.5h6v6h-6zM0 13h6v6H0zM13 13h6v6h-6zM26 13h6v6h-6zM6.5 19.5h6v6h-6zM19.5 19.5h6v6h-6zM13 26h6v6h-6z"/></svg>Neural Automata</div>
  <nav class="headlinks"><a href="#explore">Explore answers</a><a class="cta" href="viewer/Language%20NCA%202.5.html">Try the reader ↗</a></nav>
 </div>
</header>
<main class="wrap">
 <section class="hero" aria-labelledby="title">
  <div>
   <div class="kicker">LANGUAGE NCA · FROZEN 2.5</div>
   <h1 id="title">Who heard what<span>?</span></h1>
   <p>If one person repeats another’s story, who spoke first? Who heard the claim? Did anyone believe it?</p>
   <p>Compare frozen 2.5 with 2.4 Main and two 2.5 controls. Select a category to see each reader’s answers and evidence.</p>
  </div>
  <div>
   <div class="card">
    <table aria-label="Correct turns by test set">
     <thead><tr><th>Reader</th><th>Panel</th><th>Stress</th><th>Overall</th></tr></thead>
     <tbody id="summary"></tbody>
    </table>
   </div>
   <div class="stats"><span id="total"></span><span>Correct answers with evidence</span></div>
  </div>
 </section>
 <div id="roles" role="group" aria-label="Accuracy with evidence by category across both sets"></div>
 <section id="explore" aria-labelledby="exploreTitle">
  <div class="studyTitle"><h2 id="exploreTitle">Explore the evidence</h2><button type="button" class="btn" id="export">Download filtered JSON</button></div>
  <div class="filters">
   <label>Test set<select id="panel"><option value="">Both sets</option><option value="panel">Panel</option><option value="stress">Stress</option></select></label>
   <label>Category<select id="category"><option value="">All categories</option></select></label>
   <label>Outcome<select id="filter"></select></label>
   <label>Find a case<input id="query" type="search" placeholder="Words or case ID" autocomplete="off"></label>
   <button type="button" class="btn" id="clear">Clear filters</button>
  </div>
  <div class="buttons" id="choices" role="group" aria-label="Paired comparison against 2.4 Main"></div>
  <div id="filtered" class="note"></div>
  <div class="nav">
   <div id="caseID"></div>
   <div class="counter">
    <button type="button" id="prev" class="btn" aria-label="Previous turn">←</button>
    <output id="count" aria-live="polite"></output>
    <button type="button" id="next" class="btn" aria-label="Next turn">→</button>
   </div>
  </div>
  <p id="empty" hidden>No turns match these filters. Try another category or clear the filters.</p>
  <article id="turn" class="card">
   <div class="passage">
    <p id="question"></p>
    <div id="text"></div>
    <div id="citation" aria-live="polite"></div>
    <label id="family" hidden>Questions on this passage within the filters<select id="sibling"></select></label>
   </div>
   <div class="answers">
    <h3>Compare answers</h3>
    <p class="note">Select an answer to highlight its cited sentences.</p>
    <div id="answers"></div>
   </div>
   <section class="timeline">
    <h3>What 2.5 recorded</h3>
    <p class="note">Arrows link a speaker to a listener or a claimed actor to a recipient. Select a record to inspect the wording. Hearing a claim is separate from accepting it.</p>
    <div id="facts"></div>
   </section>
  </article>
 </section>
 <footer>
  <p id="impact"></p>
  <p>Use “Control differences” to see where Lexical and Classifier returned different actions, values or citations, even if both received the same score. “Speech labels disagree” finds every question on a passage where they classified a phrase differently.</p>
  <p><b>Scoring.</b> A correct answer needs the expected action, all expected values and the right supporting sentences. “Wrong evidence” means the content matched but the citations did not. An expected “Unknown” means the passage leaves the question open.</p>
  <p><b>Controls.</b> Lexical and Classifier change how 2.5 interprets the wording of a speech act. Lexical uses word patterns. Classifier uses a trained model for this step. Both rely on programmed rules to assign roles. Frozen 2.5 combines predictions with word patterns and scope checks. The table measures each complete reader.</p>
  <p>These are synthetic English stories. Several questions can refer to the same passage. The results describe these examples and do not measure everyday conversation.</p>
 </footer>
</main>
<script id="data" type="application/json"><!--DATA--></script>
<script>
'use strict';
const byId=id=>document.getElementById(id);
const {rows}=JSON.parse(byId('data').textContent);
const models=['previous','current','rules','learned'];
const labels={gold:'Expected',previous:'2.4 Main',current:'Frozen 2.5',rules:'Lexical',learned:'Classifier'};
const roles={
 order:['Order','Who spoke first?'],
 speaker:['Speaker','Who made the claim?'],
 listener:['Listener','Who was told?'],
 heard:['Hearing','Who heard what?'],
 nested:['Nested report','Whose words were repeated?'],
 belief:['Belief','Who accepted the claim?'],
 doubt:['Doubt','Who questioned it?'],
 actual:['Actual event','What happened?']
};
const snapshot=a=>JSON.stringify([a.action,[...a.values].sort(),[...a.sentences].sort()]);
const tests=[
 ['', 'All questions',()=>true],
 ['fix','Fixed by 2.5',r=>!r.previous.correct&&r.current.correct],
 ['regress','Regressions',r=>r.previous.correct&&!r.current.correct],
 ['miss','Both versions wrong',r=>!r.previous.correct&&!r.current.correct],
 ['both','Both versions correct',r=>r.previous.correct&&r.current.correct],
 ['wrong','2.5 wrong',r=>!r.current.correct],
 ['evidence','2.5 wrong evidence only',r=>r.current.content&&!r.current.correct],
 ['unknown','Unknown expected',r=>r.gold.action==='UNKNOWN'],
 ['unsupported','2.5 answered an unknown',r=>r.gold.action==='UNKNOWN'&&r.current.action==='ANSWER'],
 ['abstain','2.5 missed a supported answer',r=>r.gold.action==='ANSWER'&&r.current.action!=='ANSWER'],
 ['shared','Multiple values expected',r=>r.gold.values.length>1],
 ['rules','2.5 correct, lexical wrong',r=>r.current.correct&&!r.rules.correct],
 ['control','Lexical correct, 2.5 wrong',r=>!r.current.correct&&r.rules.correct],
 ['learned','2.5 correct, classifier wrong',r=>r.current.correct&&!r.learned.correct],
 ['reverse','Classifier correct, 2.5 wrong',r=>!r.current.correct&&r.learned.correct],
 ['difference','Control differences',r=>snapshot(r.rules)!==snapshot(r.learned)],
 ['speech','Speech labels disagree',r=>(r.discourse.operators||[]).some(o=>o.lexical!==o.learned)],
 ['classifierGain','Classifier correct, lexical wrong',r=>r.learned.correct&&!r.rules.correct],
 ['lexicalGain','Lexical correct, classifier wrong',r=>r.rules.correct&&!r.learned.correct],
 ['new','2.4 Main wrong',r=>!r.previous.correct]
];
const filters=['panel','category','filter'];
const fmt=n=>n.toLocaleString('en-US');
const list=v=>Array.isArray(v)?v:v==null?[]:[v];
const human=s=>String(s??'').replace(/[_-]/g,' ');
const title=s=>human(s).replace(/^./,c=>c.toUpperCase());
const joined=v=>list(v).map(x=>typeof x==='object'?JSON.stringify(x):String(x)).join(', ');
const node=(tag,text='',className='')=>{
 const el=document.createElement(tag);
 if(className)el.className=className;
 el.textContent=text;
 return el;
};
const count=(items,predicate)=>items.reduce((n,r)=>n+Number(predicate(r)),0);
const categories=[...new Set(rows.map(r=>r.category))].sort();
const categoryName=k=>Object.hasOwn(roles,k)?roles[k][0]:title(k);
for(const key of categories)byId('category').add(new Option(categoryName(key),key));
const matching=key=>count(rows,tests.find(t=>t[0]===key)[2]);
byId('impact').append(node('b','Across both sets, '),'frozen 2.5 fixed '+fmt(matching('fix'))+' errors and introduced '+fmt(matching('regress'))+' compared with 2.4 Main. Classifier answered '+fmt(matching('classifierGain'))+' questions correctly that Lexical missed. Lexical answered '+fmt(matching('lexicalGain'))+' correctly that Classifier missed.');
const sets=['panel','stress'].map(name=>rows.filter(r=>r.set===name));
byId('total').append(node('b',fmt(rows.length)+' recorded turns'));
for(const key of models){
 const tr=node('tr');
 tr.dataset.model=key;
 const th=node('th',labels[key]);th.scope='row';
 tr.append(th);
 for(const group of [...sets,rows]){
  const td=node('td');
  if(group.length){
   const good=count(group,r=>r[key].correct),pct=100*good/group.length;
   const line=node('span');
   line.append(node('b',pct.toFixed(1)+'%'),node('i',good+'/'+group.length));
   const bar=node('div','','meter'),fill=node('div');
   fill.style.width=pct+'%';bar.append(fill);
   td.append(line,bar);
  }else td.textContent='Not run';
  tr.append(td);
 }
 byId('summary').append(tr);
}
const exact=(items,model)=>count(items,r=>r[model].correct);
for(const [key,[label,detail]] of Object.entries(roles)){
 const group=rows.filter(r=>r.category===key);
 const card=node('button','','card role');
 card.type='button';card.dataset.category=key;
 card.setAttribute('aria-pressed','false');
 card.disabled=!group.length;
 const line=node('span','','line');
 line.append(node('b',label),node('b',group.length?'2.5 · '+exact(group,'current')+'/'+group.length:'Not run','score'));
 card.append(line,node('span',detail,'note'));
 if(group.length)card.append(node('strong','2.4 Main · '+exact(group,'previous')+'/'+group.length));
 card.onclick=()=>{
  const previous=byId('category').value;
  byId('category').value=previous===key?'':key;
  byId('panel').value=byId('query').value='';
  apply('');
  byId('explore').scrollIntoView({block:'start'});
 };
 byId('roles').append(card);
}
let visible=[],index=0;
function selectEvidence(row,button,spans,caption){
 for(const btn of document.querySelectorAll('.choice'))btn.setAttribute('aria-pressed',String(btn===button));
 const text=byId('text'),characters=Array.from(row.text);
 text.replaceChildren();
 let offset=0;
 for(const [start,end] of spans.sort((a,b)=>a[0]-b[0])){
  if(start>offset)text.append(characters.slice(offset,start).join(''));
  if(end>offset)text.append(node('mark',characters.slice(Math.max(start,offset),end).join('')));
  offset=Math.max(offset,end);
 }
 text.append(characters.slice(offset).join(''));
 byId('citation').replaceChildren(node('strong',caption));
}
function answerButton(row,key){
 const a=row[key],expected=key==='gold',button=node('button','','choice answer');
 button.type='button';
 const heading=node('b',labels[key]);
 if(!expected)heading.append(node('span',a.correct?'Correct':a.content?'Wrong evidence':'Miss','tag '+(a.correct?'pass':'fail')));
 button.append(heading);
 const values=joined(a.values);
 const action=title(a.action.toLowerCase());
 const answer=values||action||'No value';
 const main=expected?answer:a.text||answer;
 button.append(node('strong',main));
 const ids=[...new Set(list(a.sentences).map(Number))];
 const evidence=ids.length?(ids.length===1?'Sentence ':'Sentences ')+ids.join(', '):'No sentence cited';
 const extras=[action,!expected&&values].filter(x=>x&&x!==main);
 button.append(node('span',[...extras,evidence].join(' · '),'detail'));
 const spans=row.sentences.filter(s=>ids.includes(Number(s.sentence))).map(s=>s.span);
 button.onclick=event=>{
  selectEvidence(row,button,spans,labels[key]+' · '+evidence);
  if(event.isTrusted&&byId('text').getBoundingClientRect().top<0)byId('question').scrollIntoView({block:'start'});
 };
 return button;
}
function recordButton(row,entry){
 const b=node('button','','choice fact'),s=entry.source;
 b.type='button';
 const words=node('span');
 const voice=t=>[joined(t.speakers)||'Unknown speaker',joined(t.listeners)].filter(Boolean).join(' → ');
 const relation=(actor,target)=>[joined(actor),joined(target)].filter(Boolean).join(' → ');
 const detail=t=>words.append(node('span',t,'detail'));
 const stance={believe:'Believes',doubt:'Doubts',reject:'Rejects',suspend:'Withholds judgment'};
 let caption,badge;
 if(entry.stance){
  const view=stance[entry.stance]||title(entry.stance);
  badge=entry.active?'Current':'Earlier';
  caption=joined(entry.holder)+' · '+view;
  words.append(node('b',caption));
  detail('Claim · '+relation(entry.actor,entry.target));
 }else{
  badge=Number.isInteger(entry.order)?'Turn '+entry.order:'Listener';
  caption=voice(entry);
  words.append(node('b',caption));
  if(entry.verb)detail('Speech · '+human(entry.verb));
  const d=entry.decision;
  if(d&&d.lexical!==d.learned)detail('Lexical · '+human(d.lexical)+' / Classifier · '+human(d.learned));
  for(const claim of entry.claims){
   for(const [index,layer] of claim.layers.entries()){
    detail('Report '+(index+1)+' · '+voice(layer)+(layer.verb?' · '+human(layer.verb):''));
   }
   const sign=claim.polarity==='negative'?'Negative · ':'';
   detail('Claim · '+sign+title(claim.status)+' · '+relation(claim.actors,claim.targets));
  }
 }
 b.append(node('span','S'+s.sentence,'small'),words,node('span',badge,'badge'));
 b.onclick=()=>{
  selectEvidence(row,b,[s.span],'Sentence '+s.sentence+' · '+badge+' · '+caption);
  if(entry.reason)byId('citation').append(String(entry.reason));
  const d=entry.decision;
  if(d?.learned&&d.lexical&&d.label){
   const score=Number.isFinite(d.score)?' ('+(d.score>.9995&&d.score<1?'>0.999':d.score.toFixed(3))+')':'';
   const words=d.input?'“'+d.input+'” · ':'';
   byId('citation').append(node('p',words+'Lexical · '+human(d.lexical)+' / Classifier · '+human(d.learned)+score+' / 2.5 used '+human(d.label),'operator'));
   if(score)byId('citation').append('The score applies only to the wording of this speech act.');
  }
  if(byId('text').getBoundingClientRect().top<0)byId('question').scrollIntoView({block:'start'});
 };
 return b;
}
function show(next){
 const n=visible.length;
 index=n?(next+n)%n:0;
 byId('turn').hidden=!n;
 byId('empty').hidden=!!n;
 byId('count').textContent=n?fmt(index+1)+' / '+fmt(n):'No matches';
 byId('next').disabled=byId('prev').disabled=n<2;
 if(!n){byId('caseID').textContent='';return}
 const row=visible[index];
 byId('caseID').textContent=[title(row.set),categoryName(row.category),row.id].filter(x=>x!==undefined&&x!=='').join(' · ');
 byId('question').textContent=row.question;
 const buttons=['gold',...models].map(key=>answerButton(row,key));
 byId('answers').replaceChildren(...buttons);
 const peers=[];
 visible.forEach((other,i)=>{if(other.set===row.set&&other.text===row.text)peers.push({other,i})});
 byId('family').hidden=peers.length<2;
 byId('sibling').replaceChildren(...peers.map(({other,i})=>new Option(other.question,String(i))));
 byId('sibling').value=String(index);
 const facts=[...row.discourse.turns,...row.discourse.stances].map(e=>recordButton(row,e));
 byId('facts').replaceChildren(...(facts.length?facts:[node('p','No speech or belief recorded.','note')]));
 buttons[0].click();
}
function apply(filter){
 const panel=byId('panel').value,category=byId('category').value;
 const query=byId('query').value.trim().toLowerCase();
 const scoped=rows.filter(r=>(!panel||r.set===panel)&&(!category||r.category===category)&&
  (!query||[r.id,r.question,r.text].some(t=>String(t).toLowerCase().includes(query))));
 const picker=byId('filter'),quick=byId('choices');
 picker.replaceChildren();quick.replaceChildren();
 for(const [value,label,predicate] of tests){
  const n=count(scoped,predicate),text=label+' ('+fmt(n)+')';
  picker.add(new Option(text,value));
  if(['fix','regress','miss','both','difference'].includes(value)){
   const button=node('button',text);
   button.type='button';button.disabled=!n;
   button.setAttribute('aria-pressed',String(filter===value));
   button.onclick=()=>apply(filter===value?'':value);
   quick.append(button);
  }
 }
 picker.value=filter;
 visible=scoped.filter(tests.find(t=>t[0]===filter)[2]);
 for(const item of byId('roles').children)item.setAttribute('aria-pressed',String(item.dataset.category===category));
 byId('export').disabled=!visible.length;
 byId('export').textContent='Download filtered JSON ('+fmt(visible.length)+')';
 byId('filtered').textContent=visible.length?'Correct with evidence · '+models.map(k=>labels[k]+' '+fmt(exact(visible,k))+'/'+fmt(visible.length)).join('  ·  '):'';
 show(0);
}
for(const id of filters)byId(id).onchange=()=>apply(byId('filter').value);
byId('query').oninput=()=>apply(byId('filter').value);
byId('clear').onclick=()=>{for(const id of [...filters,'query'])byId(id).value='';apply('')};
byId('next').onclick=()=>show(index+1);
document.addEventListener('keydown',event=>{
 if(event.altKey||event.ctrlKey||event.metaKey||event.target.closest('select,input,textarea'))return;
 if(visible.length>1&&['ArrowLeft','ArrowRight'].includes(event.key)){
  event.preventDefault();
  show(index+(event.key==='ArrowRight'?1:-1));
 }
});
byId('prev').onclick=()=>show(index-1);
byId('sibling').onchange=event=>show(Number(event.target.value));
// The export is exactly the subset selected by the filters and search field.
byId('export').onclick=()=>{
 if(!visible.length)return;
 const file=new Blob([JSON.stringify(visible,null,2),'\n'],{type:'application/json'});
 const link=node('a');
 const url=URL.createObjectURL(file);
 link.href=url;link.download='language-nca-2.5-traces-'+visible.length+'.json';
 document.body.append(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
};
const interesting=r=>r.discourse.turns.length>0&&r.gold.sentences.length&&r.current.correct;
let first=rows.findIndex(r=>interesting(r)&&!r.previous.correct);
if(first<0)first=rows.findIndex(interesting);
apply('');
if(first>0)show(first);
</script>
</body>
</html>
"""


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=ROOT / "results/comparison.jsonl.gz")
    parser.add_argument("--output", type=Path, default=ROOT / "study.html")
    options = parser.parse_args()
    build(options.source, options.output)
