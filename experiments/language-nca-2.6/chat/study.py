"""Build the self-contained conversation study from local evaluation records."""
from pathlib import Path
import argparse
import base64
import json

ROOT = Path(__file__).resolve().parent
ASSETS = ROOT.parent / "viewer/assets"
ACTIONS = "greet celebrate clarify empathise advise answer abstain acknowledge close correct teach joke".split()


def read(name):
    return json.loads((ROOT / name).read_text(encoding="utf8"))


def records():
    cases = read("dialogue/inputs.json")
    groups = {}
    for file in ("labels", "predictions", "last"):
        rows = read(f"dialogue/{file}.json")
        groups[file] = {r["id"]: r for r in rows}
        assert len(groups[file]) == len(cases) == len(rows) == 24
    for case in cases:
        for group, values in groups.items():
            row = values[case["id"]]
            case[group] = row
            if group == "labels":
                continue
            gold = case["labels"]
            row["passed"] = (row["primary"] in gold["allowedPrimary"] and
                             row["questionCount"] == gold["questionCount"] and
                             row["values"] == gold["values"] and row["evidence"] == gold["evidence"]
                             and bool(row["text"].strip()))
    for a,b in zip(cases[::2],cases[1::2]):
        assert a["labels"]["pair"] == b["labels"]["pair"]
        assert a["message"] == b["message"] and a["history"] != b["history"]
    profiles = read("results/writer.json")["profiles"]
    for profile in profiles:
        voice = read("dialogue/personas/"+profile["profile"]+".json")
        profile.update(name=voice["name"], traits=voice["traits"])
        assert [r["id"] for r in profile["examples"]] == [r["id"] for r in cases]
    challenge = read("results/challenge.json")
    policies = read("results/policies.json")
    assert len(challenge) == 144
    for j in range(0,144,2):
        a,b = challenge[j:j+2]
        assert a["message"] == b["message"] and a["gold"] != b["gold"]
        assert a["family"] == b["family"] == j//6
        assert len(a["history"]) == len(b["history"]) == [3,9,19][j//2%3]
        assert a["history"][1:] == b["history"][1:]
    def verify(row):
        predicted = [ACTIONS[i] for i in row["predictions"]]
        assert len(predicted) == row["n"] == 144
        right = [a == b["gold"] for a,b in zip(predicted,challenge)]
        assert sum(right) == row["correct"]
        assert sum(a and b for a,b in zip(right[::2],right[1::2])) == row["pairs"]
    for model in ["context","last","grid","local"]:
        for seed in [11,23,47]:
            row = policies[model+str(seed)]
            row.pop("checks",None)
            verify(row)
            if model == "grid":
                for child in row["ablations"].values():
                    verify(child)
                assert row["predictions"] == row["ablations"]["2"]["predictions"]
    return dict(cases=cases,voices=profiles,policies=policies,challenge=challenge,actions=ACTIONS,
                train=read("results/writer-train.json"))


PAGE = r"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Conversation study · Language NCA 2.6</title>
<style>
@font-face{font-family:Geist;src:url(data:font/woff2;base64,FONT_DATA);font-weight:100 900}
:root{--ink:#172644;--blue:#1648d9;--muted:#526583;--line:#d7dfeb;--sky:#eef4ff;--good:#07634f;--bad:#944118}
*{box-sizing:border-box;min-width:0}body{margin:0;background:#f5f7fb;color:var(--ink);font:450 15px/1.5 Geist,system-ui,sans-serif}
.wrap{width:min(93%,1160px);margin:auto}header{background:white;border-bottom:1px solid var(--line)}
header .wrap,.row,nav,.filters{display:flex;align-items:center;gap:12px;flex-wrap:wrap}header .wrap,.row{justify-content:space-between}
header .wrap{height:62px;font-weight:650}.logo{display:flex;align-items:center;gap:10px;font-size:17px;letter-spacing:-.04em}
a{color:var(--blue);font-size:14px;text-underline-offset:4px}h1,h2,h3,p{margin:0;overflow-wrap:anywhere}
h1{font-size:clamp(32px,4vw,48px);letter-spacing:-.055em;line-height:1.1;font-weight:650;margin:26px 0 16px}
h2{font-size:22px;font-weight:620;line-height:1.3;letter-spacing:-.03em;margin:8px 0 16px}
h3{font-size:16px;font-weight:630;letter-spacing:-.015em;margin-bottom:5px}
p,small,label,summary{color:var(--muted)}small,label{font-size:13px}strong{font-weight:620}
button,select{font:inherit;color:inherit;background:white;border:1px solid #c5cfe0;border-radius:8px;padding:9px 12px;cursor:pointer}
button,summary{font-weight:560}button:hover,summary:hover{color:var(--blue);background:var(--sky)}
:focus-visible{outline:3px solid #3259ed;outline-offset:2px}nav{gap:6px 20px;border-bottom:1px solid #cbd6e4}
nav button{background:none;border:none;border-radius:0;border-bottom:3px solid transparent;color:var(--muted);padding:8px 0}
nav button[aria-pressed=true]{border-color:var(--blue);color:var(--blue)}
#intro{margin:14px 0;max-width:1000px}.stats,.pair{display:grid;gap:14px;grid-template-columns:1fr 1fr}
.stats{grid-template-columns:repeat(4,1fr)}article,.metric{border:1px solid var(--line);border-radius:13px;background:white;padding:18px}
.metric{padding:13px 16px}.metric b{font-size:25px;font-weight:640;letter-spacing:-.04em;display:block}
.metric:first-child{background:var(--ink);color:white}.metric:first-child small{color:#dbe5ff}
.track{height:5px;background:#e6ebf5;border-radius:5px;margin-top:7px}.track i{display:block;height:100%;border-radius:5px;background:#4768cd}
.metric:first-child .track{background:#445474}.metric:first-child i{background:#92caff}
.filters{margin:15px 0;align-items:end}.filters label{flex:1 1 145px;font-weight:560}.filters label:first-child{flex-grow:2}
select{display:block;width:100%;font-size:14px;color:var(--ink);margin-top:4px;height:42px}
.shared{background:#eaf1ff;border:1px solid #cbd9f5;text-align:center;border-radius:12px;padding:12px 16px;margin-bottom:14px;color:#1f429a}
.shared h2{margin:2px 0;font-size:clamp(18px,2.6vw,25px)}
.tag{display:inline-block;border-radius:5px;padding:3px 8px;font-size:12px;font-weight:600;background:#edf1f8;color:#394e71}
.good{color:var(--good);background:#dcf5eb}.bad{color:var(--bad);background:#fff0e4}.record{margin:12px 0}
.turn{border-left:2px solid #c4d3f1;padding-left:11px;margin:7px 0;overflow-wrap:anywhere}
.response{background:var(--sky);padding:13px 15px;border-radius:9px;margin:13px 0;font-size:16px}
.line{padding:11px 0;border-top:1px solid var(--line)}.line:last-child{padding-bottom:0}
.note{padding:14px 16px;border-left:3px solid #c98d49;background:#fff7ec;color:#76421f;margin:13px 0;border-radius:5px}
.table{overflow:auto;background:white;border:1px solid var(--line);border-radius:11px;margin:12px 0}
table{border-collapse:collapse;width:100%;text-align:right;font:500 14px/1.45 Geist,system-ui;font-variant-numeric:tabular-nums}
th,td{padding:11px 13px;border-bottom:1px solid #e4e9f2;white-space:nowrap}
tr:last-child td{border-bottom:0}th{color:#465c80;font-size:13px;font-weight:600;background:#edf2fa}
th:first-child,td:first-child{text-align:left;position:sticky;left:0;background:#f4f7fd}
tr:hover td{background:var(--sky)}.cell{display:inline-block;width:68px;margin:0 9px 2px 0;vertical-align:middle}
summary{cursor:pointer;padding:7px 0}details p{font-size:14px;margin-bottom:7px}
footer{margin:26px auto;padding:14px 0 26px;border-top:1px solid var(--line);color:var(--muted);font-size:13px}
@media(max-width:760px){.stats{grid-template-columns:1fr 1fr;gap:8px}.pair{grid-template-columns:1fr}.metric{padding:9px 12px}
.metric b{font-size:21px}article{padding:14px}.filters label:first-child{flex-basis:100%}nav{gap:0 13px;font-size:14px}
.logo span{display:none}header .wrap{height:56px}body{font-size:14px}th,td{padding:8px}.wrap{width:92%}}
</style></head>
<body>
<header><div class="wrap"><div class="logo"><img alt="" width="29" height="29" src="data:image/svg+xml;base64,LOGO_DATA">Chat <span>· Language NCA 2.6</span></div><a href="./Language%20NCA%202.6%20Chat.html">Open chat ↗</a></div></header>
<main class="wrap">
<h1>Conversation study</h1>
<details><summary>Beyond the visible kit · 13/40 fresh decisions</summary>
<p>The default rules handled all 24 supplied turns. On 20 new pairs, the rules got 13 of 40 actions right and only one complete pair. The cellular model on its own got 5/40. With the application checks it got 12/40. These are action labels, without human ratings. <a href="./results/benchmark.json">See the predictions</a>.</p>
<p>The personal classifier picked up 8/8 taught phrases and 8/8 variants with an extra word. It missed all eight distant paraphrases. A separate note reader handled 72/72 controlled chains after review and correction. <a href="./results/adaptation.json">See the learning tests</a>.</p></details>
<nav aria-label="Experiments"><button aria-pressed="true">Matched dialogues</button><button>Writers</button><button>Policies</button><button>Grid ablations</button></nav>
<p id="intro"></p><div class="stats" id="stats"></div>
<div class="filters" id="filters"></div><section id="body" aria-live="polite"></section>
<footer>Recorded offline runs · All checks are automated. No human ratings were collected. The visible kit and synthetic policy tests have different questions and scoring rules.</footer>
</main>
<script type="application/json" id="data">PAYLOAD</script>
<script>
'use strict';
const $=id=>document.getElementById(id), {cases,voices,policies,challenge,actions,train}=JSON.parse($('data').textContent);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tag=(s,c='')=>'<span class="tag '+c+'">'+esc(s)+'</span>';
const badge=ok=>tag(ok?'Match':'Miss',ok?'good':'bad');
const bar=(n,d)=>'<div class="track"><i style="width:'+100*n/d+'%"></i></div>';
function stats(items){$('stats').innerHTML=items.map(([name,n,d])=>'<div class="metric"><small>'+name+'</small><b>'+n+' / '+d+'</b>'+bar(n,d)+'</div>').join('')}
const table=(heads,rows)=>'<div class="table" tabindex="0"><table><thead><tr>'+heads.map(t=>'<th scope="col">'+t+'</th>').join('')+
 '</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+cell+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const pick=(id,label,opts,value)=>'<label>'+label+'<select id="'+id+'">'+opts.map(([v,s])=>'<option value="'+v+'"'+(v==value?' selected':'')+'>'+esc(s)+'</option>').join('')+'</select></label>';
const turn=(r,i)=>'<div class="turn"><small>'+ (i+1)+' · '+esc(r.role)+'</small><div>'+esc(r.text)+'</div></div>';
const heading=s=>'<div class="shared"><small>Same final message</small><h2>'+esc(s)+'</h2></div>';
const line=(name,text)=>'<div class="line"><small>'+esc(name)+'</small><div>'+esc(text)+'</div></div>';
const intro=[
 'These 12 pairs were visible during development. Within each pair only the history changes. Compare the contextual rule controller with the same rules given the final message alone.',
 'The same 24 visible turns repeat under three voices. Compare the wording generated from a single decision. Each learned draft must copy the approved clause once.',
 'A separate synthetic test uses 24 scenarios, each at three lengths with two matched openings. The table shows raw learned decisions on 144 conversations across 72 pairs.',
 'Each change reuses the trained grid weights. The reference run takes two updates per turn. The local ablation removes exchange at evaluation time. The Policies tab also has a separately trained local control.'
];
let view=0,pair=0,voice=0,seed=11,scenario=0,length=0;
const seeds=[11,23,47], names={last:'Last message GRU',context:'Context GRU',grid:'Cellular grid',local:'Local control'};
const variants={'0':'0 updates','1':'1 update','2':'2 updates','4':'4 updates','8':'8 updates',reset:'Reset state',local:'No exchange',shuffle:'Shift positions'};
function panel(){
 const pass=k=>cases.filter(x=>x[k].passed).length;
 const pairs=k=>cases.filter((x,i)=>i%2===0&&x[k].passed&&cases[i+1][k].passed).length;
 const v=voices[voice];
 if (!view) stats([['Context decisions',pass('predictions'),24],['Complete pairs',pairs('predictions'),12],['Last message decisions',pass('last'),24],['Last message pairs',pairs('last'),12]]);
 else stats([['Template wording',v.metrics.template.wordingPassed,24],['Retrieval wording',v.metrics.retrieval.wordingPassed,24],['Learned wording',v.metrics.guarded.wordingPassed,24],['Accepted drafts',v.rawAccepted,24]]);
 const rows=cases.slice(2*pair,2*pair+2);
 let html=heading(rows[0].message)+'<div class="pair">'+rows.map((c,i)=>{
  const a=c.predictions,g=c.labels,b=c.last,w=v.examples[2*pair+i];
  let box='<article><div class="row"><strong>Conversation '+(i?'B':'A')+'</strong>'+tag(a.primary)+'</div><div class="record">'+c.history.map(turn).join('')+'</div>';
  if(!view){
    box+='<div class="response">'+esc(a.text)+'</div><div class="row">'+badge(a.passed)+'<small>'+a.questionCount+' question'+(a.questionCount===1?'':'s')+(a.evidence.length?' · Source '+a.evidence.join(', '):'')+'</small></div><p class="record">'+esc(g.review)+'</p>';
    box+='<div class="line"><div class="row"><small>Last message only · '+esc(b.primary)+'</small>'+badge(b.passed)+'</div>'+esc(b.text)+'</div>';
  }else{
    box+=line('Template',w.template)+line('Retrieval',w.retrieval)+line('Learned draft',w.raw)+line('Final wording',w.guarded);
    box+=w.rejection?tag('Fallback · '+w.rejection,'bad'):tag('Accepted draft','good');
  }
  return box+'</article>';
 }).join('')+'</div>';
 if (!view) html+='<p class="note">A match requires an allowed action, the expected question count, the requested values, matching source positions and a nonempty reply. This score does not judge how natural the reply sounds.</p>';
 else {
  html+='<p class="note">Four correct speaker clauses had a leading “Sure.” or “Of course.” that the wording check rejected. Four Supportive drafts fell back after a capital letter followed a comma. All 72 drafts retained a single clause.</p>';
  html+='<details><summary>Profile traits and writer training</summary><p>'+Object.entries(v.traits).map(([k,x])=>esc(k.replaceAll('_',' '))+' '+x).join(' · ')+'</p><p>The 8,637-parameter decoder trained on 10,000 synthetic examples with a finite set of sentence patterns. The validation set uses the same patterns. Seed '+train.selected+' had the most exact frames.</p>'+
    table(['Seed','Target frames','Validation size','Training seconds'],train.scores.map(m=>[m.seed,m.devFrameExact,m.devN,m.seconds]))+'</details>';
 }
 $('body').innerHTML=html;
}
function policy(){
 const runs = view===2?Object.entries(names).map(([k,n])=>[n,policies[k+seed]]):
  Object.entries(variants).map(([k,n])=>[n,policies['grid'+seed].ablations[k]]);
 const base=policies['grid'+seed];
 stats([['Grid actions',base.correct,144],['Complete grid pairs',base.pairs,72],['Question decisions',base.question,144],['Unwanted questions',base.unwanted,144]]);
 const count=n=>'<span class="cell">'+bar(n,144)+'</span>'+n;
 let html='<p class="note">The learned policies often miss both openings. Across all three seeds, the grid gets fewer than half the actions right. The trained local control wins on complete pairs in two seeds. These small tests give weak evidence for neighbour exchange.</p>';
 html+=table(['Seed '+seed,'Actions / 144','Pairs / 72','Intent F1','Ask / 144','Extra asks','Extra advice'],
             runs.map(([name,t])=>[name,count(t.correct),t.pairs,t.intent_f1.toFixed(3),t.question,t.unwanted,t.advice]));
 html+='<details><summary>Scoring and run details</summary><p>Intent F1 is the macro average over represented intents. Ask measures whether the model correctly decided if a question was justified. The two extra columns count unwanted questions and unsolicited advice. The 144 cases reuse 24 base scenarios, so the observations are correlated.</p>';
 if(view===2)html+=table(['Model','Parameters','State bytes','Training seconds','Validation / 480'],runs.map(([name,t])=>[name,t.parameters,t.state_bytes,t.train_seconds,t.validation]));
 else html+='<p>Zero updates still writes the input. The shift control rolls flattened positions by 13 after each turn. Reset drops recurrent state between turns. All of these variants share one checkpoint per seed.</p>';
 const n=scenario*6+length*2,rows=challenge.slice(n,n+2);
 html+='</details><h2>Inspect the two openings</h2>'+heading(rows[0].message);
 html+='<div class="pair">'+rows.map((r,i)=>'<article><div class="row"><strong>Opening '+(i?'B':'A')+'</strong>'+tag('Target · '+r.gold)+'</div>'+turn(r.history[0],0)+
  runs.map(([name,t])=>{const act=actions[t.predictions[n+i]];return '<div class="row line"><small>'+esc(name)+'</small>'+tag(act,act===r.gold?'good':'bad')+'</div>'}).join('')+'</article>').join('')+'</div>';
 html+='<details><summary>Shared intervening turns ('+(rows[0].history.length-1)+')</summary>'+rows[0].history.slice(1).map((r,i)=>turn(r,i+1)).join('')+'</details>';
 $('body').innerHTML=html;
}
function setup(next) {
 view=next;
 document.querySelectorAll('nav button').forEach((node,i)=>node.setAttribute('aria-pressed',String(view===i)));
 $('intro').textContent=intro[view];
 if(view<2){
  $('filters').innerHTML=pick('pair','Matched pair',cases.filter((c,i)=>i%2===0).map((c,i)=>[i,(i+1)+' · '+c.labels.family]),pair)+
   (view===1?pick('voice','Voice',voices.map((v,i)=>[i,v.name]),voice):'')+'<button id="prev">Previous</button><button id="next">Next</button>';
  $('pair').onchange=()=>{pair=+$('pair').value;panel()};
  if(view===1)$('voice').onchange=()=>{voice=+$('voice').value;panel()};
  for(const [id,d] of [['prev',-1],['next',1]]) $(id).onclick=()=>{pair=(pair+d+12)%12;$('pair').value=pair;panel()};
  panel();
 }else{
  $('filters').innerHTML=pick('scenario','Synthetic scenario',challenge.filter((_,i)=>i%6===0).map((r,i)=>[i,(i+1)+' · '+r.message]),scenario)+
   pick('length','Conversation length',[4,10,20].map((n,i)=>[i,n+' turns']),length)+pick('seed','Training seed',seeds.map(n=>[n,n]),seed);
  $('scenario').onchange=()=>{scenario=+$('scenario').value;policy()};
  $('length').onchange=()=>{length=+$('length').value;policy()};
  $('seed').onchange=()=>{seed=+$('seed').value;policy()};
  policy();
 }
}
document.querySelectorAll('nav button').forEach((b,i)=>b.onclick=()=>setup(i));
setup(0);
</script>
</body></html>
"""


def build():
    data = json.dumps(records(), ensure_ascii=False, separators=(",",":")).replace("<","\\u003c")
    def embed(name):
        return base64.b64encode((ASSETS / name).read_bytes()).decode("ascii")
    return (PAGE.replace("FONT_DATA",embed("geist.woff2")).replace("LOGO_DATA",embed("mark.svg"))
            .replace("PAYLOAD",data))


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("--verify",action="store_true")
    page = ROOT / "study.html"
    html = build()
    if cli.parse_args().verify:
        if html != page.read_text(encoding="utf8"):
            raise SystemExit("Chat study changed. Rebuild with python -B chat/study.py")
        print("Verified",page.name)
    else:
        page.write_text(html,encoding="utf8",newline="\n")
        print("Wrote",page.name)
