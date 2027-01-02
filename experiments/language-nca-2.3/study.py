"""Pack recorded Language NCA 2.3 answers into an offline evidence explorer."""
import argparse
import gzip
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
READERS = ("preview", "current", "rules")


def load(path):
    """Validate evidence offsets before creating a shareable static file."""
    rows = []
    with gzip.open(path, "rt", encoding="utf8") as stream:
        for number, line in enumerate(stream, 1):
            row = json.loads(line)
            if row["set"] not in ("panel", "stress"):
                raise ValueError(f"Unexpected panel on line {number}")
            for key in READERS:
                if not isinstance(row[key]["correct"], bool):
                    raise ValueError(f"Missing correctness flag for {key} on line {number}")
            sources = [e["source"] for e in row["timeline"]]
            for source in row["sentences"] + sources:
                start, end = source["span"]
                if not 0 <= start <= end <= len(row["text"]):
                    raise ValueError(f"Invalid passage span on line {number}")
            rows.append(row)
    if not rows:
        raise ValueError("No recorded turns")
    return rows


def build(source=ROOT / "results/comparison.jsonl.gz", output=ROOT / "study.html"):
    rows = load(source)
    payload = json.dumps(rows, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    # Passage text must stay inert, even when it contains a closing script tag.
    payload = payload.replace("<", r"\u003c").replace("&", r"\u0026")
    output.write_text(PAGE.replace("<!--DATA-->", payload), encoding="utf8", newline="\n")
    print(output.name, len(rows), "turns", output.stat().st_size, "bytes")


PAGE = r"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>Did it happen? · Language NCA 2.3 study</title>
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
.hero p{max-width:46ch}
.card{border:1px solid var(--line);border-radius:17px;background:#fff;overflow:hidden}
table{width:100%;border-spacing:0;table-layout:fixed;text-align:left;font-size:14px;font-variant-numeric:tabular-nums}
th,td{padding:10px 13px;border-top:1px solid #e6ecf5;vertical-align:middle}
th{font-weight:600}
thead th{background:#f8faff;color:var(--muted);font-size:13px;border-top:none}
th:first-child{width:29%}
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
.filters{display:grid;grid-template-columns: .75fr 1.15fr 1.4fr auto;align-items:end;gap:14px;margin-bottom:12px}
label{font-size:13px;display:block;font-weight:600;color:var(--muted)}
select,.btn{display:block;border-radius:9px;border:1px solid #ccd8e8;background:white;font-size:14px;font-weight:500;height:40px;color:var(--ink)}
select{width:100%;margin-top:5px;padding:0 9px;text-overflow:ellipsis}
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
.fact{display:grid;align-items:center;grid-template-columns:32px 1fr minmax(72px,.5fr) 45px;gap:8px;border-radius:8px;padding:9px 10px;border:1px solid var(--line);font-size:13px;overflow-wrap:anywhere}
.fact .small{color:var(--blue)}
.fact .override{font-size:12px;line-height:1.35}
.fact .override em{display:block}
#impact{margin-top:10px}
.fact>span:last-child{text-align:right}
.fact em{font-style:normal;color:var(--muted)}
.fact .time{display:block;color:var(--muted);font-size:12px;margin-top:2px}
footer{margin:26px 0 38px;font-size:14px;max-width:95ch}
footer p+p{margin-top:8px}
@media(max-width:1000px){
.hero{grid-template-columns:.78fr 1.22fr;gap:3%}th,td{padding:8px 10px}td>span{display:grid}
}
@media(max-width:800px){
.hero{grid-template-columns:1fr;padding:25px 0;gap:16px}.hero p{max-width:64ch}
td>span{display:flex}.filters{grid-template-columns:1fr 1.15fr}.filters .btn{justify-self:stretch}
#turn{grid-template-columns:1fr;grid-template-rows:auto}.passage{border-right:0;border-bottom:1px solid var(--line)}.answers,.timeline{grid-column:1;grid-row:auto;border-right:0}
#caseID{font-size:12px}.nav{align-items:flex-start}.studyTitle{align-items:flex-start}
}
@media(max-width:540px){
body{font-size:15px}.headlinks a:first-child{display:none}.cta{padding:8px 10px;font-size:13px}.brand{font-size:16px;gap:7px}.brand svg{width:25px}
header .wrap{min-height:58px}h1{font-size:38px;margin-bottom:7px}.hero{padding:20px 0}
table{font-size:13px}thead th,td i{font-size:11px}th,td{padding:8px 5px}th:first-child{width:30%;padding-left:9px}td>span{display:grid}
.studyTitle{padding-top:16px}.filters{grid-template-columns:1fr 1fr;gap:8px}
.filters{grid-template-columns:1fr 1fr 46px;margin-bottom:9px}.filters label:nth-child(2){grid-column:2/-1}.filters label:nth-child(3){grid-column:1/3}.filters .btn{grid-column:3;grid-row:2;font-size:12px;padding:0 3px;line-height:1.25}
.buttons{gap:6px}.buttons button{font-size:12px;padding:6px 9px}.nav{margin-top:14px}.counter{width:100%;justify-content:space-between}
.fact{grid-template-columns:auto 1fr auto;gap:6px}.fact>span:nth-child(2){grid-row:1;grid-column:1/-1}
.fact .small{font-size:11px}.fact>span:nth-child(3){text-align:center}#question{font-size:19px}
}
</style>
</head>
<body>
<header>
 <div class="wrap">
  <div class="brand"><svg viewBox="0 0 32 32" fill="#134ae8" aria-hidden="true"><path d="M13 0h6v6h-6zM6.5 6.5h6v6h-6zM19.5 6.5h6v6h-6zM0 13h6v6H0zM13 13h6v6h-6zM26 13h6v6h-6zM6.5 19.5h6v6h-6zM19.5 19.5h6v6h-6zM13 26h6v6h-6z"/></svg>Neural Automata</div>
  <nav class="headlinks"><a href="#explore">Explore answers</a><a class="cta" href="viewer/Language%20NCA%202.3.html">Try the reader ↗</a></nav>
 </div>
</header>
<main class="wrap">
 <section class="hero" aria-labelledby="title">
  <div>
   <div class="kicker">LANGUAGE NCA 2.3</div>
   <h1 id="title">Did it happen<span>?</span></h1>
   <p>Offering to help someone is different from helping them. Compare how three readers handle plans, offers, completed events and earlier facts.</p>
  </div>
  <div>
   <div class="card">
    <table aria-label="Correct answers across the full study">
     <thead><tr><th>Reader</th><th>Panel</th><th>Stress</th><th>Overall</th></tr></thead>
     <tbody id="summary"></tbody>
    </table>
   </div>
   <div class="stats"><span id="total"></span><span>Correct / total synthetic turns</span></div>
  </div>
 </section>
 <section id="explore" aria-labelledby="exploreTitle">
  <div class="studyTitle"><h2 id="exploreTitle">Explore the evidence</h2><span class="note">Filters apply to the examples below.</span></div>
  <div class="filters">
   <label>Test set<select id="panel"><option value="">Both sets</option><option value="panel">Panel</option><option value="stress">Stress</option></select></label>
   <label>Category<select id="category"><option value="">All categories</option></select></label>
   <label>Outcome<select id="filter"></select></label>
   <button type="button" class="btn" id="clear">Clear filters</button>
  </div>
  <div class="buttons" id="choices" role="group" aria-label="Paired comparison against 2.2 Preview"></div>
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
    <div id="citation"></div>
   </div>
   <div class="answers">
    <h3>Compare answers</h3>
    <p class="note">Select an answer to highlight its cited sentences.</p>
    <div id="answers"></div>
   </div>
   <section class="timeline">
    <h3>How 2.3 interpreted the passage</h3>
    <p class="note">Select a record to see its source. Scores refer to the initial prediction, even when a scope check changes the status.</p>
    <div id="facts"></div>
   </section>
  </article>
 </section>
 <footer>
  <p id="impact"></p>
  <p><b>Reading the results.</b> A correct turn requires the expected action, values and supporting sentences. These are recorded answers to synthetic questions. Several questions can share one passage. Scores describe this test and do not establish performance in open conversation.</p>
  <p>Each comparison uses the same question and passage. A fix means 2.2 Preview missed the question and 2.3 answered it correctly. A regression is the reverse. The rules-only reader provides a comparison for the status decision.</p>
 </footer>
</main>
<script id="data" type="application/json"><!--DATA--></script>
<script>
'use strict';
const byId=id=>document.getElementById(id);
const rows=JSON.parse(byId('data').textContent);
const labels={gold:'Expected',preview:'2.2 Preview',current:'2.3',rules:'Rules only',raw:'2.3 before scope checks'};
const tests=[
 ['', 'All turns',()=>true],
 ['fix','Fixed in 2.3',r=>!r.preview.correct&&r.current.correct],
 ['regress','Regressions in 2.3',r=>r.preview.correct&&!r.current.correct],
 ['miss','Both versions wrong',r=>!r.preview.correct&&!r.current.correct],
 ['both','Both versions correct',r=>r.preview.correct&&r.current.correct],
 ['wrong','2.3 wrong',r=>!r.current.correct],
 ['evidence','2.3 cited the wrong evidence',r=>r.current.content&&!r.current.correct],
 ['old','2.2 Preview wrong',r=>!r.preview.correct],
 ['rulemiss','Rules only wrong',r=>!r.rules.correct],
 ['learned','2.3 correct, rules wrong',r=>r.current.correct&&!r.rules.correct],
 ['control','Rules correct, 2.3 wrong',r=>!r.current.correct&&r.rules.correct]
];
const guarded=r=>r.timeline.some(t=>t.guard);
if(rows.every(r=>r.raw))tests.push(
 ['scope','Status changed by a scope check',guarded],
 ['gain','Fixed by scope checks',r=>!r.raw.correct&&r.current.correct],
 ['loss','Missed after scope checks',r=>r.raw.correct&&!r.current.correct]
);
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
for(const key of categories)byId('category').add(new Option(title(key),key));
const matching=key=>count(rows,tests.find(t=>t[0]===key)[2]);
byId('impact').append(node('b','Across both sets, '),'2.3 answered '+matching('learned')+' turns correctly that the rules-only reader missed. The rules-only reader answered '+matching('control')+' correctly that 2.3 missed.');
const sets=['panel','stress'].map(name=>rows.filter(r=>r.set===name));
byId('total').append(node('b',fmt(rows.length)+' recorded turns'));
for(const key of ['preview','current','rules']){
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
  }else td.textContent='—';
  tr.append(td);
 }
 byId('summary').append(tr);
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
 const words=node('span',entry.subject+' ');
 words.append(node('em','→ '+human(entry.relation)+' →'),document.createTextNode(' '+joined(entry.value)));
 if(entry.time)words.append(node('span','Time · '+entry.time,'time'));
 const score=Number.isFinite(entry.score)?entry.score.toFixed(3):'—';
 const label=node('span',title(entry.status));
 if(entry.guard){
  label.className='override';
  label.prepend(node('em',title(entry.predicted)+' →'));
 }
 b.append(node('span','S'+s.sentence,'small'),words,label,node('span',score,'small'));
 b.onclick=()=>{
  const prediction='Sentence '+s.sentence+' · '+title(entry.predicted||entry.status)+' · '+score;
  selectEvidence(row,b,[s.span],prediction);
  if(entry.reason)byId('citation').append(' '+entry.reason);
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
 byId('caseID').textContent=[title(row.set),title(row.category),row.id].filter(x=>x!==undefined&&x!=='').join(' · ');
 byId('question').textContent=row.question;
 const buttons=['gold','preview','current','rules'].map(key=>answerButton(row,key));
 if(guarded(row)&&row.raw)buttons.push(answerButton(row,'raw'));
 byId('answers').replaceChildren(...buttons);
 const facts=row.timeline.map(e=>recordButton(row,e));
 byId('facts').replaceChildren(...(facts.length?facts:[node('p','No records extracted.','note')]));
 buttons[0].click();
}
function apply(filter){
 const panel=byId('panel').value,category=byId('category').value;
 const scoped=rows.filter(r=>(!panel||r.set===panel)&&(!category||r.category===category));
 const picker=byId('filter'),quick=byId('choices');
 picker.replaceChildren();quick.replaceChildren();
 for(const [value,label,predicate] of tests){
  const n=count(scoped,predicate),text=label+' ('+fmt(n)+')';
  picker.add(new Option(text,value));
  if(['fix','regress','miss','both'].includes(value)){
   const button=node('button',text);
   button.type='button';button.disabled=!n;
   button.setAttribute('aria-pressed',String(filter===value));
   button.onclick=()=>apply(filter===value?'':value);
   quick.append(button);
  }
 }
 picker.value=filter;
 visible=scoped.filter(tests.find(t=>t[0]===filter)[2]);
 show(0);
}
for(const id of filters)byId(id).onchange=()=>apply(byId('filter').value);
byId('clear').onclick=()=>{for(const id of filters)byId(id).value='';apply('')};
byId('next').onclick=()=>show(index+1);
document.addEventListener('keydown',event=>{
 if(event.altKey||event.ctrlKey||event.metaKey||event.target.closest('select,input,textarea'))return;
 if(visible.length>1&&['ArrowLeft','ArrowRight'].includes(event.key)){
  event.preventDefault();
  show(index+(event.key==='ArrowRight'?1:-1));
 }
});
byId('prev').onclick=()=>show(index-1);
// Start with a contrast that shows an actual change and a traceable source.
const first=rows.findIndex(r=>!r.preview.correct&&r.current.correct&&r.gold.sentences?.length&&r.timeline.length);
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
