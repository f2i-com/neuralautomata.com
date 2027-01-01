"""Generate a self-contained reader for the frozen factual pair benchmark."""
import sys,json
from pathlib import Path

folder,output=map(Path,sys.argv[1:])
arms=['ternary','static','q4','compact','candidate']
cases={}
for arm in arms:
    with (folder/(arm+'.jsonl')).open(encoding='utf8') as rows:
        for r in map(json.loads,rows):
            if r['family']!='D':continue
            pair=cases.setdefault(r['group'],{})
            x=pair.setdefault(r['side'],dict(group=r['group'],kind=r['kind'],question=r['question'],
                history=[q for q,_ in r['supplied']],cue=r['formatted'],answers=[]))
            assert (x['question'],x['history'],x['cue'])==(r['question'],[q for q,_ in r['supplied']],r['formatted'])
            assert r['grade']['shown']
            x['answers'].append([r['raw']['text'],r['grade']['raw'],r['display']])
data=[[p[i] for i in (0,1)] for p in cases.values()]
assert len(data)==500
assert [sum(all(x['answers'][a][1] for x in p) for p in data) for a in range(5)]==[447,449,456,460,482]
template="""<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Recall 6.6 · Explore the 500 pairs</title>
<style>
*{box-sizing:border-box}body{margin:auto;max-width:1080px;padding:26px 20px 64px;background:#f5f7f9;color:#142538;font:16px/1.55 system-ui,sans-serif}
header,.line,.row{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
header{padding:8px 0 18px;border-bottom:1px solid #c5d2dc}
header b{font-size:15px}header b:before{content:"";display:inline-block;width:13px;height:13px;margin-right:10px;background:#0649ef}
a{color:#114ec6}h1,h2,h3,p{margin:0}h1{font-size:clamp(29px,4vw,48px);letter-spacing:-.044em;line-height:1.1;margin:26px 0 12px}h2{font-size:22px;letter-spacing:-.025em}h3{font-size:18px}
p{max-width:82ch;color:#435567}small,label{font-size:13px;font-weight:600;color:#4b6174}
label{display:grid;gap:4px}select,button{font:inherit;color:#122335;background:white;border:1px solid #bac8d5;border-radius:7px;padding:9px;cursor:pointer}
button{font-size:14px;min-width:72px}button:hover,select:hover{background:#edf3ff}button:disabled{opacity:.45;cursor:default}
section,article{padding:20px;border:1px solid #d5dfe6;background:white;border-radius:12px;margin-top:18px;min-width:0}
.line{justify-content:start;margin:16px 0 12px}.line label{flex:auto}
.bar{display:grid;grid-template-columns:minmax(120px,180px) 1fr 70px;gap:10px;align-items:center;margin:9px 0;font-size:14px}
.bar span{width:100%;height:12px;background:#ebeff3;border-radius:6px}.bar i{display:block;background:#91a6c2;height:100%;border-radius:6px}
.bar:first-child i{background:#047968}.bar b{text-align:right;font-variant-numeric:tabular-nums}
#pair{display:grid;grid-template-columns:1fr 1fr;gap:18px}#change{font-size:14px;color:#39556b}nav{display:flex;gap:8px;align-items:center}
ol{padding-left:1.3em;margin:10px 0 14px;font-size:14px}li{padding:3px}li.changed{background:#fff2c9}
blockquote{margin:5px 0 16px;padding:10px 14px;background:#f0f6f5;border-left:3px solid #057361;overflow-wrap:anywhere}
blockquote.miss{background:#fff1ed;border-color:#c74a22}.correct{color:#006958}.incorrect{color:#a7350c}
summary{cursor:pointer;color:#234d7e;font-size:14px}pre{font:13px/1.55 ui-monospace,monospace;white-space:pre-wrap;overflow-wrap:anywhere}
footer{font-size:14px;margin-top:20px}#pos{font-size:13px}#head{margin-top:20px}
@media(max-width:690px){body{padding:12px}section,article{padding:14px}#pair{grid-template-columns:1fr;gap:0}.bar{grid-template-columns:119px 1fr 64px;font-size:13px}}
</style>
<header><b>Neural Automata &nbsp; / &nbsp; Recall 6.6</b><a href="http://127.0.0.1:4206/softn/#recall-six-six">Try the local demo ↗</a></header>
<main>
<h1>Does the answer follow the facts?</h1>
<p>Each test asks the same question twice. Only the facts change. A writer earns a point if its first draft is correct both times. Explore all 500 pairs in Combined mode.</p>
<section>
<div id="bars"></div>
<div class="line">
<label>Compare 6.6 against<select id="base"><option>6.5 Ternary</option><option>6.6 fixed scales</option><option>6.5 Q4</option><option>6.5 Compact</option></select></label>
<label>Show pairs<select id="filter"></select></label>
</div>
<p id="change" aria-live="polite"></p>
</section>
<div id="head" class="row"><small id="id"></small><nav aria-label="Browse pairs"><button id="prev">Previous</button><span id="pos"></span><button id="next">Next</button></nav></div>
<h2 id="question" aria-live="polite"></h2>
<div id="pair"></div>
<footer><p>The highlighted statements differ between the two cases. The optional evidence view gives the final user input after retrieval. The checker reached 500/500 for every writer. These synthetic pairs measure a narrow skill. Human review of casual conversation is pending.</p></footer>
</main>
<script>
const cases=DATA;
const el=id=>document.getElementById(id);
const add=(parent,tag,text,cls='')=>{const node=document.createElement(tag);node.className=cls;node.textContent=text;parent.append(node);return node};
const names=['6.5 Ternary','6.6 fixed scales','6.5 Q4','6.5 Compact','6.6 learned scales'];
const pass=(pair,i)=>pair.every(x=>x.answers[i][1]);
for(const i of [4,0,1,2,3]){
 const count=cases.filter(p=>pass(p,i)).length;
 const row=add(el('bars'),'div',names[i],'bar');
 add(add(row,'span',''),'i','').style.width=(count/5)+'%';add(row,'b',count+'/500');
}
let a=0,n=0,groups=[];
function show(){
 const items=groups[el('filter').selectedIndex],p=items[n];
 el('prev').disabled=n===0;el('next').disabled=n===items.length-1;
 el('pos').textContent=(n+1)+' of '+items.length;
 el('question').textContent=p[0].question;el('id').textContent=p[0].group;
 el('pair').replaceChildren();
 for(const [j,x] of p.entries()){
   const card=add(el('pair'),'article','');add(card,'h3','Case '+(j+1));
   const ol=add(card,'ol','');
   for(const [i,q] of x.history.entries())add(ol,'li',q,q===p[1-j].history[i]?'':'changed');
   if(!x.history.length)add(ol,'li','No earlier messages.');
   const hint=x.cue.endsWith(x.question)?x.cue.slice(0,-x.question.length).trim():x.cue;
   if(hint){add(card,'small',x.kind==='reset'?'Retrieved after chat reset':'Evidence given to the writer');add(card,'blockquote',hint)}
   for(const k of [a,4]){
      const [draft,ok]=x.answers[k];add(card,'small',names[k]+(ok?' · Passed':' · Missed'),ok?'correct':'incorrect');
      add(card,'blockquote',draft||'No draft',ok?'':'miss');
   }
   const d=add(card,'details','');add(d,'summary','Writer input and checked replies');
   add(d,'pre',x.cue);for(const k of [a,4]){add(d,'small',names[k]);add(d,'p',x.answers[k][2])}
 }
}
function reset(){
 a=el('base').selectedIndex;
 groups=[[false,true],[true,false],[false,false],[true,true]].map(([old,fresh])=>cases.filter(p=>pass(p,a)===old&&pass(p,4)===fresh));groups.push(cases);
 const labels=['Only 6.6 passed','Only comparison passed','Both missed','Both passed','All pairs'];
 el('filter').replaceChildren();groups.forEach((g,i)=>{const opt=add(el('filter'),'option',labels[i]+' ('+g.length+')');opt.disabled=!g.length});
 el('change').textContent=groups[0].length+' gains, '+groups[1].length+(groups[1].length===1?' loss':' losses')+' and '+groups[2].length+' shared misses against '+names[a]+'.';
 n=0;show();
}
el('base').onchange=reset;el('filter').onchange=()=>{n=0;show()};el('prev').onclick=()=>{n--;show()};el('next').onclick=()=>{n++;show()};reset();
</script></html>"""
output.write_text(template.replace('DATA',json.dumps(data,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')),encoding='utf8')
print(len(data),'paired records',output.stat().st_size,'bytes')
