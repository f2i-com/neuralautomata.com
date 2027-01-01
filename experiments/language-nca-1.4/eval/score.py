"""Frozen matched-world evaluation, order controls and older regressions."""
from collections import Counter
import argparse,json,gzip,random,subprocess
import numpy as np
import torch
from chat import execute
from flex import Expanded
from freeze import check
from syntax13 import Reader13,Lexicon
from policy14 import Reader14,ORDER,GATE,THRESHOLD
DEFAULT='1.4'
from lnca.tokens import ROOT,PERSON,SOURCE,GROUPS
from lnca.cells import Grid
from lnca.runtime import exact
from lnca.tasks import question
from lnca.io import write,digest
from .worlds import paired,middle,registry,event,step,blind
from .archive_worlds import worlds
OUT=ROOT/'results'
PRIMARY=['1.3',DEFAULT,'flat','ungated','reverse']

def load(k):return json.loads((ROOT/k).read_bytes())

def sample(path,seed):
    r=random.Random(seed)
    result=[]
    for item in load(path):
        name=item['start']
        reg=registry(r,name)
        start=reg[name]
        x=dict(id=item['id'],question=item['question'],registry=reg)
        if 'reason' in item:
            result.append(dict(**x,gold=None,reason=item['reason']))
            continue
        fields=item['fields']
        n=len(fields)-1
        slots=r.sample([p for p in PERSON if p!=start],11)
        values=r.sample(GROUPS[fields[-1]],2)
        src=r.choice(SOURCE)
        paths=[]
        for j in [0,1]:
            lane=[start]+slots[n*j:n*(j+1)]
            paths.append([event(src if i==0 else r.choice(SOURCE),p,f,v) for i,(p,f,v)
                          in enumerate(zip(lane,fields,lane[1:]+[values[j]],strict=True))])
        facts=paths[0]+paths[1][1:]
        r.shuffle(facts)
        result.append(dict(**x,category=item.get('category','earlier'),gold=(start,fields),standard=question(name,fields),
                           events=facts,changes=[None,paths[1][0]],oracle=[[step(e) for e in path] for path in paths]))
    return result

def examples(cfg):
    proto=load('eval/protocol.json')
    fresh=sample('challenge/panel.json',cfg['seed_worlds'])
    assert len(fresh)==144 and sum(x['category']=='reorder' for x in fresh)==76
    standard=[dict(r,question=r['standard']) for r in fresh]
    extra=sample('replication/panel.json',cfg['replication_seed'])
    negatives=sample('replication/unsupported.json',cfg['replication_seed']+1)
    assert len(extra)==72 and sum(x['category']=='reorder' for x in extra)>=30 and len(negatives)==48
    return dict(replica=extra,negatives=negatives,fresh=fresh,canonical=standard,unsupported=sample('challenge/unsupported.json',140982),
                v13=sample('fixtures/v13/panel.json',130981),v13negative=sample('fixtures/v13/unsupported.json',130982),
                early=sample('fixtures/fresh.json',121478),late=sample('fixtures/round2-panel.json',75231),
                prior=list(blind(proto)),pairs=list(paired(proto)),middle=list(middle()),
                archive=[dict(id=w['world'],registry=w['q'][2],question=w['q'][1],gold=w['plan'])
                         for w in list(worlds('test'))[::5]])

def predict(rows,cfg):
    features=Lexicon()
    items=[(r['question'],r['registry']) for r in rows]
    for r,(p,_) in zip(rows,Reader13(features=features).infer(items),strict=True):
        r['plans']={'1.3':p}
    model=Reader14(features=features)
    for r,x in zip(rows,model.details(items),strict=True):
        p=x.pop('plan')
        cand=x.pop('candidate')
        r.update(x)
        links=[t['emit'] for t in x['tags'] if t['role'] in ('link','prefix')]
        literal=(r['plans']['1.3'][0],links+r['plans']['1.3'][1][-1:]) if r['plans']['1.3'] else None
        r['plans'].update({'1.4':p,'ungated':cand,'flat':literal,
            'reverse':(literal[0],links[::-1]+literal[1][-1:]) if literal else None,
            'flat_gated':None if x['rejected'] else literal,
            'stack_gated':None if x['rejected'] else r['plans']['1.3']})
    for name,gate in [('counts-11',GATE),('countsTiny-11',GATE),('countsNoise-23','mixed-23'),
                      ('countsNoise-47','mixed-47'),(ORDER,'support-11'),(ORDER,'robust-11')]:
        reader=Reader14(name,gate,features=features)
        for r,x in zip(rows,reader.details(items,explain=False),strict=True):
            r['plans'][name if name!=ORDER else gate]=x['plan']
    return list(rows[0]['plans'])

def apply(g,e):
    op,s,p,f,v=e
    if op=='WRITE':g.write(s,p,f,v)
    elif op=='RETRACT':g.retract(s,p,f)
    else:raise ValueError(op)

def walk(g,p,reg):
    if not p:return []
    path=execute(g,p,reg.values())
    for s in path:s['sources'].sort()
    return path

def evaluate(r,keys):
    g=Grid()
    for e in r['events']:apply(g,e)
    changes=r.get('changes',[None])
    expected=r['oracle'] if 'changes' in r else [r['oracle']]
    r['traces']={k:[] for k in PRIMARY}
    r['strict']={k:True for k in keys}
    for j,(e,want) in enumerate(zip(changes,expected,strict=True)):
        active=g.copy() if e else g
        if e:apply(active,e)
        db=exact(r['events']+([e] if e else []))
        assert walk(active,r['gold'],r['registry'])==want==walk(db,r['gold'],r['registry'])
        cache={}
        for k in keys:
            p=r['plans'][k]
            token=tuple([p[0],*p[1]]) if p else ()
            if token not in cache:
                t=walk(active,p,r['registry'])
                assert t==walk(db,p,r['registry'])
                cache[token]=t
            if k in PRIMARY:r['traces'][k].append(cache[token])
            r['strict'][k]&=want==cache[token]
        if j==1:assert expected[0][-1]['value']!=want[-1]['value']

def summarize(rows,k):
    count=sum(r['plans'][k] is None for r in rows)
    out=dict(n=len(rows),rejected=count)
    if rows[0]['gold'] is None:return out
    correct=[r['plans'][k]==r['gold'] for r in rows]
    out.update(plans=sum(correct),wrong_valid=len(rows)-count-sum(correct),
               by_depth=[sum(c for c,r in zip(correct,rows) if len(r['gold'][1])==d) for d in range(1,7)])
    if 'strict' in rows[0]:out['paths']=sum(r['strict'][k] for r in rows)
    return out

def improvement(rows):
    diffs=np.asarray([int(r['strict'][DEFAULT])-int(r['strict']['1.3']) for r in rows])
    boot=np.random.default_rng(13117).choice(diffs,(10000,len(rows)),replace=True).mean(1)
    return dict(gains=int((diffs>0).sum()),losses=int((diffs<0).sum()),mean=float(diffs.mean()),
                interval=np.quantile(boot,[.025,.975]).tolist())

def historical(rows):
    prior=[json.loads(line) for line in gzip.open(ROOT/'fixtures/old.jsonl.gz')]
    assert len(prior)==3000
    out={}
    for key in ['1.3',DEFAULT]:
        pairs=0
        complete=0
        for i,row in enumerate(rows):
            flags=[]
            for a in prior[5*i:5*i+5]:
                assert row['id']==a['world'] and (row['question'],row['registry'])==(a['question'],a['registry'])
                g=Grid()
                for e in a['writes']:apply(g,e)
                steps=walk(g,row['plans'][key],row['registry'])
                triples=[[v['person'],v['field'],v['value']] for v in steps]
                flags.append((triples[-1][-1] if triples else 'Unknown')==a['expected'])
                complete+=triples==a['paths']['oracle']
            pairs+=all(flags[:2])
        out[key]=dict(pairs=pairs,full_traces=complete)
    return out

def parity(rows):
    js="""
    global.window=global;
    for(const f of ['weights','expanded','cells','browser','syntax','reason','learned','policy'])require('./viewer/'+f+'.js');
    const input=JSON.parse(require('fs').readFileSync(0,'utf8'));
    process.stdout.write(JSON.stringify(input.map(([q,r])=>{
      const d=Reason14.decodeQuestion(q,r);
      return {plans:[d.oldPlan,d.plan,d.literalPlan,d.candidate].map(p=>p.person?[r[p.person],p.fields]:null),
        rejected:d.rejected,cycles:d.cycles,support:d.support,order:d.order};
    })));
    """
    inputs=json.dumps([[r['question'],r['registry']] for r in rows],ensure_ascii=False).encode()
    output=json.loads(subprocess.check_output(['node','-e',js],input=inputs,cwd=ROOT))
    differences=[]
    diff=0
    for r,jsrow in zip(rows,output,strict=True):
        diff=max(diff,abs(r['support']-jsrow['support']))
        for k in ['rejected','cycles','order']:
            if r[k]!=jsrow[k]:differences.append(dict(id=r['id'],key=k,js=jsrow[k],python=r[k]))
        for k,p in zip(PRIMARY[:4],jsrow['plans']):
            expected=r['plans'][k]
            if p!=(list(expected) if expected else None):differences.append(dict(id=r['id'],key=k,js=p,python=expected))
    return dict(comparisons=len(rows)*4,max_support_diff=diff,errors=differences)

def main():
    torch.set_num_threads(2)
    cfg=check()
    cases=examples(cfg)
    all_rows=sum(cases.values(),[])
    keys=predict(all_rows,cfg)
    for group,rows in cases.items():
        for r in rows:
            if 'events' in r:evaluate(r,keys)
        print(group,[(k,summarize(rows,k).get('plans',summarize(rows,k)['rejected'])) for k in PRIMARY],flush=True)
    subsets={c:[r for r in cases['fresh'] if r['category']==c] for c in ['reorder','other']}
    subsets.update({'replica_'+c:[r for r in cases['replica'] if r['category']==c] for c in ['reorder','other']})
    summary={k:{g:summarize(rows,k) for g,rows in {**cases,**subsets}.items()} for k in keys}
    diff={g:improvement(rows) for g,rows in dict(fresh=cases['fresh'],replica=cases['replica'],**subsets).items()}
    print('Reorder',[(k,summary[k]['reorder']['paths']) for k in keys],flush=True)
    stats=dict(freeze=digest(ROOT/'freeze.json'),models=summary,delta=diff,archived=historical(cases['archive']))
    stats['policy']={k:dict(veto=sum(x['rejected'] for x in rows),
                       veto_correct_candidates=sum(x['rejected'] and x['plans']['ungated']==x['gold'] and x['gold'] is not None for x in rows),
                       cycles=sum(x['cycles']>0 for x in rows),no_candidate=sum(x['plans']['ungated'] is None for x in rows))
                       for k,rows in {**cases,**subsets}.items()}
    stats['declines']={k:dict(Counter(r['reason'] for r in cases['unsupported'] if not r['plans'][k])) for k in PRIMARY}
    stats['replica_declines']={k:dict(Counter(r['reason'] for r in cases['negatives'] if not r['plans'][k])) for k in PRIMARY}
    stats['thresholds']={}
    for cut in [0,.01,.05,.1,.25,.5,.75,.9,.99,1]:
        stats['thresholds'][str(cut)]=dict(
            positive=sum(r['strict']['ungated'] and r['support']>=cut for r in cases['fresh']),
            negative=sum(r['plans']['ungated'] is None or r['support']<cut for r in cases['unsupported']))
    for group,rows in cases.items():
        if group in ['fresh','unsupported','prior','replica','negatives']:write(OUT/f'{group}.json',rows)
        else:
            raw=''.join(json.dumps(x,ensure_ascii=False,separators=(',',':'))+'\n' for x in rows)
            (OUT/f'{group}.jsonl.gz').write_bytes(gzip.compress(raw.encode(),mtime=0))
    stats['browser']=parity(all_rows)
    print(stats['archived'],stats['browser']['comparisons'],len(stats['browser']['errors']),flush=True)
    check()
    write(OUT/'scores.json',stats)

if __name__=='__main__':main()
