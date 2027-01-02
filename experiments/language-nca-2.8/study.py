"""Offline study explorer. Only recorded synthetic evidence goes into the page."""
import argparse
import base64
from collections import defaultdict
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'study.html'


def read(name):
    return json.loads((ROOT / (name+'.json')).read_bytes())


def subset(obj, *fields):
    return {k: obj[k] for k in fields if k in obj}


def panels():
    entries = []
    for key, label in [
        ('first', 'First wording test'), ('second', 'First test reused'),
        ('reserve', 'New paired test'), ('reused', 'Paired test reused'),
        ('final', 'Final unseen pairs'), ('once', '“Ask me once” · reused'), ('modified', 'After grammar changes · reused'),
    ]:
        path = 'controls/' + key
        data = read(path)
        rows = []
        for r in data.get('other', data.get('result', [])):
            standard = 'free' in r
            y = r['free'] if standard else r
            turns = y['trace'] if standard else y['answers']
            turns = [subset(a, 'text', 'decision', 'evidence') for a in turns]
            rows.append(dict(input=[r['instruction'], r['detour'], r['message']], turns=turns,
                             expected=r['expected'] if standard else r['ask'],
                             fired=y['asked'] if standard else y['fired'], armed=y['armed'],
                             early=y['premature']))
        assert rows and all(len(r['turns']) == 3 for r in rows)
        entries.append(dict(key=key,label=label,rows=rows))
    return entries


def collect():
    results = read('results/conditions')
    assert len(results['demos'])==5
    probes = []
    for v in results['demos']:
        g = v['plan']['guard']
        probes.append(dict(id=v['turn']['id'], message=v['turn']['text'], text=v['text'],
                           decision=v['decision'], status=v['status'], reason=g['reason'], evidence=g['evidence']))
    sweep = [[x['base'],x['n'],x['trigger']] for x in results['sweep'] if not x['detour']]
    assert len(sweep)==121 and sum(int(x[2]) for x in sweep)==results['summary']['trigger']
    contrast=read('contrast/results')
    def transfer(r):
        return subset(r,'metrics','byBand','finalOnPositives')
    semantic={n:{kind:transfer(data) for kind,data in x.items()} for n,x in contrast['transfer'].items()}
    writers = defaultdict(list)
    for line in (ROOT/'response/release-traces.jsonl').read_bytes().splitlines():
        r = json.loads(line)
        if r['set']=='reused' or r['kind']!='predicted':
            continue
        writers[r['set']].append(dict(**subset(r,'index','message','voice','writer','text','primary','spans'),
                                      match=r['checks']['match'], expected=r['expected']['primary']))
    assert len(writers['kit'])==96 and len(writers['final'])==144
    return dict(demo=probes, sweep=sweep, summary=results['summary'], panels=panels(),
                control=read('controls/cases')['summary'], models=read('controls/models'),
                base=read('results/base')['rows'][3][-1]['text'], kettle=read('contrast/sequence'),
                lesson={k:transfer(contrast[k]) for k in ('kit','independent')},
                transfer=semantic, retention=read('retention/summary'), writers=writers,
                feedback=read('response/summary')['feedback']['results'])


def render():
    assets=ROOT/'viewer/assets'
    page=PAGE.replace('BRAND_MARK',(assets/'mark.svg').read_text('utf8'))
    for name in ['geist','plex']:
        page=page.replace('FONT_'+name,base64.b64encode((assets/(name+'.woff2')).read_bytes()).decode('ascii'))
    data=json.dumps(collect(),ensure_ascii=False,separators=(',',':'),allow_nan=False).replace('<','\\u003c')
    licenses='\n'.join(p.read_text('utf8') for p in sorted(assets.glob('*.txt')))
    return page.replace('EVIDENCE',data).replace('LICENSES',licenses).encode('utf8')


PAGE = r"""<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Five experiments · Language NCA 2.8</title>
<style>
@font-face{font-family:Geist;src:url(data:font/woff2;base64,FONT_geist) format('woff2');font-weight:100 900}
@font-face{font-family:Plex;src:url(data:font/woff2;base64,FONT_plex) format('woff2')}
:root{--blue:#164aec;--ink:#11223f;--muted:#536580;--line:#dce4f0;--surface:#f5f8fe;--tint:#ebf1ff;--mono:500 13px/1.4 Plex,monospace}
*{box-sizing:border-box;min-width:0}body{margin:0;background:var(--surface);color:var(--ink);font:440 15px/1.5 Geist,system-ui,sans-serif;letter-spacing:-.01em;font-variant-numeric:tabular-nums}
a{color:var(--blue);font-weight:570;text-decoration:none}a:hover{text-decoration:underline}
header{background:white;border-bottom:1px solid var(--line)}
.wrap{width:min(1120px,94%);margin:auto}
.row,.brand,.links,.cluster{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.row{justify-content:space-between}
header .row{padding:16px 0}.brand{font-size:19px;font-weight:670;letter-spacing:-.04em;gap:9px}.brand svg{width:29px;height:29px}
.links{gap:18px;font-size:14px}
button,select,.cta{font:560 14px/1.35 Geist,system-ui;color:var(--ink);border:1px solid #cbd7ea;background:white;border-radius:8px;padding:9px 13px;cursor:pointer;max-width:100%}
button:enabled:hover,select:hover{background:var(--tint);color:var(--blue)}
button:disabled{opacity:.45;cursor:default}
:focus-visible{outline:3px solid #3c7af1;outline-offset:2px}
.cta{background:var(--blue);color:white;border-color:var(--blue)}
.cta:enabled:hover,a.cta:hover{background:#1138ba;color:white;text-decoration:none}
.kicker,small,.num{font:var(--mono);letter-spacing:0;color:var(--muted)}
.kicker{color:var(--blue);text-transform:uppercase;letter-spacing:.07em;font-size:12px}
.hero{padding:34px 0 22px}
h1,h2,h3,p{margin:0}
h1{font-weight:640;font-size:clamp(34px,4vw,52px);line-height:1.1;letter-spacing:-.058em;margin:8px 0 13px}
h2{font-size:23px;font-weight:640;line-height:1.2;letter-spacing:-.035em}
h3{font-size:17px;letter-spacing:-.022em;font-weight:620}
p{color:var(--muted);margin:8px 0 12px}
p:last-child{margin-bottom:0}.intro{font-size:17px;max-width:770px}
nav{display:grid;grid-template-columns:repeat(5,1fr);gap:5px;background:#e5ebf6;padding:5px;border-radius:12px;margin-bottom:21px}
nav button{border-color:transparent;background:none;text-align:left;color:#435572;padding:11px 13px;font-size:15px}
nav button span{font:var(--mono);margin-right:10px}
nav button[aria-pressed=true]{background:white;color:var(--blue);border-color:#dce4ef;box-shadow:0 2px 4px #10254712}
[hidden]{display:none!important}
.split{display:grid;grid-template-columns:1.6fr 1fr;gap:18px;align-items:stretch}
.equal{grid-template-columns:1fr 1fr}
.card{background:white;padding:24px;border:1px solid var(--line);border-radius:16px}
section>.card,section>.split{margin-bottom:18px}
.meta{font-size:14px;color:var(--muted)}
.chip{display:inline-block;border-radius:20px;padding:4px 10px;font-size:13px;background:#e8f3f0;color:#176348;font-weight:560}
.fail{color:#a7441c;background:#fff2e9}
.bubbles{display:grid;gap:11px;margin:17px 0;align-content:start;min-height:143px}
.bubble{padding:12px 17px;border-radius:14px;background:#eef2fb;width:fit-content;max-width:91%;overflow-wrap:anywhere;font-size:16px}
.user{background:#e9efff;justify-self:end;border-bottom-right-radius:3px}
.bot{border-bottom-left-radius:3px;background:#f6f8fc;display:flex;gap:10px;align-items:center}
.avatar{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:7px;background:var(--blue);color:white;font-size:12px;font-weight:600;flex-shrink:0}
.steps{display:flex;gap:6px;margin-top:20px}.steps button{flex:1;color:var(--muted);padding:9px 2px;font-size:13px}
button[aria-pressed=true]{background:var(--tint);color:var(--blue);border-color:#94afea}
.line{border-top:1px solid var(--line);padding-top:15px;margin-top:16px}
.fact{margin:14px 0;padding:13px 15px;background:#f6f8fd;border-left:3px solid #9bb5fb;border-radius:0 8px 8px 0;font-size:14px}
.fact strong{color:var(--blue)}
.big{font:600 29px/1.22 Geist;letter-spacing:-.04em;display:block}
.grid{display:grid;grid-template-columns:repeat(11,minmax(0,1fr));gap:4px;margin:14px 0 8px}
.grid button{border:0;padding:0;display:block;width:100%;aspect-ratio:2/1;border-radius:3px;background:#e1e8f4}
.grid .hit{background:#2859ef}.grid button:hover{background:#678ffe}.grid button[aria-pressed=true]{outline:2px solid var(--ink);outline-offset:1px}
.legend{display:flex;gap:14px;color:var(--muted);font-size:13px;flex-wrap:wrap}
.legend i{display:inline-block;width:11px;height:11px;background:#e1e8f4;border-radius:3px;margin-right:5px}
.legend i.on{background:#2859ef}
.counts{display:flex;gap:16px;flex-wrap:wrap;margin:17px 0}.counts>div{flex:1;min-width:102px}
label{display:grid;gap:5px;font-size:13px;color:var(--muted);font-weight:550}
.filters{display:flex;gap:12px;align-items:end;flex-wrap:wrap;margin:16px 0}
.filters>*{max-width:100%}
table{width:100%;border-collapse:collapse;font-size:14px;margin:14px 0}
th,td{text-align:right;border-bottom:1px solid var(--line);padding:10px 6px;vertical-align:middle}
th:first-child,td:first-child{text-align:left;padding-left:0}
th:last-child,td:last-child{padding-right:0}
th{font-size:13px;color:#556784;font-weight:550}
td{font-weight:520}
tr.active td{background:#f0f5ff;color:#164bc5}
.bar{width:100%;height:5px;border-radius:5px;background:#e4ebf7;overflow:hidden;margin:4px 0 0}
.bar i{display:block;background:var(--blue);height:100%}
.samples{display:flex;flex-wrap:wrap;gap:5px;margin:15px 0}.samples button{padding:7px 9px;font:var(--mono)}
.cases{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}
.turn{padding:14px;background:#f5f8fd;border-radius:10px;overflow-wrap:anywhere}
.turn p{color:var(--ink)}.turn .reply{padding-top:10px;border-top:1px solid var(--line);color:#2348a7}
.choices{display:grid;gap:6px;margin-top:12px}.choices button{text-align:left;font-weight:480}
.speech{padding:17px;background:var(--tint);color:#193565;border-radius:12px;margin:12px 0;font-size:17px}
.speech mark{background:#d2e0ff;color:#153eba;border-radius:3px}
summary{cursor:pointer;color:var(--blue);font-size:14px}
footer{padding:22px 0 35px;border-top:1px solid var(--line);margin-top:25px;font-size:14px}
@media(max-width:930px){
 nav button{padding:9px 7px;font-size:14px}nav button span{display:block;margin:0 0 2px}
 .split{grid-template-columns:1fr}.grid{max-width:430px}.bubble{font-size:15px}
 .card{padding:20px}.bubbles{min-height:100px}.cases{grid-template-columns:1fr}
}
@media(max-width:610px){
 .hero{padding:23px 0 12px}header .row{padding:12px 0}.brand{font-size:16px}.brand svg{width:25px;height:25px}
 .links{gap:12px;font-size:13px}.book{display:none}.cta{padding:8px 10px;font-size:13px}
 nav{display:flex;flex-wrap:wrap;gap:3px}nav button{flex:1 1 29%;padding:8px 3px;text-align:center;font-size:13px}
 nav button span{display:none}.intro{font-size:15px}.card{padding:15px;border-radius:12px}
 .filters label{flex:1 1 auto}body{font-size:14px}h2{font-size:20px}
 .steps button{font-size:11px}.steps{gap:3px}.bubbles{min-height:0}.bubble{max-width:96%;padding:11px 13px}
 .big{font-size:25px}.counts{gap:11px}.counts>div{min-width:86px}small,.meta{font-size:12px}
 th,td{font-size:12px;padding:9px 3px;overflow-wrap:normal}th{font-size:11px}.grid button{aspect-ratio:1.22}
 .bar{height:4px}.wide{display:none}.speech{font-size:16px}.table-narrow{table-layout:fixed}
}
@media(max-width:470px){
 table.compact,table.compact tbody{display:block}
 table.compact thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
 table.compact tr{display:grid;grid-template-columns:1fr 1fr;border-bottom:1px solid var(--line);padding:7px 0 10px}
 table.compact td{border:none;padding:5px 8px 5px 0;text-align:left;font-size:13px}
 table.compact td:first-child{grid-column:1/-1;font-weight:660;font-size:14px}
 table.compact td:not(:first-child):before{display:block;content:attr(data-name);font-size:11px;color:var(--muted);font-weight:500}
}
</style></head>
<body>
<header><div class="wrap row"><div class="brand">BRAND_MARK Neural Automata</div>
<div class="links"><a class="book" href="book/Language%20NCA%202.7.html">Book Mode 2.7</a><a class="cta" href="chat/Language%20NCA%202.8%20Chat.html">Open Chat ↗</a></div>
</div></header>
<main class="wrap"><div class="hero">
<div class="kicker">Language NCA 2.8 / Research study</div>
<h1 id="title"></h1><p class="intro" id="intro"></p>
</div><nav id="nav" aria-label="Choose an experiment"></nav>
<section id="when">
<div class="split">
<article class="card">
<div class="row"><h2>Replay the conversation</h2><small id="position"></small></div>
<div class="steps" id="steps"></div>
<div id="frame" aria-live="polite"></div>
<div class="row"><button id="back">← Back</button><button class="cta" id="next">Next turn →</button></div>
</article>
<article class="card"><div class="row"><h2>Score comparisons</h2><span class="chip">121 pairs</span></div>
<p>Rows show the baseline from 0 to 10. Columns show the new score. Choose a square to compare them.</p>
<div id="matrix" class="grid" role="group" aria-label="Baselines zero to ten by results zero to ten"></div>
<div class="legend"><span><i class="on"></i>Ask · 55</span><span><i></i>Wait · 66</span></div>
<div class="fact" id="pair"></div>
<p class="meta">2.7 asked on all 121 pairs. Across 76 turns in 32 supplied conversations, 2.8 asked all 13 required questions with <b id="fires"></b> false triggers.</p></article>
</div>
<article class="card"><div class="row"><h2>Where the bot missed a cue</h2><a id="rawLink" href="controls/reserve.json">Test records ↗</a></div>
<p>Each test begins with a request, changes the subject, then reports a result. A general question does not count as the requested follow-up.</p>
<div id="overview"></div><div class="filters"><label>Test panel<select id="panel"></select></label><label>Show<select id="filter">
<option value="miss">Missed triggers</option><option value="all">All conversations</option><option value="off">No rule saved</option><option value="fired">Requested follow-up asked</option></select></label></div>
<div id="totals"></div><div id="index" class="samples"></div><div id="case" aria-live="polite"></div>
</article>
<article class="card"><h2>Does communication between cells help?</h2>
<p>Three training seeds saw the same 120 controlled conversations per run, grouped in 30 families. Each learned model proposes whether to ask. The guard can veto a proposal. The deterministic comparison is the reference.</p>
<div class="filters"><label>Instruction in recent context<select id="context"><option value="yes">Present</option><option value="no">Outside the window</option></select></label>
<label>Decision<select id="layer"><option value="raw">Raw proposal</option><option value="guarded">After the guard</option></select></label></div>
<div id="model"></div>
<p class="meta">Counts pool seeds 11, 23 and 47. The guard filters false alarms but cannot recover a missing proposal. The communicating grid did not earn a default role.</p>
</article></section>
<section id="contrast" hidden><div class="split equal">
<article class="card"><h2>The copper kettle</h2>
<p>The first approved lesson links singing to celebration. The next links leaking to empathy. Select an event to see which lesson the reply used.</p>
<label>Learning stage<select id="phase"></select></label><div class="choices" id="messages"></div></article>
<article class="card" id="reaction" aria-live="polite"></article></div>
<article class="card"><h2>What did the extra check cost?</h2>
<p>A personal decision is correct when the intended lesson guided the reply or the controller withheld a lesson on a negative case. The final action can still be right for another reason.</p>
<div id="contrastStats"></div><p class="meta">The ordered wording check prevented false uses on both panels. Each panel also lost one correct final reaction. Read the <a href="contrast/REPORT.md">personal learning methods</a>.</p></article>
</section>
<section id="meaning" hidden>
<article class="card"><h2>How far does a lesson travel?</h2>
<p>Each of 15 topics has nine probes. The same examples follow one, three or five teaching examples. Change the names to test how much the system relies on familiar identifiers.</p>
<div class="filters"><label>Lessons per topic<select id="shots"><option>1</option><option>3</option><option>5</option></select></label>
<label>Participants<select id="names"><option value="plain">Original names</option><option value="renamed">Changed names</option></select></label></div><div id="transfer"></div>
<p class="meta">The first rows measure candidate proposals. Application rows include the checks and exact recovery. Declining every unrelated message can improve the total while still missing most true paraphrases.</p></article>
<article class="card"><h2>Different words, same idea</h2><div id="distance"></div><p>Each row counts correct decisions for a type of phrase. A high score on opposites means the inappropriate reaction was withheld. The compact neural encoder remained experimental.</p><a href="contrast/REPORT.md">Read about validation and thresholds ↗</a></article></section>
<section id="retain" hidden>
<article class="card"><h2>What survives a correction?</h2>
<p>Choose an ordered stream, a checkpoint and a stage. Each checkpoint pools three runs. A revision changes the oldest tenth of lessons. Undo restores them in reverse order.</p>
<div class="filters">
<label>Stream<select id="stream"><option value="kit">Arbitrary labels</option><option value="natural">Everyday phrases</option></select></label>
<label>Active lessons<select id="size"><option>10</option><option>100</option><option selected>1000</option></select></label>
<label>Stage<select id="revision"><option value="original">As taught</option><option value="revised">After correction</option><option value="restored">After undo</option></select></label>
</div>
<div id="memory"></div>
<p class="meta">The history row uses exact matching. The raw column for learned methods shows predictions before application checks. Each personal column requires the correct reviewed action. The final reply may have another source.</p>
</article>
<article class="card"><h2>A cost of stricter wording</h2><div id="loss"></div>
<p>The stored examples protected familiar replies. In the everyday stream, the stricter check rejected many useful rewordings even though the underlying weights were identical. Replaying similar examples did not remove interference from arbitrary labels.</p>
<a href="retention/REPORT.md">Inspect corrections, restart and deletion tests ↗</a></article></section>
<section id="reply" hidden>
<article class="card"><div class="row"><h2>One plan, four writers</h2><a href="response/review.html">Blind review ↗</a></div>
<p>The user approved “When I finish a project, congratulate me and ask what I enjoyed most about it.” Compare the actual output on a different project.</p>
<div class="filters">
<label>Test panel<select id="corpus"><option value="kit">Kit · 8 messages</option><option value="final">Release · 12 messages</option></select></label>
<label>Voice<select id="voice"><option value="alice">Alice</option><option value="supportive">Supportive</option><option value="professional">Professional</option></select></label>
<label>Writer<select id="writer"><option value="decoder">Project decoder</option><option value="template">Template</option><option value="retrieval">Retrieval</option><option value="learned">Learned 2.7</option></select></label>
</div><div id="prompts" class="samples"></div><div id="draft" aria-live="polite"></div>
<p class="meta">Highlighted words come from a protected project or actor slot. The decoder has 14,049 parameters. Its approved grammar limits the possible replies.</p>
</article>
<div class="split equal"><article class="card"><h2>One approval, another project</h2>
<p>Alice’s template wording for a paper mask was approved once. The decoder changed a small preference model. Retrieval looked up the same type of plan.</p>
<label>New message<select id="lesson"><option value="2">Garden pond</option><option value="4">Bowl, no questions</option></select></label>
<div id="feedback"></div></article>
<article class="card"><h2>What the tests establish</h2>
<p>All four writers matched all eight visible prompts in three voices. On the first 32 new prompts they matched 23. The reader mistook “Just” for someone’s name. After fixing the parser, the same panel scored 26/32 on reuse.</p>
<p>On 12 additional prompts, the revision matched 11 in each voice and all 12 with supplied plans. In the remaining case, it missed the achievement in the second sentence.</p>
<p>The implementer authored the new prompts. Repeating them in three voices does not triple the amount of evidence. No human ratings were collected. The <a href="response/review.html">anonymous review</a> uses the first frozen run.</p><a href="response/REPORT.md">Read the writer comparison ↗</a>
</article></div></section>
<footer><div class="row"><div class="links"><a href="README.md">Runbook</a><a href="METHOD.md">Methods</a><a href="PROTOCOL.md">Protocol</a><a href="book/Language%20NCA%202.7.html">Book Mode 2.7</a></div><span class="meta">Saved experiments · No personal chat history</span></div></footer>
</main>
<script type="application/json" id="data">EVIDENCE</script>
<script>
'use strict';
const $=id=>document.getElementById(id),D=JSON.parse($('data').textContent);
const html=(id,s)=>$(id).innerHTML=s;
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const val=id=>$(id).value;
const active=b=>' aria-pressed="'+!!b+'"';
const opt=(k,v)=>'<option value="'+esc(k)+'">'+esc(v)+'</option>';
const count=(n,label)=>'<div><b class="big">'+n+'</b><span class="meta">'+label+'</span></div>';
const badge=(s,ok)=>'<span class="chip'+(ok?'':' fail')+'">'+esc(s)+'</span>';
const bar=(n,m)=>n+'/'+m+'<div class="bar"><i style="width:'+(m?100*n/m:0)+'%"></i></div>';
function table(head,rows,selected=-1){
 const cols=(row,tag)=>row.map((v,i)=>'<'+tag+' data-name="'+esc(head[i])+'">'+v+'</'+tag+'>').join('');
 return '<table class="'+(head.length>=4?'compact':'')+'"><thead><tr>'+cols(head,'th')+'</tr></thead><tbody>'+rows.map((r,i)=>'<tr'+(i===selected?' class="active"':'')+'>'+cols(r,'td')+'</tr>').join('')+'</tbody></table>';
}
function on(ids,fn){for(const id of ids.split(' '))$(id).onchange=fn}
function buttons(id,labels,chosen,go,extra=()=>false){
 html(id,labels.map((s,i)=>'<button'+active(i===chosen)+' class="'+(extra(i)?'fail':'')+'">'+esc(s)+'</button>').join(''));
 Array.from($(id).children).forEach((b,i)=>b.onclick=()=>{go(i);$(id).children[i]?.focus({preventScroll:true})});
}
const pages=[
 ['when','Conditions','When should the bot ask?','A chat assistant should wait for evidence before acting on a request. Follow a score through five turns, then inspect the cases where unfamiliar wording broke the rule.'],
 ['contrast','Contrast','A kettle sings. A kettle leaks.','Changing one word can reverse the right reaction. Follow two approved lessons through a change, undo, restart and deletion.'],
 ['meaning','Meaning','Can it recognise a paraphrase?','A sentence can express the same idea with entirely different words. Test the gap between changing a name and changing how a thought is expressed.'],
 ['retain','Retention','What does the model remember?','Separate the patterns learned by the weights from the examples recovered by the application. Follow the same lessons from the first ten to one thousand.'],
 ['reply','Replies','How should the bot respond?','An achievement, a quotation and a tentative plan call for different responses. Explore how a reviewed instruction changes the reply.']
];
function tab(i){
 pages.forEach(([name],j)=>$(name).hidden=i!==j);
 $('title').textContent=pages[i][2];$('intro').textContent=pages[i][3];
 Array.from($('nav').children).forEach((b,j)=>b.setAttribute('aria-pressed',j===i));
}
pages.forEach((r,i)=>{const b=document.createElement('button');b.innerHTML='<span>0'+(i+1)+'</span>'+r[1];b.onclick=()=>tab(i);$('nav').appendChild(b)});
tab(Math.max(0,pages.findIndex(t=>t[0]===location.hash.slice(1))));
function replay(i){
 const r=D.demo[i];
 $('position').textContent='Turn '+(i+1)+' / 5';
 buttons('steps',['Request','Detour','9 of 10','7 of 10','Answer'],i,replay);
 const notes=[
 'The baseline stays at 8/10. Later scores are compared with that original result.',
 '2.7 asked “'+D.base+'” about the tea. 2.8 keeps the request open.',
 'Nine is above eight. The improvement does not replace the original baseline.',
 'Seven is below eight. The reply cites the request and the matching score.',
 'The bot links the answer to its previous question. It does not ask a second time.'];
 const evidence=r.evidence.map(k=>D.demo.find(x=>x.id===k)).filter(Boolean);
 html('frame','<div class="bubbles"><div class="bubble user">'+esc(r.message)+'</div><div class="bubble bot"><span class="avatar">A</span><div>'+esc(r.text)+'</div></div></div><div class="row">'+badge(r.status==='pending'?'Waiting for a drop':i===4?'Answered':'Asked once',true)+'<small>'+esc(r.reason)+'</small></div><p>'+esc(notes[i])+'</p>'+
  (evidence.length?'<details><summary>Evidence · '+evidence.map(x=>'Turn '+(D.demo.indexOf(x)+1)).join(', ')+'</summary>'+evidence.map(x=>'<div class="fact"><strong>'+esc(x.id)+'</strong> '+esc(x.message)+'</div>').join('')+'</details>':'<small>No score evidence on this turn.</small>')+'<div class="line"></div>');
 $('back').disabled=i===0;$('back').onclick=()=>replay(i-1);
 $('next').textContent=i===4?'Replay ↺':'Next turn →';$('next').onclick=()=>replay((i+1)%5);
}
replay(0);
$('fires').textContent=D.summary.falseFires;
function pair(i){
 const [old,n,hit]=D.sweep[i];
 html('pair','<strong>'+old+'/10 → '+n+'/10</strong> &nbsp; '+(hit?'Ask which test slipped.':'Keep waiting for a drop.'));
 Array.from($('matrix').children).forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
}
D.sweep.forEach(([a,b,h],i)=>{
 const el=document.createElement('button');el.title=a+'/10 to '+b+'/10 · '+(h?'ask':'wait');el.setAttribute('aria-label',el.title);el.className=h?'hit':'';
 el.onclick=()=>pair(i);$('matrix').appendChild(el);
});pair(95);
html('panel',D.panels.map((r,i)=>opt(i,r.label)).join(''));$('panel').value='4';
html('overview',table(['Panel','Required asks','False asks'],D.panels.map(t=>{
 const k=t.rows.filter(r=>r.expected),neg=t.rows.filter(r=>!r.expected);
 return [esc(t.label),bar(k.filter(r=>r.fired).length,k.length),neg.filter(r=>r.fired).length+'/'+neg.length];
}))+'<p>The two new paired panels exposed a failure. The bot never asked on 15 required turns, then missed all 20 on the final unseen panel. Many instructions used “ask me once”. The wording change alone recovered 4 of 20. Broader grammar changes recovered 13 of 20. The repeat scores do not estimate performance on fresh wording.</p>');
function showCases(){
 const {rows,key}=D.panels[+val('panel')],filter=val('filter');
 const positive=rows.filter(t=>t.expected),hits=positive.filter(t=>t.fired).length;
 const names={first:'The first set used 15 separately worded examples.',second:'These same prompts informed changes to the reader. Treat this as a regression check.',reserve:'This second, separately worded set paired 15 positive cases with 15 that should stay quiet.',reused:'The reader was revised after inspecting these examples. This is a repeat test.',once:'Repeating the final panel after recognising “ask me once” and “ask me just once” isolates the effect of that wording.',modified:'These are the same 40 turns after grammar changes, including support for “ask me once”.',final:'These additional pairs were kept separate from the examples used for the earlier fixes.'};
 $('rawLink').href='controls/'+key+'.json';html('totals','<div class="counts">'+count(hits+'/'+positive.length,'Required follow-ups')+count(rows.filter(t=>!t.expected&&t.fired).length+'/'+(rows.length-positive.length),'False triggers')+count(rows.filter(t=>!t.armed).length+'/'+rows.length,'No rule saved')+'</div><p>'+names[key]+'</p>');
 const view=rows.filter(t=>filter==='all'||filter==='miss'&&t.expected&&!t.fired||filter==='off'&&!t.armed||filter==='fired'&&t.fired);
 function inspect(i){
  buttons('index',view.map(r=>String(rows.indexOf(r)+1).padStart(2,'0')),i,inspect,j=>view[j].fired!==view[j].expected);
  const r=view[i];
  if(!r){html('case','<p>No matches for this filter. Select all conversations to inspect the whole panel.</p>');return}
  html('case','<div class="row"><h3>Conversation '+(rows.indexOf(r)+1)+'</h3>'+badge((r.expected?'Should ask':'Should wait')+' · '+(r.fired?'Asked':'Did not ask'),r.expected===r.fired)+'</div><p class="meta">'+(r.armed?'The instruction became a pending rule.':'The bot never saved this rule.')+'</p><div class="cases">'+r.turns.map((t,k)=>'<div class="turn"><small>'+['Instruction','Detour','Result'][k]+' / '+esc(t.decision)+'</small><p>'+esc(r.input[k])+'</p><div class="reply">'+esc(t.text)+'</div></div>').join('')+'</div>');
 }
 inspect(0);
}
on('panel filter',showCases);showCases();
function model(){
 const k=val('layer'),rows=D.models.filter(t=>t.recent===(val('context')==='yes'));
 const ref=D.control[val('context')==='yes'?'free':'long'];
 const groups=Object.entries({gru:'GRU',grid:'Communicating grid',local:'Independent cells'}).map(([key,name])=>{
  const group=rows.filter(t=>t.kind===key),sum=field=>group.reduce((s,t)=>s+t[k][field],0);
  return [name,bar(sum('correct'),ref.n*group.length),sum('falseFires'),sum('missed')];
 });
 html('model',table(['Controller','Correct','False asks','Missed'],[['Deterministic',bar(ref.correct,ref.n),ref.falseFires,ref.misses],...groups],0));
}
on('context layer',model);model();
html('phase',D.kettle.map((r,i)=>opt(i,(i+1)+' · '+r.label)).join(''));
function kettle(i){
 const r=D.kettle[+val('phase')],v=r.rows[i];
 buttons('messages',r.rows.map(row=>row.message),i,kettle);
 html('reaction','<div class="row"><h2>Inside the decision</h2>'+badge(v.used?'Personal response':'General response',true)+'</div>'+
  '<div class="counts">'+count(r.active,'Active lessons')+count(r.updates,'Weight updates')+'</div>'+
  '<h3>'+esc(v.message)+'</h3><div class="speech">'+esc(v.text)+'</div>'+
  table(['Decision stage','Action'],[['Raw weights',esc(v.raw||'none')],['Lesson selected',esc(v.used?v.action:'none')],['Final response',esc(v.action)]])+
  '<p class="meta">The weights must pick an action. The controller can decline it and let ordinary conversation take over. The general response to a broken kettle can still show empathy.</p>');
}
$('phase').onchange=()=>kettle(2);kettle(2);
html('contrastStats',table(['Panel','Correct personal decisions','False uses','Right final action on positives'],
 Object.entries(D.lesson).flatMap(([key,t])=>['frozenApp','application'].map((k,i)=>{
 const v=t.metrics[k],a=t.finalOnPositives;
 return [(key==='kit'?'Kit':'Separate')+' · 2.'+(7+i),bar(v.correct,v.n),v.fp+'/'+v.negatives,a[i?'current':'frozen']+'/'+a.n];
}))));
function meaning(){
 const t=D.transfer[val('shots')][val('names')];
 const names={exact:'Exact text',lexical:'Lexical',threshold:'Similarity',classification:'Classification',contrast:'Contrastive',hybrid:'With checks',wording:'Ordered words',frozenApp:'2.7 app',application:'2.8 app'};
 html('transfer',table(['Method','Right decisions','Correct use','False use','Declined'],Object.entries(names).map(([k,label])=>{
  const r=t.metrics[k];return [label,bar(r.correct,r.n),r.tp+'/'+r.positives,r.fp+'/'+r.negatives,r.abstentions];
 }),8));
 html('distance',table(['Probe group','2.7 app','2.8 app','Contrastive'],
 Object.entries(t.byBand).map(([name,r])=>[esc(name),...['frozenApp','application','contrast'].map(k=>bar(r.hits[k],r.n))])));
}
on('shots names',meaning);meaning();
function memory(){
 const row=D.retention[val('stream')].find(x=>x.n===+val('size')&&x.phase===val('revision'));
 const n=row.total,labels={history:'Exact history',frozen:'2.7 ridge',once:'One update',uniform:'Random replay',confusing:'Similar replay',rebuild:'Full rebuild',current:'2.8 app'};
 html('memory',table(['Method','Raw','Personal','Final','Personal on rewordings'],Object.entries(labels).map(([id,label])=>{
 const t=row.methods[id];return [label,bar(t.raw,n),t.used,t.final,t.paraphraseUsed];
 }),6)+'<div class="counts">'+count(n,'Decisions per column')+count(row.methods.current.rawLoss,'Previously right, now wrong')+count(row.methods.current.paraphraseFinal,'Final action right on rewordings')+'</div>');
 const lesson=D.retention.natural.find(r=>r.n===1000&&r.phase==='original');
 html('loss',table(['1,000 everyday cues × 3','2.7','2.8'],[['raw','Originals, weights'],['paraphraseRaw','Reworded, weights'],['paraphraseUsed','Reworded, personal'],['paraphraseFinal','Reworded, final']].map(([k,label])=>[label,bar(lesson.methods.frozen[k],lesson.total),bar(lesson.methods.current[k],lesson.total)])));
}
on('stream size revision',memory);memory();
let chosen=0;
function answer(i){
 const rows=D.writers[val('corpus')].filter(t=>t.voice===val('voice')&&t.writer===val('writer'));
 chosen=i<rows.length?i:0;
 buttons('prompts',rows.map(t=>String(t.index+1).padStart(2,'0')),chosen,answer,j=>!rows[j].match);
 const t=rows[chosen];
 const words=t.spans.map(m=>{const word=esc(t.text.slice(m.start,m.end));return m.slot?'<mark>'+word+'</mark>':word}).join('');
 html('draft','<div class="row"><strong>'+esc(t.message)+'</strong>'+badge(t.match?'Plan matched':'Plan missed',t.match)+'</div><div class="speech">'+(words||esc(t.text))+'</div><div class="row"><small>Expected '+esc(t.expected)+' · Chosen '+esc(t.primary)+'</small><small>'+rows.filter(r=>r.match).length+'/'+rows.length+' matched in this voice</small></div>');
}
$('corpus').onchange=()=>answer(0);on('voice writer',()=>answer(chosen));answer(0);
function teach(){
 const i=+val('lesson'),a=D.feedback[i],b=D.feedback[i+1];
 html('feedback','<div class="fact">'+esc(a.message)+'</div>'+[['Before approval',a.before],['Decoder after approval',a.after],['Retrieval after approval',b.after],['Decoder after undo',a.undo]].map(([label,t])=>'<small>'+label+'</small><p>'+esc(t)+'</p>').join(''));
}
on('lesson',teach);teach();
</script>
<!--
LICENSES
-->
</body></html>
"""


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--verify',action='store_true')
    args = parser.parse_args()
    payload=render()
    if args.verify:
        if OUT.read_bytes()!=payload:
            raise SystemExit('Study differs from its inputs. Rebuild with python -B study.py.')
        print('Study matches its inputs.')
    else:
        OUT.write_bytes(payload)
        print('Built study.html',len(payload),'bytes')
