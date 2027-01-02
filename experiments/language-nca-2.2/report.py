"""Rebuild the local reading study from archived predictions."""
from pathlib import Path
from html import escape
from string import Template
import gzip,json
ROOT=Path(__file__).resolve().parent
def read(file):return json.loads((ROOT/file).read_bytes())
def result(name):return read('results/'+name+'.json')
def trace(name):
    with gzip.open(ROOT/('results/'+name+'.jsonl.gz'),'rt',encoding='utf8') as f:
        return [json.loads(l) for l in f]
def table(head,rows):
    def tr(cells,tag):return '<tr>'+''.join(f'<{tag}>'+escape(str(c))+f'</{tag}>' for c in cells)+'</tr>'
    return '<div class="table" tabindex="0"><table><thead>'+tr(head,'th')+'</thead><tbody>'+''.join(tr(row,'td') for row in rows)+'</tbody></table></div>'
def pct(x):return f'{100*x:.1f}%'
def explorer():
    records=[]
    for panel in ['stress','blind','conversation','travel','archive']:
        stories={s['id']:s['text'] for s in read('passages/'+panel+'.json')}
        earlier=trace(panel) if panel!='stress' else []
        for i,row in enumerate(trace('extra-'+panel)):
            g=row['gold']
            def reply(key):
                x=row.get(key) or earlier[i][key]
                return [x['text'],x['sentences'],x['exact'],x['action'],x.get('learned',False)]
            records.append([panel,row['story'],row['turn'],stories[row['story']],g['question'],g.get('category') or g.get('relation','other'),
               ', '.join(g.get('values',[])) or g.get('value') or g['action'],g['sentences'],
               reply('previous'),reply('without'),reply('supervised'),reply('mini'),reply('preview')])
    return json.dumps(records,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')
def render():
    d=result('dialogues')['panels'];b=d['blind']
    exp=result('extension')['panels'];x=exp['stress'];r=x['runs']
    assert b['runs']['mini']['exact']==294 and r['preview']['exact']==247
    assert b['runs']['without']['exact']==294 and d['conversation']['runs']['mini']['exact']==144
    sizes=result('sizes-browser')
    cap=result('capacity')
    old=cap['rows']
    samples=[]
    for k,label in [('previous','2.1'),('without','2.2 without verifier'),('supervised','2.2 with ordinary training'),('mini','2.2 Mini'),('preview','Preview')]:
        m=r[k]
        samples.append([label,m['exact'],m['answered'],m['wrong'],m['complete']])
    stress=table(['Reader','Exact / 288','Replies','Wrong content','Complete / 96'],samples)
    grid=table(['Reader','Exact / 300','Replies','Wrong content'],[[n]+[b['runs'][key][f] for f in ('exact','answered','incorrectContent')] for key,n in [('passage','Passage scan'),('plain','Single step'),('grid','Four-tick grid'),('hybrid','Grid and graph'),('full','2.2 graph')]])
    cases=[('blind','Fresh conversations'),('conversation','2.1 unfamiliar wording'),('travel','2.1 pet travel'),('archive','2.0 conversations')]
    panels=table(['Panel','Turns','2.1','Mini','Preview¹'],[[label,d[key]['runs']['mini']['turns'],d[key]['runs']['previous']['exact'],d[key]['runs']['mini']['exact'],exp[key]['runs']['preview']['exact']] for key,label in cases])
    roles=result('roles')['counts']['overall']
    flips=table(['Training','Kept true','Accepted reverse','Both right'],[[label]+[f'{roles[key][k]:,}' for k in ['kept','acceptedReverse','bothCorrect']] for key,label in [('supervised','Ordinary'),('matched','With swapped pairs')]])
    generated=result('generated')['results']['scores']
    skills=table(['Reader','Facts','Context','Pairs','Proof','Replies¹','Mean'],[[label]+[pct(generated[k]['overall'][s]) for s in ['extraction','context','semantic','reasoning','response','mean']] for k,label in [('baseline','2.1'),('mini','Mini')]])
    reference=table(['2.0','Facts','Context','Pairs','Proof','Raw','Mean','Dialogue','False','MB','p95 ms'],[[o['size'].upper()]+[pct(o[k]) for k in ('extraction','context','semantic','reasoning','response','mean','dialogue','false_assertions')]+[f"{o['download_bytes']/1e6:.2f}",round(o['p95_ms'],1)] for o in old])
    costs=table(['Base size','1,536 steps','8,192 steps','2.2 MB','p95 ms'],[[k.upper(),v['short']['exact'],v['extended']['exact'],f"{sizes[k]['package_bytes']/1e6:.2f}",round(sizes[k]['p95_ms'],1)] for k,v in cap['duration'].items()])
    perf=[]
    for engine in ['chromium','firefox','webkit']:
        for build,title in [('browser','Full'),('mini','Mini'),('preview','Preview')]:
            row=result(build+'-'+engine)
            perf.append([('WebKit' if engine=='webkit' else engine.title())+' '+title]+[f"{row[k]:.1f}" for k in ('cold_ms','index_ms','first_ms','median_ms','p95_ms')]+[round(row['peak_rss_bytes']/1e6)])
    speed=table(['Offline app','Start','Index','First','Median','p95','Peak MB'],perf)
    graphs=[]
    for k,label in [('previous','2.1'),('mini','Mini'),('preview','Preview')]:
        v=r[k]['exact']
        graphs.append(f'<div class="bar"><span>{label}</span><meter min="0" max="288" value="{v}" aria-label="{label}"></meter><b>{v} / 288</b></div>')
    return Template((ROOT/'study.template').read_text('utf8')).substitute(stress=stress,grid=grid,panels=panels,flips=flips,skills=skills,reference=reference,costs=costs,speed=speed,graphs=''.join(graphs),records=explorer())
if __name__=='__main__':
    (ROOT/'study.html').write_text(render(),encoding='utf8',newline='\n')
