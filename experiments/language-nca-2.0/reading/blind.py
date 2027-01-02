"""Generate anonymous, independently shuffled forms for human comparison of raw replies."""
from argparse import ArgumentParser
from pathlib import Path
from random import Random
import json,hashlib
from collections import Counter, defaultdict

SIZES=('5m','10m','25m','50m')
METHODS=(*SIZES,'template')
ACTIONS=('ANSWER','UNKNOWN','CLARIFY','UNSUPPORTED')
RUBRIC="""# Blind conversational reading review

Read the passage, earlier dialogue and current question. Rate the reply as shown, including any errors. Save a copy of your ratings before closing the page. Each reviewer works independently. Do not compare notes until both have returned all ratings.

**Factual support** is 1 if every assertion follows from the text and the reply takes the appropriate action. A clarification must identify the ambiguity. An abstention must be warranted. Give 0 for an invented, contradicted, missing or unsupported claim, a changed subject or time, or an answer to a different question.

**Clarity** ranges from 1 for unintelligible to 3 for understandable but incomplete or awkward and 5 for an unambiguous, directly useful response.

**Naturalness** ranges from 1 for broken or mechanical wording to 3 for readable but stiff and 5 for a fluent conversational reply. Intermediate values are allowed. Rate style independently of support.

This packet contains 100 prompts, each with five candidate responses. Some strings coincide. Rate every response in its own context. Do not infer identity from response order.

## Coordinator

Give each reviewer only their own anonymous HTML file and this rubric. The identity key stays private until reviews close. Collect each reviewer's downloaded JSON file, then run the comparison command in the study. Counts and disagreements include only paired ratings. Do not use automatic scores as a substitute for missing reviews.
"""
HTML="""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Passage review</title>
<style>
body{max-width:760px;margin:auto;padding:30px 16px;color:#17233c;font:16px/1.55 system-ui}
header,.tools{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
button,select{font:inherit;border:1px solid #a8b7d3;border-radius:7px;background:white;padding:6px 12px}
button{cursor:pointer;color:#123bbb}button:disabled{color:#999}
h2{font-size:15px;color:#415371;margin:20px 0 0}p{white-space:pre-wrap;margin:5px 0 14px}
#reply{padding:18px;background:#eff5ff;border-left:4px solid #2552bd}
label{display:flex;align-items:center;gap:10px}small{color:#40506e}
</style>
<header><strong id="progress"></strong><button id="prev">Previous</button><button id="next">Next</button><button id="export">Save ratings</button></header>
<h2>Passage</h2><p id="passage"></p>
<div id="context"><h2>Earlier turns</h2><p id="history"></p></div>
<h2>Question</h2><p id="question"></p>
<h2>Reply</h2><p id="reply"></p>
<div class="tools"><label>Supported <select id="support"></select></label><label>Clear <select id="clarity"></select></label><label>Natural <select id="natural"></select></label></div>
<small>Support 0 or 1. For clarity and naturalness use 1 (poor) to 5 (excellent). Use the accompanying rubric. This page keeps ratings in this tab. Save them before closing.</small>
<p>Resume from a saved review <input id="import" type="file" accept=".json"></p>
<script>
'use strict';
const form=__FORM__, box=id=>document.getElementById(id), keys=['support','clarity','natural'];
const rows=form.rows;
let i=0, ratings={};
function draw(){
 const r=rows[i];
 box('progress').textContent=(i+1)+' / '+rows.length+' · '+Object.keys(ratings).length+' rated';
 for(const k of ['passage','history','question','reply'])box(k).textContent=r[k]||'';
 box('context').hidden=!r.history;
 for(const k of keys)box(k).value=ratings[r.code]?.[k]??'';
 box('prev').disabled=i===0;
 box('next').disabled=i===rows.length-1;
}
for(const key of keys){
 const el=box(key);
 for(const n of (key==='support'?['',0,1]:['',1,2,3,4,5]))el.add(new Option(n===''?'—':n,n));
 el.onchange=()=>{
  const code=rows[i].code;
  if(keys.every(k=>box(k).value!=='')){
    ratings[code]=Object.fromEntries(keys.map(k=>[k,+box(k).value]));
    box('progress').textContent=(i+1)+' / '+rows.length+' · '+Object.keys(ratings).length+' rated';
  }else delete ratings[code];
 };
}
box('prev').onclick=()=>{if(i>0){i--;draw()}};
box('next').onclick=()=>{if(i+1<rows.length){i++;draw()}};
box('export').onclick=()=>{
 const a=document.createElement('a'),blob=new Blob([JSON.stringify({sheet:form.sheet,ratings},null,2)],{type:'application/json'});
 a.href=URL.createObjectURL(blob);a.download=form.sheet+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
};
box('import').onchange=async()=>{
 try{
  const data=JSON.parse(await box('import').files[0].text());
  if(data.sheet!==form.sheet||!data.ratings)throw Error();
  ratings=data.ratings;i=Math.max(0,rows.findIndex(r=>!ratings[r.code]));draw();
 }catch{alert('Choose a saved JSON file from this review.')}
};
draw();
</script></html>
"""
def save(path,obj):
    path.write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n',encoding='utf8',newline='\n')

def sample(rows):
    valid=[]
    ids=set()
    for row in rows:
        if row['id'] in ids:raise ValueError('Repeated turn identifier')
        ids.add(row['id'])
        if row['action'] not in ACTIONS:raise ValueError('Unknown reply action')
        if not isinstance(row['template'],str) or any(not isinstance(row.get('raw',{}).get(k),str) for k in SIZES):
            raise ValueError('Supply the frozen template and raw outputs from all four sizes.')
        valid.append(row)
    if len(valid)<100:raise ValueError('Need 100 distinct complete plans.')
    if len(valid)==100:return valid
    decks=defaultdict(list)
    for row in valid:decks[row['action']].append(row)
    rng=Random(20100)
    for k in ACTIONS:rng.shuffle(decks[k])
    result=[]
    while len(result)<100:
        for k in ACTIONS:
            if decks[k]:result.append(decks[k].pop())
            if len(result)==100:break
    return result

def write_packet(rows,out):
    """All outputs for each turn must have been decoded from the same frozen plan."""
    out=Path(out)
    out.mkdir(parents=True,exist_ok=True)
    rows=sample(rows)
    identity={}
    for n in [1,2]:
        sheet=f'reviewer-{n}'
        rng=Random(2027100+n)
        order=list(range(len(rows)));rng.shuffle(order)
        trials=[]
        for index in order:
            row=rows[index]
            methods=list(METHODS);rng.shuffle(methods)
            for method in methods:
                code=f'{rng.getrandbits(64):016x}'
                response=row['template'] if method=='template' else row['raw'][method]
                trials.append(dict(code=code,passage=row['passage'],question=row['question'],history=row.get('history',''),reply=response))
                identity[code]=dict(sheet=sheet,turn=row['id'],method=method,action=row['action'])
        encoded=json.dumps(dict(sheet=sheet,rows=trials),ensure_ascii=True,separators=(',',':')).replace('<','\\u003c')
        (out/(sheet+'.html')).write_text(HTML.replace('__FORM__',encoded),encoding='utf8',newline='\n')
    save(out/'coordinator-key.json',identity)
    (out/'rubric.md').write_text(RUBRIC,encoding='utf8',newline='\n')
    result=dict(status='human ratings pending',plans=len(rows),methods=len(METHODS),reviewers=2,
                ratings_per_reviewer=len(METHODS)*len(rows),actions=Counter(r['action'] for r in rows),
                plan_hash=hashlib.sha256(json.dumps(rows,sort_keys=True,ensure_ascii=False).encode()).hexdigest())
    save(out/'manifest.json',result)
    return result

def compare(folder,files):
    key=json.loads((folder/'coordinator-key.json').read_bytes())
    data=defaultdict(dict)
    seen=set()
    for path in files:
        item=json.loads(path.read_bytes())
        sheet=item['sheet']
        if sheet in seen or sheet not in ('reviewer-1','reviewer-2'):raise ValueError('Expected two different review sheets.')
        seen.add(sheet)
        for code,rating in item['ratings'].items():
            m=key[code]
            if m['sheet']!=sheet:raise ValueError('Wrong response for this reviewer')
            if rating['support'] not in [0,1] or any(rating[k] not in range(1,6) for k in ('clarity','natural')):
                raise ValueError('Rating outside the rubric')
            data[m['turn'],m['method']][sheet]=rating
    summary={}
    for k in METHODS:
        vals=[list(v.values()) for (t,m),v in data.items() if m==k and len(v)==2]
        summary[k]={'paired':len(vals)}
        for feature in ('support','clarity','natural'):
            summary[k][feature]=dict(mean=sum(a[feature]+b[feature] for a,b in vals)/(2*len(vals)) if vals else None,
                            disagreements=sum(a[feature]!=b[feature] for a,b in vals))
    save(folder/'reviewed.json',summary)
    return summary
if __name__=='__main__':
    p=ArgumentParser()
    p.add_argument('--input',type=Path,default=Path('runs/blind-source.json'))
    p.add_argument('--out',type=Path,default=Path('review'))
    p.add_argument('--ratings',type=Path,nargs=2)
    cfg=p.parse_args()
    if cfg.ratings:print(compare(cfg.out,cfg.ratings))
    else:
        data=json.loads(cfg.input.read_bytes())
        print(write_packet(data if isinstance(data,list) else data['rows'],cfg.out))
