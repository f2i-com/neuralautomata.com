"""Generate the offline conversation audit from the locked, paired test."""
from pathlib import Path
import sys,json
root,dest=map(Path,sys.argv[1:])
def rows(file):return list(map(json.loads,file.read_text(encoding='utf8').splitlines()))
def records(arm):return rows(root/'contrast'/(arm+'.jsonl'))
base=records('prior')
new=rows(root.parent/'display'/'contrast.jsonl')
frozen=records('app')
assert [r['raw']['text'] for r in frozen]==[r['raw']['text'] for r in new]
assert len(base)==len(new)==256
pairs={}
for a,b,original in zip(base,new,frozen,strict=True):
    assert all(a[k]==b[k] for k in ('family','group','side','question','supplied'))
    def result(r):
        return dict(draft=r['raw']['text'],final=r['display'],passed=r['grade']['raw'],
                    shown=r['grade']['shown'],action=r['action'],origin=r['origin'])
    item=dict(key=a['group'],side=a['side'],family=a['family'],history=a['supplied'],
              question=a['question'],expected=a['grade']['action'],old=result(a),new=result(b))
    assert original['key']==b['key']
    item['before']=original['display']
    pairs.setdefault(a['group'],[]).append(item)
assert len(pairs)==128 and all(len(p)==2 and p[0]['side']!=p[1]['side'] for p in pairs.values())
data=list(pairs.values())
template="""<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Recall 6.7 · Conversation trials</title>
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
<header><b>Neural Automata &nbsp; / &nbsp; Recall 6.7</b><a href="http://127.0.0.1:4208/softn/#recall-six-seven">Try the local demo ↗</a></header>
<main>
<h1>Can it follow a change of mind?</h1>
<p>Browse 128 paired conversations. A pair passes when both responses fit the requested behaviour under an automated rule. Read the actual words below to judge whether the reply feels natural.</p>
<section>
<div class="line">
<label>Conversation skill<select id="skill"><option value="all">All skills</option><option value="pivot">Change the subject</option><option value="callback">Return to an earlier topic</option><option value="interrupt">Interrupt or invite a question</option><option value="ending">Share a fact or say goodbye</option></select></label>
<label>Score<select id="score"><option value="passed">Writer draft</option><option value="shown">Displayed reply</option></select></label>
<label>Find pairs<select id="filter"></select></label>
</div>
<div id="bars"></div>
<p id="change" aria-live="polite"></p>
</section>
<div id="head" class="row"><h2 id="id"></h2><nav aria-label="Browse pairs"><button id="prev">Previous</button><span id="pos"></span><button id="next">Next</button></nav></div>
<div id="pair"></div>
<footer><p>The reader can supply an action cue. The displayed 6.7 scores include a later correction for questions without advice and goodbyes after facts. Expand a result to inspect earlier replies. These are invented chats. Scores can miss a sensible paraphrase or accept a clumsy one. Human review is pending.</p></footer></main>
<script>
const cases=DATA;
const el=id=>document.getElementById(id);
const add=(parent,tag,text,cls='')=>{const node=document.createElement(tag);node.className=cls;node.textContent=text;parent.append(node);return node};
const title={old:'Recall 6.6',new:'Recall 6.7'};
let n=0,groups=[],field;
function show(){
 const items=groups[el('filter').selectedIndex],p=items[n];
 el('prev').disabled=n===0;el('next').disabled=n===items.length-1;
 el('pos').textContent=(n+1)+' of '+items.length;
 el('id').textContent=p[0].key;el('pair').replaceChildren();
 for(const [j,x] of p.entries()){
   const card=add(el('pair'),'article','');
   add(card,'h3','Case '+(j+1)+' · '+x.expected);
   const ol=add(card,'ol','');
   for(const [i,[q,a]] of x.history.entries()){
      const li=add(ol,'li',q,q===p[1-j].history[i]?.[0]?'':'changed');
      add(li,'p',a);
   }
   add(card,'small','New message');add(card,'blockquote',x.question);
   for(const k of ['old','new']){
      const r=x[k],ok=r[field];add(card,'small',title[k]+(ok?' · Passed':' · Missed'),ok?'correct':'incorrect');
      add(card,'blockquote',(field==='passed'?r.draft:r.final)||'No reply',ok?'':'miss');
   }
   const d=add(card,'details','');add(d,'summary','Reader decisions and repairs');
   if(x.before!==x.new.final){add(d,'small','6.7 before display fix');add(d,'p',x.before)}
   for(const k of ['old','new']){
      const r=x[k];add(d,'h3',title[k]);add(d,'small','Action · '+(r.action||'None'));add(d,'p',r.draft||'No draft');
      add(d,'small','Displayed · '+(r.origin||'Writer'));add(d,'p',r.final||'No reply')
   }
 }
}
function reset(){
 const relevant=cases.filter(p=>el('skill').value==='all'||p[0].family===el('skill').value);
 field=el('score').value;
 const pass=(p,k)=>p.every(x=>x[k][field]);
 el('bars').replaceChildren();
 for(const k of ['new','old']){
  const count=relevant.filter(p=>pass(p,k)).length;
  const row=add(el('bars'),'div',title[k],'bar');
  add(add(row,'span',''),'i','').style.width=(count*100/relevant.length)+'%';add(row,'b',count+'/'+relevant.length)
 }
 groups=[relevant,...[[false,true],[true,false],[false,false],[true,true]].map(([old,fresh])=>relevant.filter(p=>pass(p,'old')===old&&pass(p,'new')===fresh))];
 const labels=['All pairs','Only 6.7 passed','Only 6.6 passed','Both missed','Both passed'];
 el('filter').replaceChildren();groups.forEach((g,i)=>{const opt=add(el('filter'),'option',labels[i]+' ('+g.length+')');opt.disabled=!g.length});
 el('change').textContent='Gained '+groups[1].length+' · Lost '+groups[2].length+' · Missed by both '+groups[3].length;
 n=0;show();
}
el('skill').onchange=el('score').onchange=reset;el('filter').onchange=()=>{n=0;show()};el('prev').onclick=()=>{n--;show()};el('next').onclick=()=>{n++;show()};reset();
</script></html>"""
dest.write_text(template.replace('DATA',json.dumps(data,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')),encoding='utf8')
print(len(data),'pairs',dest.stat().st_size,'bytes')
