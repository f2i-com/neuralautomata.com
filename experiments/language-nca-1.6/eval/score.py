"""Frozen matched-world evaluation, order controls and older regressions."""
from collections import Counter
import json,gzip,random,subprocess
import numpy as np
import torch
from chat import execute
from freeze import check
from syntax13 import Lexicon
from reader15 import Reader15
from reader16 import Reader16,ROLE,GATE,CUTOFF
DEFAULT='1.6'
from lnca.tokens import ROOT,PERSON,SOURCE,GROUPS
from lnca.cells import Grid
from lnca.runtime import exact
from lnca.tasks import question
from lnca.io import write,digest
from .worlds import paired,middle,registry,event,step,blind
from .archive_worlds import worlds
OUT=ROOT/'results'
PRIMARY=['1.5',DEFAULT,'flat','ungated','old_ungated']

def load(k):return json.loads((ROOT/k).read_bytes())

def sample(path,seed):
    r=random.Random(seed)
    result=[]
    for item in load(path):
        name=item['start']
        reg=registry(r,name)
        start=reg[name]
        x=dict(id=item['id'],question=item.get('question',item.get('now')),registry=reg)
        if 'reason' in item:
            result.append(dict(**x,gold=None,reason=item['reason'],pair=item.get('pair')))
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
    assert len(fresh)==120 and sum(x['category']=='reorder' for x in fresh)==56
    assert Counter(len(r['gold'][1]) for r in fresh)==dict.fromkeys(range(1,7),20)
    now=sample('challenge/temporal.json',cfg['seed_worlds']+1)
    numbered,past=[],[]
    for r,q in zip(now,load('challenge/temporal.json'),strict=True):
        numbered.append(dict(r,question=q['numbered']))
        past.append(dict(id=r['id'],registry=r['registry'],question=q['past'],gold=None))
    assert len(now)==48
    standard=[dict(r,question=r['standard']) for r in fresh]
    neg=sample('fixtures/v15/unsupported.json',150732)
    groups={}
    for item,row in zip(load('fixtures/v15/unsupported.json'),neg,strict=True):
        tag=row['pair']
        # Identical registry for two phrasings of the same subject.
        if tag in groups and item['start'] in groups[tag]:row['registry']=groups[tag]
        else:groups[tag]=row['registry']
    assert len(groups)==48 and len(neg)==96
    return dict(fresh=fresh,unsupported=neg,canonical=standard,now=now,numbered=numbered,past=past,
                v15=sample('fixtures/v15/panel.json',150731),
                first=sample('fixtures/v14/challenge-panel.json',140981),
                firstneg=sample('fixtures/v14/challenge-unsupported.json',140982),
                second=sample('fixtures/v14/replication-panel.json',141723),
                secondneg=sample('fixtures/v14/replication-unsupported.json',141724),
                v13=sample('fixtures/v13/panel.json',130981),v13negative=sample('fixtures/v13/unsupported.json',130982),
                early=sample('fixtures/fresh.json',121478),late=sample('fixtures/round2-panel.json',75231),
                prior=list(blind(proto)),pairs=list(paired(proto)),middle=list(middle()),
                archive=[dict(id=w['world'],registry=w['q'][2],question=w['q'][1],gold=w['plan'])
                         for w in list(worlds('test'))[::5]])

def predict(rows,cfg):
    features=Lexicon()
    items=[(r['question'],r['registry']) for r in rows]
    for r,x in zip(rows,Reader15(features=features).details(items,explain=False),strict=True):
        r['plans']={'1.5':x['plan'],'old_ungated':x['candidate']}
        r['old_support']=x['support']
        r['old_veto']=x['rejected']
        r['old_tags']=x['tags']
    for r,x in zip(rows,Reader16(features=features).details(items),strict=True):
        p=x.pop('plan')
        cand=x.pop('candidate')
        r.update(x)
        links=[t['emit'] for t in r['tags'] if t['role'] in ('link','prefix')]
        start=[t['emit'] for t in r['tags'] if t['role']=='start']
        goals=[t['emit'] for t in r['tags'] if t['role']=='target']
        literal=(start[0],links+goals) if len(start)==1 and len(goals)==1 and len(links)<6 else None
        r['plans'].update({'1.6':p,'ungated':cand,'flat':literal,
            'old_gate':None if r['old_veto'] else cand,
            'old_roles':None if x['rejected'] else r['plans']['old_ungated']})
        r['vetoes']={'1.5':r['old_veto'],'1.6':x['rejected']}
    for arm,a,b in [('raw',ROLE,'raw-11'),('seed23','context16-23','masked-23'),
                    ('seed47','context16-47','masked-47'),('raw23','context16-23','raw-23'),
                    ('raw47','context16-47','raw-47')]:
        reader=Reader16(a,b,features=features)
        for r,x in zip(rows,reader.details(items,explain=False),strict=True):
            r['plans'][arm]=x['plan']
            r['vetoes'][arm]=x['rejected']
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
    diffs=np.asarray([int(r['strict'][DEFAULT])-int(r['strict']['1.5']) for r in rows])
    boot=np.random.default_rng(13117).choice(diffs,(10000,len(rows)),replace=True).mean(1)
    return dict(gains=int((diffs>0).sum()),losses=int((diffs<0).sum()),mean=float(diffs.mean()),
                interval=np.quantile(boot,[.025,.975]).tolist())

def historical(rows):
    prior=[json.loads(line) for line in gzip.open(ROOT/'fixtures/old.jsonl.gz')]
    assert len(prior)==3000
    out={}
    for key in ['1.5',DEFAULT]:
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
    for(const f of ['weights','expanded','cells','browser','syntax','reason','learned','policy','heads15','reader15','heads16','reader16'])require('./viewer/'+f+'.js');
    const input=JSON.parse(require('fs').readFileSync(0,'utf8'));
    process.stdout.write(JSON.stringify(input.map(([q,r])=>{
      const d=Reason16.decodeQuestion(q,r);
      return {plans:[d.oldPlan,d.plan,d.literalPlan,d.candidate,d.oldCandidate].map(p=>p.person?[r[p.person],p.fields]:null),
        old_veto:d.oldRejected,old_support:d.oldSupport,rejected:d.rejected,cycles:d.cycles,support:d.support,order:d.order};
    })));
    """
    inputs=json.dumps([[r['question'],r['registry']] for r in rows],ensure_ascii=False).encode()
    output=json.loads(subprocess.check_output(['node','-e',js],input=inputs,cwd=ROOT))
    differences=[]
    diff=0
    for r,jsrow in zip(rows,output,strict=True):
        diff=max(diff,abs(r['old_support']-jsrow['old_support']),abs(r['support']-jsrow['support']))
        for k in ['rejected','old_veto','cycles','order']:
            if r[k]!=jsrow[k]:differences.append(dict(id=r['id'],key=k,js=jsrow[k],python=r[k]))
        for k,p in zip(PRIMARY,jsrow['plans']):
            expected=r['plans'][k]
            if p!=(list(expected) if expected else None):differences.append(dict(id=r['id'],key=k,js=p,python=expected))
    return dict(comparisons=len(rows)*5,max_support_diff=diff,errors=differences)

def pairs_report(rows,k,veto=False):
    by_pair={}
    for r in rows:by_pair.setdefault(r['pair'],[]).append(r)
    total=Counter()
    groups={}
    for pair in by_pair.values():
        assert len(pair)==2 and pair[0]['reason']==pair[1]['reason']
        assert pair[0]['registry']==pair[1]['registry']
        decisions=[r['vetoes'][k] if veto else r['plans'][k] is None for r in pair]
        key=['neither','one','both'][sum(decisions)]
        for c in [total,groups.setdefault(pair[0]['reason'],Counter())]:
            c[key]+=1
            c['declined']+=sum(decisions)
    return dict(total=total,reasons=groups)

def partitions(cases):
    return {prefix+c:[r for r in cases[g] if r['category']==c]
            for g,prefix in [('fresh',''),('v15','v15_'),('first','first_'),('second','second_')] for c in ['reorder','other']}

def reports(cases,keys):
    subsets=partitions(cases)
    all_groups={**cases,**subsets}
    models={k:{g:summarize(rows,k) for g,rows in all_groups.items()} for k in keys}
    diff={g:improvement(rows) for g,rows in dict(fresh=cases['fresh'],**subsets).items()}
    stats=dict(freeze=digest(ROOT/'freeze.json'),models=models,delta=diff)
    stats['paired']={k:pairs_report(cases['unsupported'],k) for k in keys}
    stats['direct']={k:pairs_report(cases['unsupported'],k,True) for k in cases['unsupported'][0]['vetoes']}
    stats['policy']={k:{g:dict(veto=sum(r['vetoes'][k] for r in rows),
                       veto_correct=sum(r['vetoes'][k] and r['plans'][raw]==r['gold'] and r['gold'] is not None for r in rows),
                       no_candidate=sum(r['plans'][raw] is None for r in rows))
                      for g,rows in all_groups.items()} for k,raw in [('1.5','old_ungated'),('1.6','ungated')]}
    stats['thresholds']={}
    for cut in [0,.01,.05,.1,.25,.5,.75,.9,.99,1]:
        stats['thresholds'][str(cut)]=dict(
            positive=sum(r['strict']['ungated'] and r['support']>=cut for r in cases['fresh']),
            negative=sum(r['plans']['ungated'] is None or r['support']<cut for r in cases['unsupported']))
    stats['temporal']={}
    for key in cases['past'][0]['vetoes']:
        c=Counter()
        for a,b,h in zip(cases['now'],cases['numbered'],cases['past'],strict=True):
            assert a['id']==b['id']==h['id'] and a['registry']==b['registry']==h['registry']
            assert a['events']==b['events'] and a['changes']==b['changes']
            ok=a['strict'][key] and b['strict'][key]
            veto=h['vetoes'][key]
            c.update(n=1,current_and_id=int(ok),veto=int(veto),triples=int(ok and veto),
                     current_veto=int(a['vetoes'][key]),id_veto=int(b['vetoes'][key]),
                     unexecutable=int(not veto and h['plans'][key] is None),
                     false_plan=int(h['plans'][key] is not None))
        stats['temporal'][key]=c
    return stats

def main():
    torch.set_num_threads(2)
    cfg=check()
    cases=examples(cfg)
    rows=sum(cases.values(),[])
    keys=predict(rows,cfg)
    for group,block in cases.items():
        for r in block:
            if 'events' in r:evaluate(r,keys)
        print(group,[(k,summarize(block,k).get('plans',summarize(block,k)['rejected'])) for k in PRIMARY],flush=True)
    stats=reports(cases,keys)
    stats['archived']=historical(cases['archive'])
    for group,block in cases.items():
        if group in ['fresh','unsupported','prior','now','numbered','past']:write(OUT/f'{group}.json',block)
        else:
            raw=''.join(json.dumps(x,ensure_ascii=False,separators=(',',':'))+'\n' for x in block)
            (OUT/f'{group}.jsonl.gz').write_bytes(gzip.compress(raw.encode(),mtime=0))
    print([(k,stats['models'][k]['reorder']['paths'],stats['paired'][k]['total']) for k in keys],flush=True)
    stats['browser']=parity(rows)
    print(stats['archived'],stats['browser']['comparisons'],len(stats['browser']['errors']),flush=True)
    check()
    write(OUT/'scores.json',stats)

if __name__=='__main__':main()
