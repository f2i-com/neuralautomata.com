"""Independent statements, chronological edits and XDB-backed two-hop retrieval."""
from collections import Counter,defaultdict
import gzip,json,random,re,tempfile
from pathlib import Path
import torch
from chat import execute
from history17 import snapshot
from reader17 import Reader17
from writer18 import Writer18,CUES
from writer19 import Writer19
from lnca.io import ROOT,write
from lnca.tokens import FIELDS,SOURCE,PERSON,GROUPS
from lnca.planner import EDGES
from lnca.tasks import question
from .worlds import NAMES
from .controls19 import run as controls
import xdb18

def read(path):return json.loads((ROOT/path).read_bytes())
CFG=read('eval/protocol19.json')

def worlds():
    rng=random.Random(CFG['seed'])
    clean=set(read('results/overlap19.json')['clean_ids'])
    for bundle in read('challenge19/panel.json'):
        f=bundle['field']
        for s in SOURCE:
            reg=dict(zip(rng.sample(NAMES,12),rng.sample(PERSON,12)))
            a,b,c,d,helper=list(reg)[:5]
            values=(b,a,c,d) if f in EDGES else rng.sample(GROUPS[f],4)
            for side,p in enumerate((a,b)):
                old,new=values[side],values[side+2]
                records=[]
                for k,year,v in zip(CFG['order'],CFG['years'],[old,new,new,old],strict=True):
                    text=bundle[k].format(p=p,v=v,article='an' if v=='artist' else 'a')
                    op=['WRITE',s,reg[p],f,reg.get(v,v)] if k in ('clear','aside') else None
                    records.append(dict(text=text,kind=k,year=year,gold=op,
                                        reversed=bundle[k].index('{v}')<bundle[k].index('{p}')))
                yield dict(id=bundle['id'],clean=bundle['id'] in clean,field=f,p=p,helper=helper,
                           source=s,reg=reg,records=records)

def inputs(rows):
    return [(x['text'],r['reg'],r['source'],x['year']) for r in rows for x in r['records']]

def predict(rows):
    items=inputs(rows)
    writer=Writer19(CFG['writer'])
    current=writer.details(items)
    old=Writer18(features=writer.features).details(items)
    replicas={seed:Writer19(seed,writer.features).details(items) for seed in CFG['replications']}
    for i,d in enumerate(current):
        x=rows[i//4]['records'][i%4]
        x['decision']=d
        x['predictions']={'1.8':old[i]['action'],'1.9':d['action'],
            'semantic':d['candidate'] if d['semantic'] and not d['veto'] else None,
            'add_old_veto':None if re.search(CUES,d['text'],re.I) else d['action'],
            'strict':d['action'] if d['scores']['assertion']>=.999 else None,
            **{f'seed{seed}':ds[i]['action'] for seed,ds in replicas.items()}}
    return writer,current

def persist(rows,writer,decisions):
    setup=[(r['helper']+' trusts '+r['p']+'.',r['reg'],r['source'],2006) for r in rows]
    batch=[]
    for i,(r,h) in enumerate(zip(rows,writer.details(setup),strict=True)):
        assert h['action']==['WRITE',r['source'],r['reg'][r['helper']],'trusts',r['reg'][r['p']]]
        batch.extend(dict(d,trial=i) for d in (h,*decisions[4*i:4*i+4]))
    with tempfile.TemporaryDirectory() as td:
        path=Path(td)/'isolated.json'
        stored=xdb18.apply_file(path,batch)
        reopened=xdb18.apply_file(path)
    expected=[{k:d[k] for k in ('text','year','trial','spans','action','approved')} for d in batch if d['action']]
    assert stored['events']==reopened['events']==[dict(e,seq=i) for i,e in enumerate(expected,1)]
    for r in rows:r['events']=[]
    for e in reopened['events']:rows[e['trial']]['events'].append([e['year'],*e['action']])
    return dict(submitted=len(batch),stored=len(expected),helpers=len(setup),held=len(batch)-len(expected),
                unwanted_stored=sum(int(x['gold'] is None and x['decision']['approved']) for r in rows for x in r['records']),
                reopened=True)

def recall(rows):
    prompts=[]
    for r in rows:
        q=question(r['helper'],['trusts',r['field']])
        prompts.extend(((f'As of {y}, ' if y else '')+q,r['reg']) for y in CFG['cuts'])
    reader=Reader17()
    results=[]
    for j in range(0,len(prompts),64):results.extend(reader.details(prompts[j:j+64],explain=False))
    for i,r in enumerate(rows):
        r['reads']=[]
        reg=r['reg']
        for j,y in enumerate(CFG['cuts']):
            d=results[4*i+j]
            plan,year=d['plan'],d['year']
            plan_ok=(plan==(reg[r['helper']],['trusts',r['field']]) and y==year and not d['ambiguous'])
            value=r['records'][0 if j<2 else 2]['gold'][-1]
            trace=execute(snapshot(r['events'],year),plan,reg.values()) if plan else []
            correct=(plan_ok and [s['value'] for s in trace]==[reg[r['p']],value] and
                     all(s['sources']==[r['source']] for s in trace))
            r['reads'].append(dict(question=prompts[4*i+j][0],plan=plan,year=year,trace=trace,expected=value,
                                   plan_ok=plan_ok,correct=correct))

def tally(rows):
    groups=defaultdict(lambda:defaultdict(Counter))
    confusion=defaultdict(Counter)
    frames=defaultdict(Counter)
    for r in rows:
        rec=r['records']
        scope='clean' if r['clean'] else 'seen'
        keys=['all',scope,scope+'.'+r['field']]
        if r['clean']:
            for x in rec:confusion[x['kind']][x['decision']['kind']]+=1
        for model in rec[0]['predictions']:
            c=Counter(trials=1)
            ok=[]
            for x in rec:
                gold=x['gold']
                op=x['predictions'][model]
                correct=gold==op
                ok.append(correct)
                c[x['kind']]+=int(correct)
                if gold:
                    c['correct']+=int(correct)
                    c['held']+=int(op is None)
                    c['wrong']+=int(op is not None and not correct)
                    if r['field'] in EDGES and x['reversed']:
                        c['reverse_n']+=1
                        c['reverse_ok']+=int(correct)
                else:c['unwanted']+=int(not correct)
            c['complete']=int(all(ok))
            c['aside_pair']=int(ok[1] and ok[2])
            c['source_pair']=int(ok[0] and ok[3])
            frames[r['id']][model]+=c['complete']
            for key in keys:groups[key][model].update(c)
        hits=[int(x['correct']) for x in r['reads']]
        for key in keys:
            groups[key]['reads'].update(trials=1,initial=hits[0],after_qualified=hits[1],after_aside=hits[2],
                latest=hits[3],complete=int(all(hits)),questions=4,plans=sum(x['plan_ok'] for x in r['reads']))
    for key in ['clean','all']:
        ids={r['id'] for r in rows if key=='all' or r['clean']}
        for model,t in groups[key].items():
            if model=='reads':continue
            t.update(frames=len(ids),perfect_frames=sum(frames[k][model]==8 for k in ids))
    return dict(groups=groups,confusion=confusion)

def evaluate():
    from freeze import verify
    verify()
    torch.set_num_threads(2)
    rows=list(worlds())
    assert len(rows)==576 and sum(r['clean'] for r in rows)==568
    writer,decisions=predict(rows)
    storage=persist(rows,writer,decisions)
    recall(rows)
    report=dict(storage=storage,controls=controls(writer),**tally(rows))
    return report,rows

if __name__=='__main__':
    report,rows=evaluate()
    write(ROOT/'results/score19.json',report)
    content=b''.join((json.dumps(r,ensure_ascii=False,separators=(',',':'))+'\n').encode() for r in rows)
    (ROOT/'results/traces19.jsonl.gz').write_bytes(gzip.compress(content,mtime=0))
    print(report['storage'])
    for k,c in report['groups']['clean'].items():print(k,dict(c))
    print(report['confusion'])
