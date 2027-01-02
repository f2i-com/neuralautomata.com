"""Build an offline comparison of the five 2.6 character-reading conditions."""
import argparse
import base64
import gzip
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT/'results/comparison.jsonl.gz'
OUTPUT = ROOT/'study.html'
VERSIONS = ('previous', 'literal', 'names', 'rules', 'current')


def payload(source):
    rows = []
    with gzip.open(source, 'rt', encoding='utf8') as stream:
        for number, line in enumerate(stream, 1):
            row = json.loads(line)
            if row['set'] not in ('panel', 'stress', 'previous'):
                raise ValueError(f'Unknown set on row {number}')
            original = row['text'].encode('utf-16-le')

            def extract(p):
                start, end = p['start'], p['end']
                if not 0 <= start < end <= len(original)//2:
                    raise ValueError(f'Invalid source offsets on row {number}')
                if not 1 <= p['chapter'] <= row['limit']:
                    raise ValueError(f'Evidence beyond the reading limit on row {number}')
                return original[2*start:2*end].decode('utf-16-le')

            for key in VERSIONS:
                a = row[key]
                if not all(isinstance(a[k], bool) for k in ('correct', 'content')):
                    raise ValueError(f'Missing scores on row {number}')
                if a['correct'] and not a['content']:
                    raise ValueError(f'Inconsistent scores on row {number}')
                if sorted(extract(p) for p in a['evidence']) != sorted(a['quotes']):
                    raise ValueError(f'Source mismatch on row {number} for {key}')
            cast = row['characters']
            for person in cast['people']:
                for m in person['mentions']:
                    extract(m['source'])
            for m in cast['unresolved']:
                extract(m['source'])
            rows.append(row)
    if not rows:
        raise ValueError('Empty comparison')
    return json.dumps({'rows':rows}, ensure_ascii=False, separators=(',', ':'), allow_nan=False).replace('<', r'\u003c').replace('&', r'\u0026')


PAGE = r"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Following a character · Language NCA 2.6 study</title>
<style>
@font-face{font-family:Geist;src:url(data:font/woff2;base64,FONT_DATA);font-weight:100 900}
:root{--ink:#14213b;--sub:#526482;--blue:#144fea;--pale:#edf3ff;--rule:#d7dfed;--green:#086952;--clay:#9c4407;--paper:#f6f8fc}
*{box-sizing:border-box;min-width:0}
body{margin:0;color:var(--ink);background:var(--paper);font:440 15px/1.5 Geist,system-ui,sans-serif;letter-spacing:-.01em}
h1,h2,h3,p,figure{margin:0}h1,h2,h3,button,pre,q,b,strong,p,code,small,a{overflow-wrap:anywhere}h1,h2,h3,strong,b{font-weight:625}
h1{font-size:clamp(34px,4vw,53px);letter-spacing:-.058em;line-height:1.08}
h2{font-size:clamp(22px,2vw,29px);letter-spacing:-.038em;line-height:1.22;margin:12px 0 10px}
h3{font-size:16px;letter-spacing:-.025em;margin:20px 0 7px}
p,small,label,summary{color:var(--sub)}small,.small,label,summary,code{font-size:13px}code{font:12px/1.5 Consolas,monospace;color:var(--sub)}
button,input,select{border:1px solid #c7d3e6;border-radius:8px;font:inherit;color:inherit;letter-spacing:inherit;background:#fff;padding:9px 13px}
input,select{display:block;width:100%;margin-top:4px;height:41px;font-size:14px;color:var(--ink)}
button,select,summary{cursor:pointer}button{font-size:14px;font-weight:540;line-height:1.4}button:disabled{opacity:.4;cursor:default}
a{color:var(--blue);text-underline-offset:4px;font-size:14px}button:enabled:hover,summary:hover{background:var(--pale);color:var(--blue)}
:focus-visible{outline:3px solid var(--blue);outline-offset:2px}
[hidden]{display:none!important}.wrap{width:min(94%,1330px);margin-inline:auto}.row,.group,.brand,header .wrap{display:flex;align-items:center;gap:10px}
.row,header .wrap{justify-content:space-between}.group,.row{flex-wrap:wrap}header{background:white;border-bottom:1px solid var(--rule)}
header .wrap{min-height:62px}header a{text-decoration:none;font-weight:580}.brand{font-size:17px;letter-spacing:-.038em;font-weight:650}.brand svg{width:29px;flex:none}.brand span{font-size:14px;font-weight:490;color:var(--blue);letter-spacing:-.018em}
.intro{padding:28px 0 12px}.intro p{max-width:86ch;margin-top:8px;font-size:16px}.intro h1 span{color:var(--blue)}
#sets{border-bottom:1px solid var(--rule);display:flex;gap:22px;flex-wrap:wrap}#sets button{background:none;padding:10px 0;border:0;border-bottom:3px solid transparent;border-radius:0;color:var(--sub);font-size:15px}
#sets button[aria-pressed=true]{color:var(--blue);border-color:var(--blue)}
#sets small{margin-left:7px;font-weight:480}#note{margin:11px 0 15px;max-width:112ch;font-size:14px}
.controls{display:grid;grid-template-columns:1.8fr 1fr 1.25fr auto auto;gap:10px;align-items:end}
.controls label{font-weight:560}.controls button{height:41px}.secondary{color:var(--blue)}
#scores{display:grid;grid-template-columns:1.15fr repeat(4,1fr);gap:12px;margin-top:15px}.metric{background:white;border:1px solid var(--rule);border-radius:12px;text-align:left;padding:13px 15px;display:grid;gap:5px}
.metric em{font-style:normal;font-size:13px;font-weight:510}.metric b{font-size:27px;letter-spacing:-.04em}.metric b small{font-size:14px;font-weight:500;letter-spacing:-.02em}
.metric[aria-pressed=true],.metric[aria-pressed=true]:enabled:hover{background:#172b53;color:white;border-color:#172b53}.metric[aria-pressed=true] small{color:#c9dcff}
.track{display:block;width:100%;height:5px;background:#e6ebf5;border-radius:4px}.track i{height:100%;display:block;background:#5778d5;border-radius:4px}
.metric[aria-pressed=true] .track{background:#495c85}.metric[aria-pressed=true] i{background:#95d6ff}
#measure{font-size:13px;margin-top:10px}.layout{margin-top:13px;display:grid;grid-template-columns:29% 1fr;gap:16px;align-items:start}
aside,article{border:1px solid var(--rule);border-radius:14px;background:white}aside{position:sticky;top:12px;overflow:hidden}
aside>.row{padding:11px 14px;border-bottom:1px solid var(--rule)}#items{max-height:min(73vh,840px);overflow:auto;padding:3px;scrollbar-gutter:stable}
#items button{border:0;border-bottom:1px solid #e5ebf5;border-radius:0;width:100%;text-align:left;display:block;padding:12px 13px;line-height:1.4}#items button:focus-visible{outline-offset:-3px}
#items button[aria-current=true]{color:#103795;background:var(--pale);box-shadow:inset 3px 0 var(--blue)}
#items .row{font-weight:480;gap:6px;margin-bottom:6px}#items p{padding:12px}
.tag{display:inline-block;font-size:12px;line-height:1.4;font-weight:620;border-radius:6px;color:var(--sub);background:#edf2fa;padding:3px 7px}
.good{background:#ddf7ee;color:var(--green)}.bad{background:#fff0df;color:var(--clay)}.partial{background:#f2eeff;color:#6942a9}
article{padding:clamp(14px,2vw,26px);scroll-margin-top:10px}article:focus{outline:none}.arrows{display:flex;gap:6px}.arrows button,.chips button{font-size:13px;padding:6px 9px}
.chips{display:flex;flex-wrap:wrap;gap:6px}.chips button[aria-pressed=true]{color:#12398f;background:#e5efff;border-color:#83a5ee}
.reference{padding:11px 15px;background:#fbf9f1;border-radius:9px;border:1px solid #ece5d5;margin-top:14px}.reference summary{margin-top:5px}
q{display:block;font:17px/1.45 Georgia,serif;padding:7px 0 3px}.proof q{font-size:16px}
#compare{border:1px solid var(--rule);border-radius:10px;overflow:hidden}
#compare button{border:0;border-bottom:1px solid var(--rule);border-radius:0;width:100%;padding:10px 12px;display:grid;grid-template-columns:135px 1fr auto;align-items:center;text-align:left;gap:9px}
#compare button:last-child{border-bottom:0}#compare button:focus-visible{outline-offset:-3px}#compare button[aria-pressed=true]{box-shadow:inset 3px 0 var(--blue);background:var(--pale)}
#compare button>span:nth-child(2){font-weight:450}.variant{border-bottom:1px solid var(--rule);padding:10px 0 14px}.variant p{font-size:14px}
#excerpt{padding:15px 16px;background:#fbfcff;border:1px solid var(--rule);border-radius:10px}
#story{font:17px/1.53 Georgia,serif;white-space:pre-line;overflow-wrap:anywhere}
mark{color:var(--ink);background:#d9e7ff;border-bottom:2px solid #6086d9;padding:1px 0}
mark.person{background:#cbf2e3;border-color:#30886d}mark.unsure{background:#ffedca;border-color:#c87f36}
.subhead{display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:18px;margin-bottom:8px}.subhead h3{margin:0}
#chosen{margin-top:9px}#chosen li{margin:5px 0}ul{padding:0;margin:4px 0;list-style:none}
.source{display:block;width:100%;text-align:left;margin-top:7px;border:1px solid var(--rule);font-weight:450}
.source code{display:block;margin-top:3px}.source[aria-pressed=true]{background:#f0f5ff;border-color:#8cabed}
.chips .unresolved{color:var(--clay)}.chips button.unresolved[aria-pressed=true]{color:#853403;background:#fff0db;border-color:#de9a55}
.hint{font-size:13px;margin:8px 0}footer{margin:25px 0 35px;padding-top:14px;border-top:1px solid var(--rule);font-size:14px}footer p{margin-top:6px}
summary{font-weight:540;padding:4px 0}.skip{position:absolute;left:-9999px}.skip:focus{left:8px;top:10px;background:white;padding:8px;z-index:2}
@media(max-width:1020px){.layout{grid-template-columns:31% 1fr}.controls{grid-template-columns:1.45fr 1fr 1fr auto}.controls #export{grid-row:2;grid-column:1/-1;justify-self:end;height:auto;padding:5px 12px}
#scores{gap:7px}.metric{padding:11px 12px}.metric b{font-size:23px}.metric .row{gap:2px}.metric em{font-size:12px}}
@media(max-width:800px){.layout{grid-template-columns:1fr}aside{position:static}#items{max-height:190px}.controls{grid-template-columns:1fr 1fr auto}
.controls label:first-child{grid-column:1/-1}.controls #export{grid-column:1/-1;grid-row:auto;justify-self:end}.wrap{width:92%}.brand span{display:none}
#scores{grid-template-columns:repeat(4,1fr)}.metric:first-child{grid-column:1/-1;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap}.metric:first-child .row{gap:16px}
#sets{gap:0 16px}.metric{padding:10px}.metric b{font-size:21px}#compare button{grid-template-columns:120px 1fr auto}}
@media(max-width:530px){.intro p{font-size:15px}.intro{padding-top:22px}.brand{font-size:15px;gap:6px}header a{font-size:13px}
#sets{gap:0 15px}#sets button{font-size:14px}#sets small{margin-left:4px}#scores{grid-template-columns:1fr 1fr}
.controls{grid-template-columns:1fr 1fr}.controls #export{width:100%;height:41px}.controls label:nth-child(3){grid-column:auto}
.row{gap:6px}.metric .row{gap:8px}#compare button{grid-template-columns:1fr auto;gap:4px}
#compare button>span:nth-child(2){grid-column:1/-1;grid-row:2}article .arrows{margin-top:3px}.metric .track{height:4px}
#story{font-size:16px}#excerpt{padding:12px}.chips button,.arrows button{font-size:12px}#items{max-height:170px}}
</style>
</head>
<body>
<a class="skip" href="#detail">Skip to question</a>
<header><div class="wrap"><div class="brand"><svg viewBox="0 0 32 32" fill="#164ef1" aria-hidden="true"><path d="M13 0h6v6h-6zM6.5 6.5h6v6h-6zM19.5 6.5h6v6h-6zM0 13h6v6H0zM13 13h6v6h-6zM26 13h6v6h-6zM6.5 19.5h6v6h-6zM19.5 19.5h6v6h-6zM13 26h6v6h-6z"/></svg>Neural Automata <span>Language NCA 2.6</span></div>
<a href="book/Language%20NCA%202.6.html">Open reader ↗</a></div></header>
<main class="wrap">
<div class="intro"><h1>Following a character<span>.</span></h1>
<p>When a story switches from a full name to a nickname, title or pronoun, does the reader still know who did what?</p>
<p><b>Frozen study.</b> The traces below use the first reader. After inspecting errors, the revised app recovered 22 more exact answers on the main set (254/320) and five on stress (58/128). These are development replays. <a href="results/revised.json">Inspect changes</a></p></div>
<nav id="sets" aria-label="Question sets"></nav>
<p id="note"></p>
<div class="controls">
<label>Find a question or character<input type="search" id="query" placeholder="Search this set"></label>
<label>Question type<select id="category"></select></label>
<label>Outcome<select id="outcome">
<option value="">All outcomes</option><option value="exact">2.6 exact matches</option><option value="wrong">2.6 misses</option>
<option value="proof">2.6 evidence misses</option><option value="gain">2.6 gains over 2.5</option><option value="loss">2.6 losses to 2.5</option>
<option value="ruleGain">Gate gains over rules</option><option value="ruleLoss">Gate losses to rules</option><option value="change">Gate and rules differ</option>
<option value="alias">Nickname links</option><option value="title">Title links</option><option value="linked">Linked pronouns</option>
<option value="uncertain">Unresolved references</option><option value="ambiguity">Unresolved pronouns</option><option value="clarify">2.6 clarification</option><option value="false">Unexpected answers</option>
</select></label>
<button id="reset">Clear filters</button><button id="export" class="secondary">Export JSON ↓</button>
</div>
<div id="scores" aria-label="Exact answers with evidence"></div>
<p id="measure" aria-live="polite"></p>
<div class="layout">
<aside aria-label="Questions"><div class="row"><strong>Questions</strong><small id="count" role="status"></small></div><div id="items"></div></aside>
<article id="detail" tabindex="-1" aria-label="Question details"></article>
</div>
<footer><strong>How to read the comparison</strong>
<p>An exact answer matches the expected action, the complete set of values and the supporting quotes. A purple label means the action and values matched but the evidence differed. An unanswered question can be correct when the story lacks support or the question needs clarification.</p>
<p>Only the final 2.6 condition uses the new neural pronoun gate. The conditions share other parts of the reader. A classifier score describes the pronoun decision. It cannot tell you whether the whole answer is correct. The stories are synthetic. Nearby variants can contain closely related wording, so the questions are not independent observations.</p>
<p>Source offsets count UTF-16 units, starting at zero and excluding the end position. Mention buttons show the recorded source sentence offsets. The story highlights an exact form where possible. The export includes complete records, including later chapters, for all matching questions.</p>
</footer>
</main>
<script id="data" type="application/json">PAYLOAD</script>
<script>
'use strict';
const byId=id=>document.getElementById(id);
const {rows}=JSON.parse(byId('data').textContent);
const sets={
 panel:['Main panel','The main panel uses new stories. Only the chapters available at each turn can support an answer.'],
 stress:['Stress test','Harder examples use fresh stories. Keep their scores separate from the main panel.'],
 previous:['Earlier stories','These stories were already visible in the 2.5 study. Readers receive every chapter, as in the corrected 2.5 comparison.']
};
const variants={
 current:['2.6 · Full reader','Names, titles, aliases and pronouns with the trained gate and shared safeguards.'],
 rules:['Pronoun rules','The same identity reader uses role rules for pronouns.'],
 names:['Names & titles','Titles and aliases can link mentions. Pronouns are disabled.'],
 literal:['Literal names','No alias resolution or pronoun links.'],
 previous:['2.5 · Baseline','The earlier reader uses its own interpretation and evidence selection.']
};
const keys=Object.keys(variants);
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const plain=s=>String(s||'').normalize('NFC').toLowerCase();
const words=s=>String(s||'').replaceAll('_',' ').replaceAll('-',' ');
const human=s=>words(s).replace(/^./,c=>c.toUpperCase());
const list=xs=>(xs||[]).join(', ');
const tag=a=>a.correct?'<span class="tag good">Exact</span>':a.content?'<span class="tag partial">Evidence miss</span>':'<span class="tag bad">Miss</span>';
const verdict=a=>esc(a.action)+(a.values?.length?' · '+esc(list(a.values)):'');
const locationOf=p=>'<code>Ch. '+esc(p.chapter)+' · ¶ '+esc(p.paragraph)+' · ['+esc(p.start)+', '+esc(p.end)+')</code>';
const signatures=a=>JSON.stringify([a.action,[...a.values].sort(),[...a.quotes].sort()]);
const tests={
 exact:r=>r.current.correct, wrong:r=>!r.current.correct, proof:r=>r.current.content&&!r.current.correct,
 gain:r=>r.current.correct&&!r.previous.correct, loss:r=>!r.current.correct&&r.previous.correct,
 ruleGain:r=>r.current.correct&&!r.rules.correct, ruleLoss:r=>!r.current.correct&&r.rules.correct,
 change:r=>signatures(r.current)!==signatures(r.rules), uncertain:r=>r.characters.unresolved.length,
 alias:r=>r.characters.people.some(p=>p.aliases?.length),
 title:r=>r.characters.people.some(p=>p.titles?.length),
 linked:r=>r.characters.people.some(p=>p.mentions.some(m=>m.kind==='pronoun')),
 ambiguity:r=>r.characters.unresolved.some(m=>m.kind==='pronoun'),
 clarify:r=>r.current.action==='CLARIFY',false:r=>r.current.action==='ANSWER'&&r.gold.action!=='ANSWER'
};
const searchable=rows.map(r=>plain([r.id,r.family,r.text.slice(0,visibleEnd(r)),r.question,r.category,...r.gold.values,...keys.flatMap(k=>r[k].values)].join(' ')));
const indexes=rows.map((_,i)=>i);
let set='panel',all=[],shown=[],selected=-1,version='current';
const item=i=>rows[i];
function applySet(key){
 set=key;
 all=indexes.filter(i=>item(i).set===key);
 byId('sets').innerHTML=Object.entries(sets).filter(([k])=>rows.some(r=>r.set===k)).map(([k,[label]])=>
  '<button value="'+k+'" aria-pressed="'+(k===set)+'">'+label+'<small>'+rows.filter(r=>r.set===k).length+'</small></button>').join('');
 const differences=all.filter(i=>tests.change(item(i))).length;
 const pronouns=all.filter(i=>tests.linked(item(i))).length;
 byId('note').textContent=sets[key][1]+' The full reader linked pronouns in '+pronouns+' questions. The gate and rules differed on the answer or evidence in '+differences+'.';
 for(const opt of byId('outcome').options){
  if(!opt.value)continue;
  opt.dataset.label??=opt.textContent;
  opt.textContent=opt.dataset.label+' · '+all.filter(i=>tests[opt.value](item(i))).length;
 }
 byId('query').value=byId('outcome').value='';
 const categories=[...new Set(all.map(i=>item(i).category))].sort();
 byId('category').innerHTML='<option value="">All types</option>'+categories.map(c=>'<option value="'+esc(c)+'">'+esc(human(c))+'</option>').join('');
 selected=-1;version='current';
 filter();
}
function filter(){
 const category=byId('category').value,phrase=plain(byId('query').value).trim(),test=tests[byId('outcome').value];
 shown=all.filter(i=>(!phrase||searchable[i].includes(phrase))&&(!category||category===item(i).category)&&(!test||test(item(i))));
 if(!shown.includes(selected))selected=shown[0]??-1;
 byId('count').textContent=shown.length+' / '+all.length;
 byId('export').disabled=!shown.length;
 drawScore();
 byId('items').innerHTML=shown.map(i=>{
  const r=item(i);
  return '<button value="'+i+'" aria-current="'+(i===selected)+'"><span class="row"><small>'+esc(r.id)+' · '+esc(human(r.category))+'</small>'+tag(r[version])+'</span>'+esc(r.question)+'</button>';
 }).join('')||'<p>No questions match. Clear the filters to try again.</p>';
 byId('items').scrollTop=0;
 select(selected,false);
}
function drawScore(){
 const count=(key)=>shown.filter(i=>item(i)[key].correct).length;
 byId('scores').innerHTML=keys.map(k=>{
  const right=count(k);
  return '<button class="metric" value="'+k+'" aria-pressed="'+(k===version)+'" title="'+esc(variants[k][1])+'"><span>'+variants[k][0]+'</span><span class="row"><b>'+right+' <small>/ '+shown.length+'</small></b><em>'+(shown.length?(100*right/shown.length).toFixed(1)+'%':'—')+'</em></span><span class="track"><i></i></span></button>';
 }).join('');
 for(const b of byId('scores').children)b.querySelector('i').style.width=(shown.length?100*count(b.value)/shown.length:0)+'%';
 const exact=count('current'),answers=shown.filter(i=>item(i).current.content).length;
 const gains=shown.filter(i=>tests.gain(item(i))).length,losses=shown.filter(i=>tests.loss(item(i))).length;
 byId('measure').textContent='Exact answers with evidence. Full 2.6 matched '+answers+' answers and '+exact+' complete proofs. Compared with 2.5 · '+gains+' gained · '+losses+' lost. Select a reader to inspect its answers.';
}
function choose(k){
 version=k;
 for(const b of byId('scores').children)b.setAttribute('aria-pressed',b.value===k);
 for(const b of byId('items').querySelectorAll('button'))b.querySelector('.tag').outerHTML=tag(item(+b.value)[k]);
 if(selected>=0)showReader();
}
function select(i,move){
 selected=i;
 const r=item(i),target=byId('detail');
 if(!r){
  target.innerHTML='<h2>No question selected</h2><p>Try another search or choose a different set.</p>';return;
 }
 for(const b of byId('items').querySelectorAll('button'))if((+b.value===i)!==(b.getAttribute('aria-current')==='true'))b.setAttribute('aria-current',+b.value===i);
 const pos=shown.indexOf(i),q=r.gold;
 const others=shown.filter(j=>item(j).family===r.family&&item(j).question===r.question);
 const chips=others.length>1?'<div class="chips"><small>Same question</small>'+others.map(j=>'<button data-question="'+j+'" aria-pressed="'+(i===j)+'">'+esc(item(j).id)+'</button>').join('')+'</div>':'';
 target.innerHTML='<div class="row"><small>'+esc(r.id)+' · '+esc(human(r.category))+' · Through chapter '+esc(r.limit)+'</small><div class="arrows"><button data-step="-1" '+(pos<=0?'disabled':'')+'>← Back</button><button data-step="1" '+(pos===shown.length-1?'disabled':'')+'>Next →</button></div></div>'+
 '<h2>'+esc(r.question)+'</h2>'+chips+
 '<div class="reference"><small>Expected</small><br><strong>'+verdict(q)+'</strong>'+(q.quotes.length?'<details><summary>Required evidence ('+q.quotes.length+')</summary>'+q.quotes.map(t=>'<q>'+esc(t)+'</q>').join('')+'</details>':'')+'</div>'+
 '<h3>Compare answers</h3><div id="compare"></div><section class="variant" id="response"></section>'+
 '<div class="subhead"><h3>Trace a character</h3><small>Full 2.6 reader</small></div><div id="characters" class="chips"></div>'+
 '<div class="subhead"><h3 id="sourceTitle">Story</h3><small id="sourceLabel"></small></div>'+
 '<div id="excerpt"><div id="story"></div></div><div id="chosen"></div>';
 showReader();
 const list=byId('items'),active=list.querySelector('[aria-current=true]');
 if(active){
  const box=list.getBoundingClientRect(),rect=active.getBoundingClientRect();
  if(rect.top<box.top||rect.bottom>box.bottom)list.scrollTop+=rect.top-box.top-8;
 }
 if(move){target.focus({preventScroll:true});target.scrollIntoView({block:'start'})}
}
function showReader(){
 const r=item(selected),a=r[version];
 byId('compare').innerHTML=keys.map(k=>'<button data-version="'+k+'" aria-pressed="'+(k===version)+'"><b>'+variants[k][0]+'</b><span>'+verdict(r[k])+'</span>'+tag(r[k])+'</button>').join('');
 byId('response').innerHTML='<p>'+esc(variants[version][1])+'</p><strong>'+esc(a.text)+'</strong>';
 const {people,unresolved}=r.characters;
 byId('characters').innerHTML='<button data-entity="proof">Answer evidence ('+a.evidence.length+')</button>'+
  people.map((p,i)=>'<button data-entity="'+i+'">'+esc(p.name)+' · '+p.mentions.length+'</button>').join('')+
  (unresolved.length?'<button class="unresolved" data-entity="uncertain">Unresolved · '+unresolved.length+'</button>':'');
 trace('proof');
}
// The viewer displays only chapters available for this question when traditional headings are present.
function visibleEnd(r){
 const headings=[...r.text.matchAll(/^(?:chapter|section|part)\s+(?:\d+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten)\b.*$/gim)];
 return headings[r.limit]?.index??r.text.length;
}
function renderSource(r,sources,cls){
 const end=visibleEnd(r),text=r.text.slice(0,end);
 const spans=sources.filter(p=>p&&p.start<p.end&&p.end<=end).sort((a,b)=>a.start-b.start||b.end-a.end);
 const disjoint=[];
 for(const p of spans){
  const last=disjoint.at(-1);
  if(last&&p.start<last.end)last.end=Math.max(last.end,p.end);else disjoint.push({...p});
 }
 let last=0,body='';
 for(const p of disjoint){body+=esc(text.slice(last,p.start))+'<mark class="'+cls+'">'+esc(text.slice(p.start,p.end))+'</mark>';last=p.end}
 byId('story').innerHTML=body+esc(text.slice(last));
 byId('sourceLabel').textContent=end<r.text.length?'Later chapters hidden':'Through chapter '+r.limit;
}
// Mentions carry a sentence-level source. Emphasise the surface form only
// when the sentence licenses a single unambiguous character range.
function locate(text,m){
 const src=m.source,body=text.slice(src.start,src.end);
 const pattern=String(m.form||'').replace(/[.*+?^$(){}|[\]\\]/g,'\\$&');
 if(!pattern)return src;
 const hits=[...body.matchAll(new RegExp('(?<![\\p{L}\\p{M}\\d])'+pattern+'(?![\\p{L}\\p{M}\\d])','giu'))];
 if(hits.length!==1)return src;
 const start=src.start+hits[0].index;
 return {start,end:start+hits[0][0].length};
}
function trace(id,focus=-1){
 const r=item(selected),a=r[version],cast=r.characters;
 const person=cast.people[+id],uncertain=id==='uncertain',proof=id==='proof';
 const mentions=uncertain?cast.unresolved:person?.mentions||[];
 const spans=proof?a.evidence:mentions.map(m=>m.source);
 const cls=uncertain?'unsure':proof?'':'person';
 for(const b of byId('characters').children)b.setAttribute('aria-pressed',b.dataset.entity===id);
 const label=proof?variants[version][0]+' evidence':uncertain?'Unresolved references':person.name;
 byId('sourceTitle').textContent=label;
 let summary='';
 if(person){
  const details=[person.titles?.length?'Titles · '+list(person.titles):'',person.aliases?.length?'Aliases · '+list(person.aliases):''].filter(Boolean);
  summary=details.map(t=>'<p class="hint">'+esc(t)+'</p>').join('');
 }
 if(!spans.length)summary+='<p class="hint">'+(proof?'The selected answer contains no citations.':'No recorded mentions for this character.')+'</p>';
 else if(spans.length>1)summary+='<p class="hint">Select a source to isolate it in the story. Select it again to show every highlight.</p>';
 byId('chosen').innerHTML=summary+spans.map((p,n)=>{
  const m=mentions[n],quote=r.text.slice(p.start,p.end);
  const candidates=(m?.candidates||[]).map(c=>cast.people.find(x=>x.id===(c?.id??c))?.name??c?.name??String(c));
  const gate=m?.kind==='pronoun'&&cast.decisions?.find(x=>x.source?.start===p.start&&plain(x.form)===plain(m.form));
  const report=gate?'<p>Pronoun gate · '+esc(human(gate.decision))+' · Rules · '+esc(human(gate.rule))+
   (Number.isFinite(gate.score)?' · Classifier score '+(100*gate.score).toFixed(1)+'%':'')+'</p>':'';
  const body=proof?'<q>'+esc(quote)+'</q>':'<strong>'+esc(m.form||quote)+'</strong> · '+esc(human(m.kind))+
    (m.reason?'<p>'+esc(m.reason)+'</p>':'')+(candidates.length?'<p>Possible people · '+esc(list(candidates))+'</p>':'');
  return '<button class="source" data-mode="'+id+'" data-index="'+n+'" aria-pressed="'+(focus===n)+'">'+body+report+locationOf(p)+'</button>';
 }).join('');
 const highlights=proof?spans:mentions.map(m=>locate(r.text,m));
 renderSource(r,focus>=0?[highlights[focus]]:highlights,cls);
}
byId('sets').onclick=e=>{const b=e.target.closest('button');if(b){applySet(b.value);byId('sets').querySelector('[aria-pressed=true]').focus({preventScroll:true})}};
byId('items').onclick=e=>{const b=e.target.closest('button');if(b)select(+b.value,true)};
byId('scores').onclick=e=>{const b=e.target.closest('button');if(b)choose(b.value)};
byId('detail').onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 const d=b.dataset;
 if(d.step||d.question)select(d.step?shown[shown.indexOf(selected)+Number(d.step)]:Number(d.question),true);
 if(d.version){choose(d.version);byId('compare').querySelector('[aria-pressed=true]').focus({preventScroll:true})}
 if(d.entity)trace(d.entity);
 if(d.index){
  trace(d.mode,b.getAttribute('aria-pressed')==='true'?-1:Number(d.index));
  byId('chosen').querySelectorAll('button')[Number(d.index)].focus({preventScroll:true});
  byId('excerpt').scrollIntoView({block:'nearest'});
 }
};
byId('query').oninput=filter;
byId('category').onchange=byId('outcome').onchange=filter;
byId('reset').onclick=()=>applySet(set);
byId('export').onclick=()=>{
 const url=URL.createObjectURL(new Blob([JSON.stringify(shown.map(item),null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='language-nca-2.6-'+set+'-'+shown.length+'.json';
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
};
applySet(rows.some(r=>r.set==='panel')?'panel':rows[0].set);
</script>
</body></html>
"""


def build(source=SOURCE, output=OUTPUT):
    font = base64.b64encode((ROOT/'viewer/assets/geist.woff2').read_bytes()).decode('ascii')
    html = PAGE.replace('FONT_DATA', font).replace('PAYLOAD', payload(source))
    output.write_text(html, encoding='utf8', newline='\n')
    print(output.name, len(html.encode('utf8')), 'bytes')


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--source', type=Path, default=SOURCE)
    cli.add_argument('--output', type=Path, default=OUTPUT)
    cli.add_argument('--verify', action='store_true')
    args = cli.parse_args()
    if args.verify:
        font = base64.b64encode((ROOT/'viewer/assets/geist.woff2').read_bytes()).decode('ascii')
        assert PAGE.replace('FONT_DATA', font).replace('PAYLOAD', payload(args.source)).encode('utf8') == args.output.read_bytes()
    else:
        build(args.source, args.output)
