"""Standalone paired audit of the reader and both neural writers."""
from pathlib import Path
import sys,json
root,dest=map(Path,sys.argv[1:])
def rows(path):return list(map(json.loads,(root/(path+'.jsonl')).read_text(encoding='utf8').splitlines()))
def key(row):return (row['group'],row['side'])
def index(group):return {key(r):r for r in group}
data=[]
def add(section,tests,old,new):
    pairs={}
    for t in tests:
        a,b=old[key(t)],new[key(t)]
        if section in ('social','conversation'):
            expected=a['grade']['action']
            def get(r):
                return dict(draft=r['raw']['text'],final=r['display'],passed=r['grade']['raw'],shown=r['grade']['shown'],action=r['action']+(' · '+r['choice']['label']+(' cue' if r['choice']['active'] else ' unused') if r.get('choice') else ''),origin=r['origin'])
        elif section in ('copy','spans','uncertain'):
            expected=t.get('gold',t)['expected'] or 'Do not claim a city'
            def get(r):
                return dict(draft=r['raw'],final=r['shown'],passed=r['rawExact'],shown=r['shownExact'],action='Check exact text',origin=r['origin'])
        else:
            expected=(('Ask about ' if t['gold']['ask'] else 'Recall ')+t['gold']['value']) if t['gold']['value'] else 'Withhold or clarify'
            def get(r):
                return dict(draft=r['draft']['text'],final=r['display'],passed=r['raw'],shown=r['shown'],action=r['status'],origin=r['origin'])
        item=dict(section=section,key=t['group'],side=t['side'],family=t['family'],history=t['history'],question=t['question'],expected=expected,old=get(a),new=get(b))
        pairs.setdefault(t['group'],[]).append(item)
    assert all(len(v)==2 for v in pairs.values())
    data.extend(pairs.values())
add('social',rows('eval/reserved'),index(rows('eval/release/social69/prior')),index(rows('eval/release/social69/app')))
add('conversation',rows('eval/release/v68/reserved'),index(rows('eval/release/diversity/prior')),index(rows('eval/release/diversity/app')))
add('memory',rows('topics/challenge'),index(rows('topics/v68-off')),index(rows('topics/v69-on')))
add('copy',rows('copy/challenge'),index(r for r in rows('copy/v68') if r['version']=='old'),index(r for r in rows('copy/v69') if r['version']=='new'))
for section in ('spans','uncertain'):
    tests=[r for r in rows('spans/challenge') if (r['gold']['expected'] is None)==(section=='uncertain')]
    add(section,tests,index(r for r in rows('spans/v68') if r['version']=='old'),index(r for r in rows('spans/v69') if r['version']=='new'))
assert len(data)==704
review=index(rows('eval/review/diversity'))
for pair in data:
    for t in pair:
        for k in ['old','new']:
            r=t[k]
            r['reviewed']=r['shown']
            if k=='new' and t['section']=='conversation':
                revised=review[t['key'],t['side']]
                assert revised['raw']['text']==r['draft'] and revised['question']==t['question']
                r['reviewed']=revised['grade']['shown']
                if revised['display']!=r['final']:
                    r['revised']=revised['display']
                    r['repair']=revised['origin']
template="""<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Recall 6.9 · Conversation trials</title>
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
<header><b>Neural Automata &nbsp; / &nbsp; Recall 6.9</b><a href="http://127.0.0.1:4210/softn/#recall-six-nine">Try the local demo ↗</a></header>
<main>
<h1>When does Recall get the reply right?</h1>
<p>Inspect both sides of each test. Both replies must pass the automated check to earn one point. Switch between the neural draft and the answer shown in the app. The draft can already contain clues from the reader.</p>
<section>
<div class="line">
<label>Study<select id="category"><option value="social">Response choice</option><option value="conversation">Conversation</option><option value="memory">Topic memory</option><option value="copy">Names and missing facts</option><option value="spans">Exact source spelling</option><option value="uncertain">Unsupported claims</option></select></label>
<label>Skill<select id="skill"></select></label>
<label>Score<select id="score"><option value="passed">Writer draft</option><option value="reviewed">Final app display</option><option value="shown">Original test display</option></select></label>
<label>Find pairs<select id="filter"></select></label>
</div>
<div id="bars"></div>
<p id="change" aria-live="polite"></p>
</section>
<div id="head" class="row"><h2 id="id"></h2><nav aria-label="Browse pairs"><button id="prev">Previous</button><span id="pos"></span><button id="next">Next</button></nav></div>
<div id="pair"></div>
<footer><p>The conversation check uses cues such as mood, subject and repetition. Memory requires the supported topic or an appropriate refusal. Names and missing facts ignores Unicode composition, apostrophe style and final punctuation. Exact source spelling checks every character. Unsupported claims tests only the checked display and whether copying was withheld. A question can be helpful and miss an exact match. No human ratings are included.</p></footer></main>
<script>
const cases=DATA;
const el=id=>document.getElementById(id);
const add=(parent,tag,text,cls='')=>{const node=document.createElement(tag);node.className=cls;node.textContent=text;parent.append(node);return node};
const title={old:'Recall 6.8',new:'Recall 6.9'};
let n=0,groups=[],field;
function show(){
 const items=groups[el('filter').selectedIndex],p=items[n];
 el('prev').disabled=n===0;el('next').disabled=n===items.length-1;
 el('pos').textContent=(n+1)+' of '+items.length;
 el('id').textContent=p[0].key;el('pair').replaceChildren();
 for(const [j,x] of p.entries()){
   const card=add(el('pair'),'article','');
   add(card,'h3','Case '+(j+1));add(card,'small','Goal · '+x.expected);
   const ol=add(card,'ol','');
   for(const [i,[q,a]] of x.history.entries()){
      const li=add(ol,'li',q,q===p[1-j].history[i]?.[0]?'':'changed');
      add(li,'p',a);
   }
   add(card,'small','New message');add(card,'blockquote',x.question);
   for(const k of ['old','new']){
      const r=x[k],ok=r[field];add(card,'small',title[k]+(ok?' · Passed':' · Missed'),ok?'correct':'incorrect');
      add(card,'blockquote',(field==='passed'?r.draft:field==='reviewed'&&r.revised?r.revised:r.final)||'No reply',ok?'':'miss');
      if(r.revised&&field==='reviewed')add(card,'small','Changed after testing · '+r.repair);
   }
   const d=add(card,'details','');add(d,'summary','Reader decisions and repairs');
   for(const k of ['old','new']){
      const r=x[k];add(d,'h3',title[k]);add(d,'small','Reader · '+(r.action||'No action'));add(d,'p',r.draft||'No draft');
      add(d,'small','Original display · '+(r.origin||'Writer'));add(d,'p',r.final||'No reply');
      if(r.revised){add(d,'small','Final display · '+r.repair);add(d,'p',r.revised)}
   }
 }
}
function reset(){
 const relevant=cases.filter(p=>p[0].section===el('category').value).filter(p=>el('skill').value==='all'||p[0].family===el('skill').value);
 field=el('score').value;
 const pass=(p,k)=>p.every(x=>x[k][field]);
 el('bars').replaceChildren();
 for(const k of ['new','old']){
  const count=relevant.filter(p=>pass(p,k)).length;
  const row=add(el('bars'),'div',title[k],'bar');
  add(add(row,'span',''),'i','').style.width=(count*100/relevant.length)+'%';add(row,'b',count+'/'+relevant.length)
 }
 groups=[relevant,...[[false,true],[true,false],[false,false],[true,true]].map(([old,fresh])=>relevant.filter(p=>pass(p,'old')===old&&pass(p,'new')===fresh))];
 const labels=['All pairs','Only 6.9 passed','Only 6.8 passed','Both missed','Both passed'];
 el('filter').replaceChildren();groups.forEach((g,i)=>{const opt=add(el('filter'),'option',labels[i]+' ('+g.length+')');opt.disabled=!g.length});
 el('change').textContent='Gained '+groups[1].length+' · Lost '+groups[2].length+' · Missed by both '+groups[3].length;
 n=0;show();
}
const titles={reaction:'Good or bad news',choice:'A tip or a question',boundary:'Listen or sign off',direction:'Stay or switch topics',assistant:'Assistant claims',corrected:'Correction',denied:'Denied claim',direct:'Direct quote',dispute:'Conflicting claims',linked:'Friendship path',quoted:'Quoted text',tentative:'Tentative claim',mood:'Mood',change:'Topic change',space:'Space or advice',echo:'Avoid repetition',first:'First topic',switch:'Current subject',preference:'Preference',previous:'Previous subject',past:'Past preference',followup:'Follow-up question',ambiguous:'Unclear subject',denial:'Denial',untrusted:'Untrusted source',refusal:'Refusal',accent:'Accented text',plain:'Plain text',missingCity:'Missing city',missingFriend:'Missing friend'};
function skills(){
 const skip=el('category').value==='uncertain';
 el('score').options[0].disabled=skip;
 if(skip)el('score').value='shown';
 el('skill').replaceChildren();
 for(const key of ['all',...new Set(cases.filter(p=>p[0].section===el('category').value).map(p=>p[0].family))]){
   add(el('skill'),'option',titles[key]||(key==='all'?'All skills':key)).value=key;
 }
 reset();
}
el('category').onchange=skills;
el('skill').onchange=el('score').onchange=reset;el('filter').onchange=()=>{n=0;show()};el('prev').onclick=()=>{n--;show()};el('next').onclick=()=>{n++;show()};skills();
</script></html>"""
dest.write_text(template.replace('DATA',json.dumps(data,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')),encoding='utf8')
print(len(data),'pairs',dest.stat().st_size,'bytes')
