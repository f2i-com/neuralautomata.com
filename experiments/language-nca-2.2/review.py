"""Create two anonymous response booklets from the frozen 2.2 reading plans."""
from pathlib import Path
from collections import Counter, defaultdict
import argparse, gzip, hashlib, json, random, subprocess

ROOT = Path(__file__).resolve().parent
OUT = ROOT/'review'
TRACE = ROOT/'results/blind.jsonl.gz'
PANEL = ROOT/'blind/panel.json'
RUNS = ROOT.parent/'language-nca-2.0/runs/main'
SIZES = ('5m', '10m', '25m', '50m')
METHODS = ('conversation', 'template', *SIZES)
SHEETS = ('reviewer-1', 'reviewer-2')
FIELDS = ('support', 'clarity', 'natural')
RUBRIC = """# Blind conversational reading review

Read the passage, earlier turns and current question. Rate the displayed reply, including any mistakes. Work independently and save a copy of the ratings file before closing the page. The page lets you import that file and resume later.

**Factual support** is 1 if every assertion follows from the passage, the reply takes the appropriate action and answers the intended question. A clarification must identify an ambiguity. An abstention must be warranted. Give 0 for a missing, invented, contradicted or unsupported claim, an empty reply, a changed subject or time, or an answer to a different question.

**Clarity** ranges from 1 for unintelligible to 3 for understandable but incomplete or awkward and 5 for an unambiguous, directly useful response.

**Naturalness** ranges from 1 for broken or mechanical wording to 3 for readable but stiff and 5 for a fluent conversational reply. Intermediate integer values are allowed. Rate style independently of support.

There are 100 prompts, each with six responses in shuffled order. Each item needs its own rating, including repeated strings. An empty reply receives 0 for support and 1 on both scales. Only complete triples of ratings are saved. Keep your own ratings private until both reviewers have finished.
"""
HTML = r"""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Passage review</title>
<style>
body{overflow-wrap:anywhere;max-width:760px;margin:auto;padding:30px 16px;color:#17233c;font:16px/1.55 system-ui}
header,.tools{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
input{max-width:100%}button,select{font:inherit;border:1px solid #a8b7d3;border-radius:7px;background:white;padding:6px 12px}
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
 if(!r.reply)box('reply').textContent='[Empty reply]';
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
  }else {
    delete ratings[code];
    box('progress').textContent=(i+1)+' / '+rows.length+' · '+Object.keys(ratings).length+' rated';
  }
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
  if(data.sheet!==form.sheet||!data.ratings||Array.isArray(data.ratings)||typeof data.ratings!=='object')throw Error();
  const codes=new Set(rows.map(r=>r.code));
  for(const [code,r] of Object.entries(data.ratings)){
   if(!codes.has(code)||Object.keys(r).length!==3||!keys.every(k=>(k==='support'?[0,1]:[1,2,3,4,5]).includes(r[k])))throw Error();
  }
  ratings=data.ratings;i=Math.max(0,rows.findIndex(r=>!ratings[r.code]));draw();
 }catch{alert('Choose a saved JSON file from this review.')}
};
draw();
</script></html>
"""

# Only the action and relation go into a frame prediction. The subject, value
# and candidates come from the same frozen graph plan for all four renderers.
DECODE = r"""
const fs=require('node:fs'),assert=require('node:assert/strict');
require('./viewer/reader.js');require('./viewer/logic.js');require('./viewer/net.js');
const {weights,plans,frames}=JSON.parse(fs.readFileSync(0,'utf8'));
(async()=>{
 const result={};
 for(const size of ['5m','10m','25m','50m']){
  let net;
  if(weights){
   const b=fs.readFileSync(weights[size]);
   net=await ReadingNet.load(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),fs.readFileSync('viewer/kernels.wasm'));
   assert.equal(net.cfg.size,size);assert.equal(net.cfg.precision,'int8');
  }
  const cache={};
  const raw=plans.map(p=>{
   const id=p.action+'|'+(p.relation||'');
   const f=cache[id]??=(net?net.caption(p.action,p.relation||''):frames[size][id]);
   return Logic20.draft(p,f);
  });
  result[size]={cache,raw};
 }
 process.stdout.write(JSON.stringify(result));
})().catch(e=>{console.error(e);process.exitCode=1});
"""


def read(p):
    return json.loads(p.read_bytes())


def check(cond, msg):
    if not cond:
        raise ValueError(msg)


def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def encode(x):
    return (json.dumps(x, indent=2, ensure_ascii=False, sort_keys=True)+'\n').encode()


def sources():
    panel = read(PANEL)
    rows = [json.loads(line) for line in gzip.open(TRACE)]
    check(len(rows) == sum(len(p['turns']) for p in panel) == 300, 'Changed trace count')
    items, index = [], 0
    for p in panel:
        history = []
        for n, t in enumerate(p['turns'], 1):
            r = rows[index]
            index += 1
            check((r['story'], r['turn'], r['gold']['question']) == (p['id'], n, t['question']), 'Turn mismatch')
            f = r['full']
            for method in ('template', 'decoder'):
                for key in ('action','relation','subject','values','candidates','evidence','route','state'):
                    check(f[key] == r[method][key], 'Unmatched rendering plan')
            plan = dict(action=f['action'], subject=f['subject'], relation=f['relation'],
                        value=', '.join(f['values']), candidates=f['candidates'])
            items.append(dict(plan=plan, id=p['id']+'/'+str(n), group=(p['family'], n),
                              context=dict(passage=p['text'], question=t['question'], history='\n'.join(history)),
                              conversation=f['text'], template=r['template']['text'], saved=r['decoder']['draft']))
            history.extend(['Question — '+t['question'], 'Reply — '+f['text']])
    return items


def select(items):
    # Sample across designs and positions without looking at correctness or wording.
    groups = defaultdict(list)
    for item in items:
        groups[item['group']].append(item)
    check(len(groups)==100 and {len(g) for g in groups.values()}=={3}, 'Expected 100 triples')
    rng = random.Random(220201)
    return [rng.choice([x for x in v if x['plan']['action']=='CLARIFY'] or v) for v in groups.values()]


def render(items, build):
    paths = {k:RUNS/(k+'-11')/'int8.bin' for k in SIZES}
    if build:
        hashes = {k:digest(p) for k,p in paths.items()}
        for k, p in paths.items():
            check(hashes[k] == read(p.parent/'exports.json')['int8']['sha'], 'Mismatched export '+k)
        check(hashes['5m']==digest(ROOT/'viewer/model.bin'), '5M weights disagree')
        frozen = dict(hashes=hashes)
    else:
        frozen=read(OUT/'frames.json')
    data=dict(plans=[x['plan'] for x in items],weights={k:str(p) for k,p in paths.items()} if build else None,
              frames=frozen.get('frames'))
    output=json.loads(subprocess.check_output(['node','-e',DECODE],cwd=ROOT,input=json.dumps(data).encode()))
    frozen['frames']={k:v['cache'] for k,v in output.items()}
    for i,x in enumerate(items):
        x['replies']={k:v['raw'][i] for k,v in output.items()}
        check(x['replies']['5m']==x['saved'], '5M draft changed at '+x['id'])
        for name in ('template','conversation'):
            x['replies'][name]=x[name]
    return frozen


def forms(chosen):
    identity, outputs = {}, {}
    for n,sheet in enumerate(SHEETS):
        rng=random.Random(222110+n)
        order=[(x,k) for x in chosen for k in METHODS]
        rng.shuffle(order)
        trials=[]
        for x,method in order:
            code=f'{rng.getrandbits(96):024x}'
            check(code not in identity,'Repeated review code')
            identity[code]=dict(sheet=sheet, turn=x['id'], method=method, action=x['plan']['action'])
            trials.append(dict(code=code, **x['context'],reply=x['replies'][method]))
        packet=dict(sheet=sheet,rows=trials)
        encoded=json.dumps(packet,ensure_ascii=True,separators=(',',':')).replace('<','\\u003c')
        outputs[sheet+'.html']=HTML.replace('__FORM__',encoded).encode()
    outputs['coordinator-key.json']=encode(identity)
    outputs['rubric.md']=RUBRIC.encode()
    return outputs


def packet(build=False):
    items=sources()
    chosen=select(items)
    frames=render(items,build)
    files=forms(chosen)
    files['frames.json']=encode(frames)
    files['manifest.json']=encode(dict(
        status='human ratings pending', plans=len(chosen), methods=len(METHODS), reviewers=len(SHEETS),
        ratings_per_reviewer=len(METHODS)*len(chosen), checked_5m_drafts=len(items),
        panel=digest(PANEL), traces=digest(TRACE), script=digest(Path(__file__)),
        runtime={k:digest(ROOT/'viewer'/k) for k in ['reader.js','logic.js','net.js','kernels.wasm']},
        actions=Counter(x['plan']['action'] for x in chosen),
        distinct_replies=Counter(str(len(set(x['replies'].values()))) for x in chosen),
        empty_drafts={k:sum(not x['replies'][k] for x in chosen) for k in METHODS},
        sha256={k:hashlib.sha256(v).hexdigest() for k,v in files.items()}))
    if build:
        OUT.mkdir(exist_ok=True)
        for name,b in files.items():
            (OUT/name).write_bytes(b)
    for name,b in files.items():
        # Public builds keep the coordinator mapping out of the distributed archive.
        if name=='coordinator-key.json' and not (OUT/name).exists():continue
        check((OUT/name).read_bytes()==b, 'Changed packet file '+name)
    return json.loads(files['manifest.json'])


def compare(identity,reviews):
    paired=defaultdict(dict)
    check(sorted(r.get('sheet','') for r in reviews)==list(SHEETS), 'Require one file from each reviewer')
    for review in reviews:
        for code,r in review['ratings'].items():
            info=identity.get(code)
            check(info and info['sheet']==review['sheet'], 'Review code is for a different sheet')
            check(set(r)==set(FIELDS) and all(type(r[k]) is int and
                  r[k] in ([0,1] if k=='support' else range(1,6)) for k in FIELDS), 'Invalid rating')
            paired[info['turn'],info['method']][review['sheet']]=r
    results={}
    for method in METHODS:
        pairs=[(r[SHEETS[0]],r[SHEETS[1]]) for (_,m),r in paired.items() if m==method and len(r)==2]
        summary=results[method]=dict(paired=len(pairs))
        for key in FIELDS:
            summary[key]=dict(
                mean=sum(a[key]+b[key] for a,b in pairs)/(2*len(pairs)) if pairs else None,
                disagreements=sum(a[key]!=b[key] for a,b in pairs),
                mean_absolute_gap=sum(abs(a[key]-b[key]) for a,b in pairs)/len(pairs) if pairs else None)
    return dict(status='complete' if all(x['paired']==100 for x in results.values()) else 'partial',
                counts={v['sheet']:len(v['ratings']) for v in reviews},results=results)


def test_comparison():
    # Scoring fixtures are kept in memory and never recorded as human results.
    identities={k:dict(sheet=k,turn='sample',method='template') for k in SHEETS}
    data=[dict(sheet=k,ratings={k:dict(support=i,clarity=5,natural=3)}) for i,k in enumerate(SHEETS)]
    result=compare(identities,data)
    check(result['results']['template']['support']['disagreements']==1,'Disagreement check')
    check(result['results']['conversation']['natural']['mean'] is None,'Missing rating check')
    for broken in ([data[0],data[0]],[data[0],dict(sheet=SHEETS[1],ratings=data[0]['ratings'])]):
        try:
            compare(identities,broken)
        except ValueError:
            pass
        else:
            raise ValueError('Accepted invalid pairing')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    group=parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--build',action='store_true')
    group.add_argument('--verify',action='store_true')
    group.add_argument('--ratings',nargs=2,type=Path)
    args=parser.parse_args()
    test_comparison()
    meta=packet(args.build)
    if args.ratings:
        print(json.dumps(compare(read(OUT/'coordinator-key.json'),[read(p) for p in args.ratings]),indent=2))
    else:
        print(meta['status'],meta['plans'],meta['ratings_per_reviewer'],meta['actions'])
