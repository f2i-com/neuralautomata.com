"""Build the offline Book Mode study from the full-story replay and novel diagnostics."""
import base64
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent
ASSETS = ROOT.parent / 'viewer/assets'


def read(name):
    return json.loads((ROOT / name).read_text(encoding='utf8'))


# Chapter and paragraph positions from the marked Book Mode import. Bind each
# location to its UTF-16 sentence span so a different edition fails closed.
MARKERS = {
    'alice': [(0,17,1,1), (18,39,1,1), (71708,71729,7,5), (143292,143312,12,74)],
    'austen': [(0,17,1,1), (18,39,1,1), (343288,343309,35,7), (684458,684478,61,17)],
}
FACTS = ['Orla trusts Vera.', 'Noor lives in Hobart.', 'Iris lives in Darwin.', 'Vera lives in Perth.']


def data():
    full = read('holdout/full.json')
    stories = read('holdout/cases.json')
    novels = read('novels.json')
    modes = ['combined','graph','reset','search']
    groups = {'stories': full['rows'], 'markers': [], 'natural': [], 'review': [], 'conversation': []}
    turns = [(story, i, t) for story in stories for i,t in enumerate(story['turns'],1)]
    assert len(stories) == 10 and len(turns) == 60
    for row,(story,i,t) in zip(full['rows'],turns,strict=True):
        assert row['id']==story['id'] and all(row[k]==v for k,v in t.items())
        assert row['throughChapter']==story['text'].count('Chapter ')
        row['turn']=i
        del row['limit']
        for mode in modes:
            a = row[mode]
            assert a['quotes']==[story['text'][p['start']:p['end']] for p in a['evidence']]
    for key in modes:
        assert full['scores'][key]['exact']==sum(r[key]['exact'] for r in full['rows'])
    for name,book in novels.items():
        by_span = {(start,end):(ch,p,FACTS[i]) for i,(start,end,ch,p) in enumerate(MARKERS[name])}
        for key in list(groups)[1:]:
            for i,item in enumerate(book.get(key,[]),1):
                if key=='markers':
                    item.update(action='ANSWER',evidence=[],quotes=[])
                    for start,end in item['spans']:
                        ch,p,quote = by_span[start,end]
                        assert end-start==len(quote)
                        item['evidence'].append(dict(chapter=ch,paragraph=p,start=start,end=end))
                        item['quotes'].append(quote)
                groups[key].append(dict(item,book=name,turn=i))
    assert list(map(len,groups.values()))==[60,10,18,16,3]
    return {'groups':groups,'stories':{s['id']:s['text'] for s in stories},'scores':full['scores']}


PAGE = r"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Evidence inspector · Language NCA 2.5 Book Mode</title>
<style>
@font-face{font-family:Geist;src:url(data:font/woff2;base64,FONT_DATA);font-weight:100 900}
:root{--ink:#172644;--blue:#1648d9;--muted:#526583;--line:#d7dfeb;--sky:#eef4ff;--good:#07634f;--bad:#944118}
*{box-sizing:border-box;min-width:0}body{margin:0;background:#f5f7fb;color:var(--ink);font:450 15px/1.5 Geist,system-ui,sans-serif}
.wrap{width:min(94%,1280px);margin:auto}h1,h2,h3,p{margin:0;overflow-wrap:anywhere}
header{background:white;border-bottom:1px solid var(--line)}header .wrap,.row,.nav,.stats,.actions,.bar{display:flex;gap:12px;align-items:center}
header .wrap,.row{justify-content:space-between}header .wrap{min-height:62px;font-weight:650}
.logo{display:flex;align-items:center;gap:10px;font-size:17px;letter-spacing:-.04em}
svg{color:var(--blue);flex:none}a{color:var(--blue);font-size:14px;text-underline-offset:4px}h1{font-size:clamp(32px,4vw,50px);letter-spacing:-.055em;line-height:1.08;font-weight:650;margin:25px 0 16px}
h2{font-size:clamp(22px,2.3vw,29px);line-height:1.2;letter-spacing:-.03em;font-weight:610;margin:12px 0 18px}
h3{font-size:16px;letter-spacing:-.02em;margin-bottom:5px}
p,small,summary,label,.note{color:var(--muted)}small,label,.note{font-size:13px}strong{font-weight:630}
button,input,select{font:inherit;color:inherit;background:white;border:1px solid #c5cfe0;border-radius:8px;padding:9px 12px}
button,summary,select{cursor:pointer}button{font-weight:550}button:enabled:hover,summary:hover{color:var(--blue);background:var(--sky)}
:focus-visible{outline:3px solid #3259ed;outline-offset:2px}button:disabled{opacity:.45;cursor:default}
.nav{gap:6px 18px;flex-wrap:wrap;border-bottom:1px solid #cbd6e4}
.nav button{background:none;border:none;border-radius:0;border-bottom:3px solid transparent;color:var(--muted);padding:8px 0}
.nav button[aria-pressed=true]{border-color:var(--blue);color:var(--blue)}.nav small{margin-left:5px;font-weight:500}
#intro{margin:14px 0;max-width:1060px}.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:16px}
.metric{border:1px solid var(--line);border-radius:12px;background:white;padding:12px 16px}.metric b{font-size:25px;font-weight:640;letter-spacing:-.04em}
.metric:first-child{background:var(--ink);color:white}.metric:first-child small{color:#dbe5ff}.track{height:6px;background:#e6ebf5;border-radius:3px;margin-top:6px}
.track i{display:block;height:100%;border-radius:3px;background:#4768cd}.metric:first-child .track{background:#445474}.metric:first-child i{background:#92caff}
.bar{flex-wrap:wrap;gap:10px}.bar label{flex:1 1 135px;font-weight:560}.bar label:first-child{flex:2 1 210px}.bar input,.bar select{display:block;width:100%;font-size:14px;margin-top:4px;height:42px}
.bar button{align-self:end;height:42px;font-size:14px}.layout{display:grid;grid-template-columns:32% 1fr;gap:16px;align-items:start;margin-top:16px}
aside,article{border:1px solid var(--line);border-radius:14px;background:white}
aside{overflow:hidden;position:sticky;top:10px}aside .row{padding:10px 14px;border-bottom:1px solid var(--line);font-size:13px}
#items{overflow:auto;max-height:min(65vh,680px);padding:3px;scrollbar-gutter:stable}
#items button{display:block;width:100%;padding:13px;border:0;border-bottom:1px solid #e4e9f2;border-radius:0;text-align:left;line-height:1.35;font-size:14px;overflow-wrap:anywhere}
#items button[aria-current=true]{background:var(--sky);box-shadow:inset 3px 0 var(--blue);color:#143996}
#items button:focus-visible{outline-offset:-3px}#items small{font-weight:500}
#items .row{padding:0;border:none;margin-bottom:6px}article{padding:clamp(14px,2vw,26px)}.actions{gap:6px}.actions button{font-size:13px;padding:7px 11px}
.tag{display:inline-block;border-radius:5px;padding:2px 7px;font-size:12px;font-weight:610;background:#edf1f8;color:#394e71}.good{color:var(--good);background:#dcf5eb}.bad{color:var(--bad);background:#fff0e4}
.expected{background:#fdf9ef;border:1px solid #ebe1cc;padding:14px 16px;border-radius:9px;margin-bottom:17px}
q{font:17px/1.45 Georgia,serif;display:block;margin-top:5px;overflow-wrap:anywhere}
.proof{padding:13px 0;border-top:1px solid var(--line)}.proof p{font-size:14px;margin-top:3px;white-space:pre-line}
.citation{border-left:2px solid #8dabea;padding-left:10px;margin:8px 0}
code{font:12px/1.5 Consolas,monospace;color:#455a7a}summary{font-size:14px;font-weight:550;padding:5px 0}details{margin-top:6px}
#story{white-space:pre-line;font:18px/1.55 Georgia,serif;color:var(--ink);padding:8px 0}.note{padding-top:12px;border-top:1px solid var(--line)}
footer{padding:20px 0 36px}.skip{position:absolute;left:-9999px}.skip:focus{left:8px;top:8px;background:white;padding:8px;z-index:2}
@media(max-width:800px){.layout{grid-template-columns:1fr}aside{position:static}#items{max-height:172px}.stats{grid-template-columns:1fr 1fr;gap:8px}.metric{padding:10px 12px}.metric .row{gap:4px;flex-wrap:wrap}.metric b{font-size:21px}.logo{font-size:15px}header a{font-size:13px}.bar label:first-child{flex-basis:100%}.nav{gap:0 14px}.nav button{font-size:14px}.row{flex-wrap:wrap}.metric{font-size:14px}.wrap{width:92%}}
@media(max-width:420px){.logo span{display:none}.nav small{margin-left:2px}.metric .row{display:block}.metric b{display:block}.bar label{flex-basis:120px}.bar label:nth-child(4){flex-basis:60%}}
</style></head><body>
<a class="skip" href="#detail">Skip to question</a>
<header><div class="wrap"><div class="logo"><svg width="30" height="26" viewBox="0 0 30 26" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 3Q8 1 15 5Q22 1 28 3V22Q21 20 15 24Q9 20 2 22ZM15 5V24"/></svg>Book Mode <span>· Language NCA 2.5</span></div><a href="Language%20NCA%202.5%20Book%20Mode.html">Open reader ↗</a></div></header>
<main class="wrap"><h1>Evidence inspector</h1>
<nav class="nav" id="nav" aria-label="Question set"></nav>
<p id="intro"></p><div class="stats" id="stats"></div>
<div class="bar">
<label>Find a question<input id="find" type="search" placeholder="Search by phrase or name"></label>
<label>Source<select id="source"></select></label>
<label id="typeLabel">Question type<select id="type"></select></label>
<label id="resultLabel">Outcome<select id="result"></select></label>
<button id="clear">Clear filters</button></div>
<div class="layout"><aside aria-label="Matching questions"><div class="row"><strong>Questions</strong><span id="count" role="status"></span></div><div id="items"></div></aside>
<article id="detail" tabindex="-1" aria-label="Selected question"></article></div>
<footer><p class="note">Offsets count UTF-16 units from zero, including the start and excluding the end. Paragraph numbers include headings. The marked and original texts have different offsets. Novel text is omitted.</p></footer>
</main>
<script type="application/json" id="data">PAYLOAD</script>
<script>
'use strict';
const $=id=>document.getElementById(id),data=JSON.parse($('data').textContent);
const names={stories:'Story holdout',markers:'Planted facts',natural:'Natural questions',review:'Action review',conversation:'Conversation'};
const modes={combined:'Combined',graph:'Graph',reset:'Chapter reset',search:'Retrieval only'};
const notes={
 stories:'Provisional results from ten independently written stories. All chapters were available before each conversation. Exact matches require the action, values and supporting sentences. The six gains over graph came from questions about causes.',
 markers:'These diagnostics check four facts inserted into each novel. Five questions per book test the answers and exact spans, including a two-step link. The reset comparison shows the last chapter alone.',
 natural:'These exploratory questions use the original novels. They have no answer key. Inspect what the reader returned and where it looked. No accuracy score is assigned.',
 review:'These questions were visible during development. Only the action is compared to the reference. A matching action can still have an incorrect answer or insufficient support. Example paragraph overlaps are shown for review.',
 conversation:'Three turns in Pride and Prejudice illustrate how a chapter cutoff changes the available evidence. The final follow-up depends on the preceding exchange. This is a demonstration, separate from the story holdout.'
};
const categories={identity:'Identity',direct:'Direct',multi:'Multiple sentences',causal:'Cause',missing:'Missing or ambiguous',time:'Time'};
const books={alice:'Alice’s Adventures in Wonderland',austen:'Pride and Prejudice'};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tag=(s,c='')=>'<span class="tag '+c+'">'+esc(s)+'</span>';
const exact=t=>t.exact?tag('Exact','good'):tag('Miss','bad');
const result=t=>esc(t.action)+(t.values.length?' · '+esc(t.values.join(', ')):'');
const locationOf=p=>'<code>Ch. '+p.chapter+' · ¶ '+p.paragraph+' · ['+p.start+', '+p.end+')</code>';
const citations=(ps,quotes=[])=>ps.map((p,i)=>'<div class="citation">'+locationOf(p)+(quotes[i]?'<q>'+esc(quotes[i])+'</q>':'')+'</div>').join('');
const leads=t=>t.top?.length?'<details><summary>Retrieved paragraphs ('+t.top.length+')</summary><p>Ranked leads, separate from cited evidence.</p>'+t.top.map((p,i)=>'<div><small>'+ (i+1)+'. </small>'+locationOf(p)+'</div>').join('')+'</details>':'';
const opts=(all,options)=>'<option value="">'+all+'</option>'+Object.entries(options).map(([k,v])=>'<option value="'+esc(k)+'">'+esc(v)+'</option>').join('');
let key='stories',rows=[],filtered=[],idx=0;
function metric(title,value,total){
 return '<div class="metric"><div class="row"><span>'+title+'</span><b>'+value+'<small> / '+total+'</small></b></div><div class="track"><i style="width:'+100*value/total+'%"></i></div></div>';
}
function configure(k){
 key=k;rows=data.groups[k];const story=k==='stories';
 for(const b of $('nav').children)b.setAttribute('aria-pressed',b.value===key);
 $('intro').textContent=notes[k];
 $('stats').innerHTML=story?Object.entries(modes).map(([m,title])=>metric(title,data.scores[m].exact,rows.length)).join(''):'';
 $('stats').hidden=!story;
 if(k==='markers')$('intro').textContent+=' All ten combined answers and citations matched.';
 if(k==='review')$('intro').textContent+=' '+rows.filter(t=>t.expectedAction===t.action).length+' of '+rows.length+' actions matched.';
 $('find').value='';
 $('source').innerHTML=opts(story?'All stories':'All novels',story?Object.fromEntries(Object.keys(data.stories).map(id=>[id,id])):Object.fromEntries(Object.entries(books).filter(([id])=>rows.some(t=>t.book===id))));
 $('typeLabel').hidden=!story;
 $('type').innerHTML=opts('All types',categories);
 $('result').innerHTML=opts('All outcomes',story?{hit:'Combined exact',miss:'Combined miss',wrong:'Incorrect answer',gain:'Gain over graph',change:'Mode disagreement'}:
   Object.fromEntries([...new Set(rows.map(r=>r.action))].map(x=>[x,x])));
 $('resultLabel').hidden=!story&&$('result').options.length===2;
 apply();
}
function apply(){
 const query=$('find').value.toLowerCase().trim(),source=$('source').value,type=$('type').value,filter=$('result').value;
 filtered=rows.filter(t=>{
  if(source&&source!==(t.book||t.id)||type&&t.category!==type)return false;
  if(![t.id,t.question,t.text,t.combined?.text,...t.values].join(' ').toLowerCase().includes(query))return false;
  if(!filter)return true;
  if(!t.combined)return t.action===filter;
  const c=t.combined;
  return {hit:c.exact,miss:!c.exact,wrong:c.action==='ANSWER'&&!c.content,gain:c.exact&&!t.graph.exact,
   change:Object.keys(modes).some(m=>t[m].exact!==c.exact)}[filter];
 });
 $('count').textContent=filtered.length+' of '+rows.length;
 $('items').innerHTML=filtered.map((t,i)=>{
  const status=t.combined?exact(t.combined):tag(t.action);
  const id=t.book?(t.book==='alice'?'Alice':'Austen'):t.id;
  return '<button data-id="'+i+'"><span class="row"><small>'+id+' · '+(t.category?categories[t.category]:t.id||'Turn '+t.turn)+'</small>'+status+'</span>'+esc(t.question)+'</button>';
 }).join('');
 $('items').scrollTop=0;show(0);
}
function panel(t){
 const desired='<section class="expected"><h3>Expected · '+result(t)+'</h3>'+(t.quotes.map(s=>'<q>'+esc(s)+'</q>').join('')||'<p>No supporting sentence required.</p>')+'</section>';
 const proof=Object.entries(modes).map(([k,label])=>{
   const a=t[k];
   return '<section class="proof"><div class="row"><h3>'+label+'</h3>'+exact(a)+'</div><strong>'+result(a)+'</strong><p>'+esc(a.text)+'</p>'+
    (citations(a.evidence,a.quotes)||'<small>No citation</small>')+leads(a)+'</section>';
 }).join('');
 return desired+'<details><summary>Read the full story · '+t.throughChapter+' chapters</summary><p id="story">'+esc(data.stories[t.id])+'</p></details><br>'+proof+
 '<p class="note">Chapter reset keeps only the last chapter. Retrieval alone always abstains. Its ten exact turns are the ten questions requiring UNKNOWN.</p>';
}
function novel(t){
 let body='<section class="expected"><h3>Reader · '+result(t)+'</h3>'+(t.text?'<p>'+esc(t.text)+'</p>':'')+'</section>';
 if(t.expectedAction)body+='<div class="row"><strong>Expected action · '+esc(t.expectedAction)+'</strong>'+tag(t.expectedAction===t.action?'Action matches':'Different action')+'</div><p>'+(t.overlap.length?t.overlap.filter(Boolean).length+' of '+t.overlap.length+' example paragraphs cited.':'No example paragraphs supplied.')+'</p><br>';
 body+='<section class="proof"><h3>Cited evidence</h3>'+(citations(t.evidence,t.quotes)||'<p>No citation returned.</p>')+'</section>';
 if(t.claims?.length>1)body+='<section class="proof"><h3>Evidence by claim</h3>'+t.claims.map(c=>'<p>'+esc(c.text)+'</p>'+citations(c.evidence)).join('')+'</section>';
 if(t.reset)body+='<section class="proof"><h3>Last chapter alone</h3>'+result({action:t.reset,values:t.resetValues})+'</section>';
 return body+leads(t);
}
function show(i,focus=false){
 idx=i;const t=filtered[i],a=$('detail');
 if(!t){a.innerHTML='<h2>No questions match</h2><p>Try a shorter phrase or clear the filters.</p>';return;}
 [...$('items').children].forEach((b,j)=>b.setAttribute('aria-current',j===i));
 const source=t.book?books[t.book]+(t.limit?' · Through chapter '+t.limit:''):t.id+' · '+categories[t.category];
 a.innerHTML='<div class="row"><small>'+esc(source)+' · Turn '+t.turn+'</small><div class="actions"><button id="prev" '+(!i?'disabled':'')+'>← Previous</button><button id="next" '+(i===filtered.length-1?'disabled':'')+'>Next →</button></div></div><h2>'+esc(t.question)+'</h2>'+(t.combined?panel(t):novel(t));
 $('prev').onclick=()=>show(i-1,'prev');$('next').onclick=()=>show(i+1,'next');
 if(focus){
  const el=$('items').children[i],box=$('items'),delta=el.getBoundingClientRect().top-box.getBoundingClientRect().top;
  if(delta<0||delta+el.offsetHeight>box.clientHeight)box.scrollTop+=delta;
  const target=$(focus);
  (target&&!target.disabled?target:a).focus({preventScroll:true});
  if(a.getBoundingClientRect().top<0||matchMedia('(max-width:800px)').matches)a.scrollIntoView({block:'start'});
 }
}
$('nav').innerHTML=Object.entries(names).map(([k,label])=>'<button value="'+k+'">'+label+'<small>'+data.groups[k].length+'</small></button>').join('');
$('nav').onclick=e=>{const b=e.target.closest('button');if(b)configure(b.value)};
$('items').onclick=e=>{const b=e.target.closest('button');if(b)show(+b.dataset.id,'detail')};
$('clear').onclick=()=>configure(key);
$('find').oninput=apply;
for(const id of ['source','type','result'])$(id).onchange=apply;
configure('stories');
</script>
</body></html>
"""


def build():
    font=base64.b64encode((ASSETS/'geist.woff2').read_bytes()).decode()
    payload=json.dumps(data(),separators=(',',':'),ensure_ascii=False).replace('<',r'\u003c')
    return PAGE.replace('FONT_DATA',font).replace('PAYLOAD',payload).encode('utf8')


if __name__=='__main__':
    out=ROOT/'study.html'
    html=build()
    if '--verify' in sys.argv:
        assert html==out.read_bytes()
    else:
        out.write_bytes(html)
    print(out.name,len(html),'bytes')
