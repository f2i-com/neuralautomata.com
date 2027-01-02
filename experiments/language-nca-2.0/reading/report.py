"""Render an offline reading study from measured JSON artifacts. No network or model calls."""
import argparse
from collections import Counter
from html import escape
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SKILLS = [('extraction', 'Passage'), ('context', 'Dialogue context'), ('semantic', 'Meaning'),
          ('reasoning', 'Reasoning'), ('response', 'Raw reply')]
READERS = [('passage', 'Passage only'), ('plain', 'Plain store'), ('graph', 'Graph'),
           ('grid', 'Cellular grid'), ('hybrid', 'Grid + graph')]
NA = '<span class="na">Not run</span>'

def read(path,default=None):
    return json.loads(path.read_bytes()) if path.exists() else default

def text(v):
    if v is None or v=='':return NA
    if isinstance(v,(dict,list)):v=json.dumps(v,ensure_ascii=False)
    return escape(str(v))

def numeric(v):
    return isinstance(v,(float,int)) and not isinstance(v,bool) and math.isfinite(v)

def fmt(v,style='n'):
    if not numeric(v):return NA
    if style=='rate':return f'{v:.1%}'
    if style=='bytes':return f'<span title="{v:,} bytes">{v/1e6:,.2f} MB</span>'
    if style=='ms':return f'{v:,.2f} ms'
    return f'{v:,}'

def table(label,headers,rows):
    head=''.join('<th scope="col">'+text(h)+'</th>' for h in headers)
    body=''.join('<tr><th scope="row">'+row[0]+'</th>'+''.join('<td>'+v+'</td>' for v in row[1:])+'</tr>' for row in rows)
    return f'<div class="scroll" tabindex="0" role="region" aria-label="{escape(label)}"><table><thead><tr>{head}</tr></thead><tbody>{body}</tbody></table></div>'

def interval(r):
    pair=r.get('interval')
    if not (isinstance(pair,(list,tuple)) and len(pair)==2 and all(map(numeric,pair))):return NA
    return fmt(pair[0],'rate')+' – '+fmt(pair[1],'rate')

def model_name(r):return text(str(r['size']).upper())

def plot(rows):
    parts=[]
    for r in rows:
        v=r.get('mean')
        bar=''
        if numeric(v) and 0<=v<=1:
            bar=f'<rect fill="#174eff" width="{v*100:.4f}" height="8" rx="1"/>'
        parts.append(f'<div class="plot"><strong>{model_name(r)}</strong><svg role="presentation" viewBox="0 0 100 8" preserveAspectRatio="none"><rect width="100" height="8" fill="#edf1f8" rx="1"/>{bar}</svg><b>{fmt(v,"rate")}</b></div>')
    return '<figure><figcaption>Mean of the five reading scores</figcaption>'+''.join(parts)+'</figure>'

def browsers(folder):
    records=[artifact(folder,'browser-'+b+'.json') or {'browser':b} for b in ['chromium','firefox','webkit']]
    times=table('Desktop offline timings', ['Engine','Version','Cold start','Passage index','First reply','Median','95th percentile','Turns','Peak RSS estimate'],
        [[text(r['browser'].capitalize()),text(r.get('version'))]+[fmt(r.get(k),'ms') for k in ['cold_ms','index_ms','first_ms','median_ms','p95_ms']]+
          [fmt(r.get('n')),fmt(r.get('peak_rss_bytes'),'bytes')] for r in records])
    items=[]
    for r in records:
        if r.get('version'):
            model=r.get('model') or {}
            items.append('<li>'+text(r['browser'].capitalize())+' · '+text(model.get('model'))+' · '+text(model.get('precision'))+' · '+
                         text(model.get('backend'))+' · '+fmt(r.get('standalone_bytes'),'bytes')+' standalone file · '+
                         fmt(r.get('transfer_bytes'))+' network bytes · '+text(r.get('network_block'))+'</li>')
    return times+('<ul>'+''.join(items)+'</ul>' if items else '')

def size_cost(folder):
    values=artifact(folder,'sizes-browser.json')
    if not values:return '<p>'+NA+'</p>'
    records=[(key,values.get(key,{})) for key in ('5m','10m','25m','50m')]
    return table('Desktop costs by model size',['INT8 weights','Browser','File','Passage index','First reply','Median','95th percentile','Turns','Peak RSS estimate'],
        [[text(key.upper()),text(r.get('browser','').capitalize()+' '+r.get('version','') if r else None),fmt(r.get('weight_bytes'),'bytes')]+
         [fmt(r.get(k),'ms') for k in ['index_ms','first_ms','median_ms','p95_ms']]+
         [fmt(r.get('n')),fmt(r.get('peak_rss_bytes'),'bytes')] for key,r in records])

def failures(data):
    cards=[]
    for i,f in enumerate(data.get('failures') or [],1):
        cards.append(f'''<article id="failure-{i}"><h3><a href="#failure-{i}">Example {i}</a></h3>
        <blockquote>{text(f.get('passage'))}</blockquote><p><strong>{text(f.get('question'))}</strong></p>
        <dl><dt>Expected</dt><dd>{text(f.get('expected'))}</dd><dt>Observed</dt><dd>{text(f.get('actual'))}</dd>
        <dt>Cause</dt><dd>{text(f.get('reason'))}</dd></dl></article>''')
    return ''.join(cards) or '<p>No failure examples were supplied.</p>'

def seed_text(row):
    records=row.get('seeds') or []
    if not records:return NA
    return ' · '.join(text(item['seed'])+' / '+fmt(item.get('mean'),'rate') for item in records)

def panel_tables(rows):
    records=[]
    for row in rows:
        for name,panel in (row.get('panels') or {}).items():
            records.append([model_name(row),text(name)]+
                [fmt(panel.get(k),'rate') for k,_ in SKILLS]+[fmt(panel.get('mean'),'rate')])
    if not records:return ''
    return '<details><summary>Reading scores by panel</summary>'+table('Scores within each panel',
        ['Size','Panel']+[n for _,n in SKILLS]+['Mean'],records)+'</details>'

def error_table(rows):
    results=[]
    for r in rows:
        counts=Counter()
        for seed in r.get('seeds') or []:
            if isinstance(seed.get('errors'),dict):counts.update(seed['errors'])
        results.append(counts)
    headings=sorted(set().union(*(c.keys() for c in results))-{'passed'})
    if not headings:return ''
    return '<h3>First failed step</h3><p>Each trace contributes at most one error. Counts include repeated trials across seeds.</p>'+table('First failure per trace',
        ['Size','Passed']+[h.replace('_',' ').capitalize() for h in headings],
        [[model_name(r)]+[fmt(c[k] if c else None) for k in ['passed']+headings] for r,c in zip(rows,results)])

def ratio(hit,total):
    if not numeric(hit) or not numeric(total) or not total:return NA
    return f'{hit:,}/{total:,} · {hit/total:.1%}'

def artifact(folder,name):
    # Archived copies carry all portable JSON alongside the manifest.
    path=folder/name
    if path.exists():return read(path)
    return read(folder.parent/'results'/name,{})

def independent(folder):
    panel=artifact(folder,'independent.json')
    rules=artifact(folder,'rules-test.json').get('systems',{}).get('full',{})
    systems=panel.get('systems',{})
    if not systems:return '<section id="independent"><p>Independent stories · '+NA+'</p></section>'
    sections=[]
    for key,label in [('worker','5M INT8 worker'),('rules','Application rules alone')]:
        r=systems.get(key,{})
        sections.append(f"""<article><h3>{escape(label)}</h3><b>{ratio(r.get('exact'),r.get('turns'))}</b>
        <p>turns with the right answer and proof</p><strong>{ratio(r.get('completeDialogue'),panel.get('stories'))}</strong>
        <p>complete conversations</p></article>""")
    paired=panel.get('pair') or {}
    stricter=''
    audit=artifact(folder,'strict.json').get('independent',{})
    if audit:
        checked=lambda k:fmt((audit.get(k) or {}).get('correct'))
        strict_turns=fmt(panel.get('turns'))
        stricter=f"""<p>A stricter check of the same saved turns also requires the right relation when the answer is unknown. The worker score changes from {fmt(systems['worker'].get('exact'))} to <strong>{checked('worker')}/{strict_turns}</strong> and the rules score from {fmt(systems['rules'].get('exact'))} to <strong>{checked('rules')}/{strict_turns}</strong>. The candidate names in clarification requests were not graded.</p>"""
    return f"""<section id="independent">
    <p class="tag">Independent check · {fmt(panel.get('stories'))} synthetic stories</p>
    <h2>How well does it handle new writing?</h2>
    <p>On the generated test, the application rules alone scored {ratio(rules.get('correct'),rules.get('turns'))}. A separate set of independently written fictional stories proved much harder.</p>
    <div class="variants">{''.join(sections)}</div>
    <p>On these stories, both systems passed {fmt(paired.get('both'))} turns. Only the rules passed another {fmt(paired.get('rulesOnly'))}. Only the worker passed {fmt(paired.get('workerOnly'))}. Both missed {fmt(paired.get('neither'))}.</p>
    {stricter}
    <p class="hint">A complete conversation requires every turn to pass. The worker combines learned predictions with application rules. The generated test below uses a different writing process. Neither set measures real-world dialogue.</p></section>"""

def parity(folder):
    p=artifact(folder,'parity.json')
    if not p:return ''
    matrix=[]
    for r in p.get('rows',[]):
        diff=r.get('disagreements') or {}
        numeric_diff=r.get('numeric_vs_matching_weights') or {}
        matrix.append([model_name(r),text(r.get('precision','').upper()),ratio(r.get('correct'),r.get('turns')),
             fmt(r.get('delta_pp'))]+[fmt(diff.get(k)) for k in ['action','ids','spans','validated']]+
             [fmt(numeric_diff.get('outside_tolerance')),fmt(r.get('offline_bytes'),'bytes')])
    return f"""<details><summary>Full precision, 8-bit and 4-bit replay</summary>
    <p>Export checks use a fixed replay with seed {fmt(p.get('seed'))}. The four disagreement counts and the change in percentage points compare each export with the full-precision reference. The numeric check compares implementations with matching weights, using absolute tolerance {text(p.get('atol'))} and relative tolerance {text(p.get('rtol'))}.</p>
    {table('Export checks',['Size','Precision','Correct','Δ points','Actions','IDs','Spans','Validated text','Outside tolerance','Offline HTML'],matrix)}</details>"""

def grid_check(folder):
    g=artifact(folder,'grid-test.json')
    if not g:return ''
    baseline=g.get('baselines',{}).get('graph',{})
    matrix=[]
    for name,label in [('intact','Grid'),('hybrid_intact','Grid + graph'),('without_support','Supporting cell removed'),
                       ('without_other','Unrelated cell removed'),('shuffled','Shuffled grid')]:
        counts=g.get('counts',{}).get(name,{})
        cells=[counts.get(str(t),{}) for t in g['ticks']]
        matrix.append([text(label)]+[ratio(c.get('exact'),c.get('n')) for c in cells])
    return f"""<details><summary>Cellular controls with different update counts</summary>
    <p>On a separate set of {fmt(g.get('selected'))} queries the graph scored {ratio(baseline.get('exact'),baseline.get('n'))}. These tests isolate the grid with a single model and seed. They use a different sample from the full reader comparison.</p>
    {table('Cellular controls',['Control']+[str(t)+' updates' if t!=1 else '1 update' for t in g['ticks']],matrix)}</details>"""

def paired(data):
    pairs=data.get('paired') or {}
    if not pairs:return ''
    def points(v):return f'{100*v:+.2f}' if numeric(v) else NA
    matrix=[]
    for label,r in pairs.items():
        if isinstance(r.get('mean'),dict):r=r['mean']
        lo,hi=r.get('interval') or [None,None]
        name=label.replace('/', ' · ').replace(' minus ', ' − ')
        matrix.append([text(name),points(r.get('mean')),points(lo),points(hi)])
    return f"""<details><summary>Paired differences and 95% intervals</summary>
    <p>Values are percentage points. Reader differences use correct answers with proof. Model-size differences use the mean of the five reading scores. A negative value favours the second option.</p>
    {table('Paired differences in percentage points',['Comparison','Difference','Lower bound','Upper bound'],matrix)}</details>"""

def costs(data):
    trained=data.get('training') or {}
    if not trained:return ''
    matrix=[]
    for name,r in trained.items():
        minutes=r.get('seconds')
        matrix.append([text(name),fmt(r.get('tokens')),f'{minutes/60:.2f}' if numeric(minutes) else NA,fmt(r.get('peak_bytes'),'bytes')])
    return f"""<details><summary>Training time by seed</summary>{table('Training costs',['Size and seed','Tokens','Minutes','Peak GPU allocation'],matrix)}</details>"""

def render(manifest):
    manifest=Path(manifest)
    folder=manifest.parent
    conf=read(manifest)
    if not conf:raise FileNotFoundError(manifest)
    data=artifact(folder,'summary.json')
    lock=artifact(folder,'selection.json')
    available={str(r['size']).lower():r for r in data.get('rows',[])}
    rows=[]
    for key in ['5m','10m','25m','50m']:
        r=dict(available.get(key,dict(size=key)))
        if not r.get('parameters'):r['parameters']=conf.get('counts',{}).get(key,{}).get('total')
        rows.append(r)
    summary=table('Five experiments and dialogue success',['Size','Parameters','Runs']+[v for k,v in SKILLS]+['Mean','Full dialogue','False assertions','Correct abstentions','Human rating','Download','p95'],
        [[model_name(r),fmt(r.get('parameters')),fmt(r.get('n'))]+[fmt(r.get(k),'rate') for k,_ in SKILLS]+
          [fmt(r.get(k),'rate') for k in ['mean','dialogue','false_assertions','abstentions']]+[text(r.get('human_rating'))]+
          [fmt(r.get('download_bytes'),'bytes'),fmt(r.get('p95_ms'),'ms')] for r in rows])
    readers=table('Memory path comparisons',['Size']+[v for k,v in READERS],[
        [model_name(r)]+[fmt((r.get('readers') or {}).get(k),'rate') for k,v in READERS] for r in rows])
    seeds=table('Variability across training runs',['Size','Seed / mean per run','Seed spread (SD)','Reported 95% interval'],
        [[model_name(r),seed_text(r),fmt(r.get('seed_sd'),'rate'),interval(r)] for r in rows])
    dev={r['size']:r for r in lock.get('rows') or []}
    eligibility=table('Development results used to choose the model',['Size','Dev mean','Supported factual replies','Answerable turns covered','Qualified'],
        [[model_name(r),fmt(dev.get(r['size'],{}).get('mean'),'rate'),fmt(dev.get(r['size'],{}).get('support'),'rate'),
          fmt(dev.get(r['size'],{}).get('coverage'),'rate'),('Yes' if r['size'] in lock.get('qualified',[]) else 'No') if dev else NA] for r in rows])
    notes=''.join('<li>'+text(n)+'</li>' for n in data.get('notes') or [])
    selected=lock.get('selection',data.get('selection'))
    choice='Selected on development data · '+text(str(selected).upper()) if selected else ('Research only · No model selected' if lock or data else 'Selection pending')
    return f'''<!doctype html>
<html lang="en-AU"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="Language NCA 2.0 conversational reading experiments and offline measurements.">
<title>Conversational reading · Language NCA 2.0</title><style>{CSS}</style></head>
<body>
<header><div class="wrap row"><strong>Neural Automata</strong><a href="viewer/Language%20NCA%202.0.html">Open the offline lab →</a></div></header>
<main class="wrap">
<div class="lead"><div><p class="tag">Language NCA 2.0 / Conversational reading</p>
<h1>What happened to Midnight?</h1>
<p>Sarah moved from Maitland to Gosford. She owns a cat named Midnight. Can we say where the cat lives? That depends on one more sentence.</p></div>
<aside><p>“Midnight moved with her.”</p><p>Remove this sentence in the lab and ask where the cat went. Ownership alone cannot establish that Midnight moved.</p></aside></div>
<nav><a href="#independent">Independent stories</a><a href="#results">Scores</a><a href="#memory">Readers</a><a href="#errors">Examples</a><a href="#cost">Browser timing</a><a href="#method">Method</a></nav>
{independent(folder)}
<section id="results">
<p class="tag">{text(data.get('status','Results pending'))}</p><h2>Five tests on generated stories</h2>
<p class="selection">{choice}</p>
<p>A stricter scoring pass after the selection was locked rejects an “unknown” response about the wrong relation. It also rejects a claim that someone lives in a city when the only evidence says they stayed there. The original development scores still determine the model choice.</p>
{summary}
<p class="hint">Accuracy uses the full-precision graph reader. Each of the five scores has equal weight in the mean. False assertions are the fraction of factual replies that failed. Download counts the entire offline HTML with INT8 weights. Timing uses INT8 in Chromium. Missing measurements appear as “Not run”.</p>
<div class="split">{plot(rows)}
<dl><dt>Passage</dt><dd>All required facts extracted, without extra facts.</dd>
<dt>Dialogue context</dt><dd>Correct referent and action on a follow-up.</dd>
<dt>Meaning</dt><dd>Both sides of a meaning contrast understood.</dd>
<dt>Reasoning</dt><dd>Correct answer with supporting evidence.</dd>
<dt>Raw reply</dt><dd>Complete, supported wording before any fallback. The model predicts two tokens for the action and relation. Program code fills the names, facts and sentence pattern.</dd></dl></div>
{panel_tables(rows)}
<h3>How much do runs differ?</h3>{seeds}
<p>Different seeds change the initial weights and the training examples’ order. An interval summarises uncertainty conditional on the runs used. Related questions from a single world share a common story.</p>
</section>
<section id="memory"><h2>Which reader helps?</h2>
<p>These percentages measure correct answers with supporting evidence. The passage reader sees the original text. The plain store looks up one fact. The graph follows typed links. The grid updates nearby cells. The hybrid starts with graph candidates and ranks them with the grid.</p>
{readers}
<p>The graph finds the candidates before the hybrid uses the grid. Evidence for a grid advantage would require paired comparisons on unfamiliar stories, proof checks and measurements of time and memory.</p>{paired(data)}{grid_check(folder)}</section>
<section id="errors"><h2>Trace an error to the passage</h2>
<p>The same city can be someone’s workplace, current home or intended destination. A correct place name with the wrong relation still fails.</p>
{failures(data)}{error_table(rows)}</section>
<section id="cost"><h2>Desktop browser measurements</h2>
<p>These tests time the local worker. Cold start includes loading the page and reading the sample. The first reply is measured separately. After ten warm-up questions, the next 100 replies determine the median and 95th percentile. Each time includes sending the question to the worker and receiving the structured reply.</p>
<h3>Offline lab</h3>{browsers(folder)}
<h3>Changing the model size</h3>
<p>Each size uses the same source worker and the INT8 checkpoint from seed 11. The worker receives the local file in place of the default weights. Five questions about Sarah and Midnight repeat in order, using the graph reader and template replies. The file column counts the model weights alone.</p>
{size_cost(folder)}
<p class="hint">Decimal MB. Where available, sampled resident memory sums child processes, including the browser and automation driver. Shared pages may count more than once. Browser layout at mobile widths establishes layout only. Physical mobile timing was not run.</p>{parity(folder)}</section>
<section id="method"><h2>How to read these results</h2>
<h3>Development selection</h3><p>{text(conf.get('selection'))} The development targets are {fmt(conf.get('minimum_support'),'rate')} factual support and {fmt(conf.get('minimum_coverage'),'rate')} coverage, with no unapproved writes in the regression tests. The offline lab uses one checkpoint for demonstration even if no candidate qualifies.</p>
{eligibility}{costs(data)}
<p class="hint">Unauthorised writes in the qualification checks · {fmt(lock.get('unauthorised_writes'))}</p>
<p>Training schedule · {fmt(conf.get('steps'))} updates per scheduled run · batch {fmt(conf.get('batch'))}. The reader keeps its weights frozen during conversation. Saved records require a separate review.</p>
<p>Generated worlds are synthetic. The visible Sarah story is a development example. Passing it does not measure transfer to new writing. The earlier approval studies test a different task.</p>
<p>Human ratings of support, clarity and naturalness are pending. Automatic checks cannot replace those judgements.</p>
{'<ul>'+notes+'</ul>' if notes else ''}
<p class="hint">Rebuild with <code>python -m reading.report --manifest runs/manifest.json</code>. Use <code>results/manifest.json</code> for an archived copy. The report reads the local summary, training manifest and desktop benchmark files.</p></section>
</main><footer class="wrap row"><span>Neural Automata · Language NCA 2.0</span><a href="#results">Back to scores ↑</a></footer></body></html>
'''

CSS="""
*{box-sizing:border-box}html{scroll-padding:20px}
body{margin:0;color:#142034;background:#f9fbff;font:16px/1.6 'Segoe UI',system-ui,sans-serif;letter-spacing:-.012em}
.wrap{width:min(92%,1120px);margin:auto}.row{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap}
header{background:white;border-bottom:1px solid #dbe4ef}header .wrap,footer.wrap{padding:17px 0}
header strong{font-size:19px;letter-spacing:-.045em}a{color:#1444d0;font-weight:570;text-underline-offset:4px}
header a,nav a{text-decoration:none}a:hover{text-decoration:underline}
h1,h2,h3,figure,blockquote,p,dl,dd{margin:0}h1,h2,h3{line-height:1.12;font-weight:650;letter-spacing:-.045em;text-wrap:balance}
h1{font-size:clamp(39px,5.4vw,67px);max-width:15ch;margin-bottom:20px}
h2{font-size:clamp(28px,4vw,41px);margin-bottom:16px}h3{font-size:23px;margin:26px 0 12px}
p{max-width:75ch;margin-bottom:15px;color:#3a4e68}.tag{color:#1641bf;font:600 13px/1.5 ui-monospace,monospace;letter-spacing:0}
.lead,.split{display:grid;grid-template-columns:1.45fr 1fr;align-items:center;gap:clamp(18px,4vw,54px)}
.lead{padding:clamp(26px,5vw,66px) 0 35px}.lead div>p:last-child{font-size:19px;max-width:50ch}
aside,article,figure{padding:clamp(18px,3vw,32px);border-radius:16px;background:white;border:1px solid #d6e1ee}
aside{background:#edf3ff;border-color:#dee7fb}aside p:first-child{color:#0a38b6;font:24px/1.35 Georgia,serif}
aside p:last-child,article p:last-child,section p:last-child{margin:0}
nav{display:flex;gap:9px 25px;flex-wrap:wrap;border-block:1px solid #d6e1ee;padding:16px 0}nav,footer{font-size:14px}
section{padding:40px 0;border-bottom:1px solid #d6e1ee}
.selection{font-weight:600;color:#1444d0}
.scroll{max-width:100%;overflow:auto;border:1px solid #d6e1ee;border-radius:12px;background:white;margin:18px 0}
table{border-collapse:collapse;width:100%;font:14px/1.45 'Segoe UI',system-ui,sans-serif;font-variant-numeric:tabular-nums}
td,th{border-bottom:1px solid #e2eaf4;padding:12px;white-space:nowrap;text-align:right}
thead{background:#edf3ff}th{text-align:right;font-weight:590}
th:first-child{text-align:left;position:sticky;left:0;background:white}thead th:first-child{background:#edf3ff}
tbody tr:last-child>*{border-bottom:0}.na,.hint{color:#536379;font-size:13px}
.split{margin:28px 0}dl{display:grid;grid-template-columns:auto 1fr;gap:10px 16px;font-size:15px}
dt{font-weight:600}dd{color:#40516a;overflow-wrap:anywhere}figcaption{font-weight:620;margin-bottom:18px}
.plot{display:grid;grid-template-columns:38px 1fr 70px;gap:10px;align-items:center;margin-top:15px;font-size:15px;font-variant-numeric:tabular-nums}
.plot svg{width:100%;height:16px}.plot b{text-align:right}
article{margin-top:15px;overflow-wrap:anywhere}article h3{margin-top:0;font-size:17px}blockquote{border-left:3px solid #80a6ff;padding-left:15px;max-width:74ch;white-space:pre-wrap;margin:14px 0}
.variants{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:12px 0 20px}
.variants article{margin:0;padding:20px;border-radius:14px;background:#eef3ff;border:1px solid #cddfff}
.variants b{font-size:clamp(24px,3vw,34px);color:#1545c6;letter-spacing:-.045em;line-height:1.2}
.variants p:last-child{margin:0}
summary{font-weight:600;color:#1641bf;cursor:pointer;padding:8px 0}code,li{overflow-wrap:anywhere}li{margin:8px 0}
@media(max-width:730px){.split,.lead,.variants{grid-template-columns:1fr}.wrap{width:91%}dl{grid-template-columns:1fr;gap:4px}dd{margin-bottom:8px}section{padding:30px 0}th,td{padding:10px}}
"""

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--manifest',type=Path,default=ROOT/'runs/manifest.json')
    parser.add_argument('--out',type=Path,default=ROOT/'study.html')
    args=parser.parse_args()
    if args.manifest==ROOT/'runs/manifest.json' and not args.manifest.exists():args.manifest=ROOT/'results/manifest.json'
    args.out.write_text(render(args.manifest),encoding='utf8',newline='\n')
    print(args.out)

if __name__=='__main__':main()
