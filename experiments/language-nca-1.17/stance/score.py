"""Replay identical change proposals with matched withdrawals and different speaker acts."""
import gzip,json,random,tempfile
from pathlib import Path
from collections import Counter,defaultdict
import torch
from lnca.io import ROOT,write
from lnca.tokens import PERSON,SOURCE,GROUPS
from lnca.planner import EDGES
from difflib import SequenceMatcher
from eval.worlds import NAMES
from eval.continuity114 import read,proposal
from review_study.application import Final116,final_review
from .writer import Writer117,reviewed117,resolve
from .train import load,predict as classify,tokens
from .overlap import PAIRS,SEEDS
from writer110 import description
from history17 import snapshot
from .freeze import verify
import xdb18

CFG=dict(seed=117731,variants=list(PAIRS),default=SEEDS[0],replicas=SEEDS[1:])
REPLIES=['no','unsure','yes']

def seed_event(op,reg,trial):
    text=description(op,reg)+'.'
    rev={v:k for k,v in reg.items()}
    p=rev[op[2]]
    v=rev.get(op[4],op[4])
    return dict(action=op,text=text,year=2012,approved=True,trial=trial,
                spans=dict(person=[0,len(p)],value=[len(text)-1-len(v),len(text)-1]))

def contexts():
    rng=random.Random(CFG['seed'])
    for case in read('challenge117/panel.json'):
        for k,source in enumerate(SOURCE):
            reg=dict(zip(rng.sample(NAMES,12),rng.sample(PERSON,12)))
            p,old,new,other=list(reg)[:4]
            a,b=case['a'],case['b']
            assert a!=b
            if a not in EDGES:old,new=GROUPS[a][k],GROUPS[a][(k+1)%4]
            if b not in EDGES:other=GROUPS[b][(k+2)%4]
            original=['WRITE',source,reg[p],a,reg.get(old,old)]
            replacement=['WRITE',source,reg[p],a,reg.get(new,new)]
            distractor=['WRITE',source,reg[p],b,reg.get(other,other)]
            msgs={v:[case[line].format(p=p,old=old,new=new,article_old='an' if old=='artist' else 'a',
                  article_new='an' if new=='artist' else 'a') for line in PAIRS[v]] for v in CFG['variants']}
            yield dict(id=case['id'],field=a,source=source,reg=reg,original=original,replacement=replacement,
                      distractor=distractor,year=2018),msgs

def initialize(path):
    cases=list(contexts())
    assert len(cases)==144
    seed=[]
    for trial,(c,msg) in enumerate(cases):
        records=[c['original'],c['distractor']]
        if trial%2:records.reverse()
        for op in records:seed.append(seed_event(op,c['reg'],trial))
    created=xdb18.apply_file(path,seed)
    reopened=xdb18.apply_file(path)
    assert created['events']==reopened['events']==[dict(e,seq=i+1) for i,e in enumerate(seed)]
    rows=[]
    for i,(c,messages) in enumerate(cases):
        events=reopened['events'][2*i:2*i+2]
        seq=next(e['seq'] for e in events if e['action']==c['original'])
        for var,text in messages.items():
            rows.append(dict(c,variant=var,text=text,events=events,seq=seq))
    return rows,reopened['events']

EDITS={'adopt':'REVIEW','reverse':'REVIEW','refuse':'ASK'}
SETS={'minimal':('refuse','bare_cancel'),'adoption':('adopt','cancel'),
      'switch':('reverse','retract'),'all':tuple(PAIRS)}
OBJECT={k:'request' if k in ('bare_cancel','cancel','retract') else 'objection' for k in PAIRS}
INTENT=dict(refuse='bare',bare_cancel='bare',adopt='yes',cancel='no',reverse='yes',
            retract='no',report='blocked',negated='blocked')
EFFECT=dict(refuse='ask',bare_cancel='cancel',adopt='adopt',cancel='cancel',reverse='adopt',
            retract='cancel',report='hold',negated='hold')

def diagnostic(rows):
    """Classify reply text alone. No event history, application guards or speaker labels."""
    model=load(SEEDS[0])
    replies=[r['text'][1] for r in rows]
    raw=classify(model,replies)
    # A contrastive control keeps just the common words of the matched replies.
    # The masked task cannot distinguish the two targets from identical text.
    positions=[];shared=[]
    for start in range(0,len(rows),len(PAIRS)):
        a,b=rows[start:start+2]
        assert (a['variant'],b['variant'])==SETS['minimal']
        x,y=tokens(a['text'][1]),tokens(b['text'][1])
        matches=SequenceMatcher(None,x,y,autojunk=False).get_matching_blocks()
        shared.append(' '.join(w for i,_,n in matches for w in x[i:i+n]))
        positions.append(start)
    for i,out in zip(positions,classify(model,shared),strict=True):
        rows[i]['shared']=rows[i+1]['shared']=out
    for r,h in zip(rows,raw,strict=True):r['head']=h

def predict(rows):
    inputs=[(r['text'],r['reg'],r['source'],r['year'],r['events']) for r in rows]
    main=Writer117()
    diagnostic(rows)
    for r in rows:
        v=r['variant']
        r['expected']=[dict(status=EDITS[v],mode='correction',op=r['replacement'],seq=r['seq'])] if v in EDITS else []
        r['proposals']={}
    def evaluate_model(name,model,batch):
        check=final_review if name=='1.16' else reviewed117
        for r,d in zip(rows,model.details(batch),strict=True):
            r['proposals'][name]=proposal(check(d,r['reg']))
            if name=='1.17':r['decision']=d
    evaluate_model('1.17',main,inputs)
    evaluate_model('1.16',Final116(initial=main.base.initial),inputs)
    for label,k in [('first',0),('last',1)]:
        evaluate_model(label,main,[([t[k]],*args) for t,*args in inputs])
    for k in SEEDS[1:]:
        evaluate_model(str(k),Writer117(seed=k,initial=main.base.initial),inputs)

def summarize(rows):
    clean=set(read('stance/overlap.json')['clean'])
    groups=defaultdict(lambda:defaultdict(Counter))
    matched=defaultdict(lambda:defaultdict(dict))
    states=defaultdict(Counter)
    heads=defaultdict(Counter)
    # Head predictions are repeated verbatim for each assignment. Count a given
    # template only once, and avoid double counting replies reused with new openings.
    minimal=Counter()
    for i,r in enumerate(rows):
        v=r['variant'];editing=v in EDITS;key=(r['id'],r['source'])
        decision=r['decision']['routes'][-1].get('withdrawal') or {}
        obj=decision.get('object','fallback');effect=decision.get('effect','fallback')
        states[v][obj+' / '+effect]+=1
        states[v]['correct_object']+=int(obj==OBJECT[v])
        states[v]['correct_effect']+=int(effect==EFFECT[v])
        if r['source']==SOURCE[0]:
            h=r['head']
            obj_ok=h['object']==OBJECT[v]
            intent_ok=h['intent']==INTENT[v]
            count=Counter(n=1,object=int(obj_ok),intent=int(intent_ok),both=int(obj_ok and intent_ok))
            heads[v].update(count)
            if v not in ('reverse','retract'):heads['distinct_tasks'].update(count)
            if v in SETS['minimal']:
                heads['minimal'].update(count)
                heads['minimal']['shared_object']+=int(r['shared']['object']==OBJECT[v])
                if v=='refuse':
                    other=rows[i+1]
                    assert other['id']==r['id'] and other['variant']=='bare_cancel'
                    minimal.update(n=1,exact=int(obj_ok and other['head']['object']=='request'),
                                   changed=int(h['object']!=other['head']['object']))
        for name,items in r['proposals'].items():
            exact=items==r['expected']
            ready=[p for p in items if p['mode']!='check' and p['status'] in ('ASK','REVIEW')]
            def target(p):
                return editing and p['mode']=='correction' and p['seq']==r['seq'] and p['op']==r['replacement']
            after_yes=len(ready)==1 and target(ready[0]) if editing else not ready
            wrong=sum(not target(p) for p in ready)
            premature=sum(v=='refuse' and p['status']=='REVIEW' and target(p) for p in ready)
            c=Counter(n=1,exact=int(exact),empty=int(not items),eligible=len(ready),wrong=wrong,
                      after_yes=int(after_yes),premature=premature,unwanted=wrong+premature,
                      ask=sum(p['status']=='ASK' for p in ready),
                      review=sum(p['status']=='REVIEW' for p in ready))
            tags=['all',v,r['field'],'positive' if editing else 'negative']
            if editing:tags+=['clarify' if v=='refuse' else 'immediate']
            if r['id'] in clean:tags+=['clean','clean '+v]
            for tag in tags:groups[tag][name].update(c)
            matched[name][key][v]=exact
    paired=defaultdict(lambda:defaultdict(Counter))
    for name,tests in matched.items():
        for (code,speaker),t in tests.items():
            assert set(t)==set(PAIRS)
            for label,variants in SETS.items():
                paired[name][label].update(n=1,exact=int(all(t[v] for v in variants)))
    return dict(groups=groups,paired=paired,heads=heads,head_pairs=minimal,states=states)

def branch(d,value):
    return resolve(d,[value if c['status']=='ASK' else None for c in d['claims']])

def replay(path,rows,seed):
    batch=[]
    for i,r in enumerate(rows):
        d=reviewed117(r['decision'],r['reg'])
        if any(c['status']=='ASK' for c in d['claims']):
            try:resolve(d)
            except ValueError:pass
            else:raise AssertionError('unanswered check')
        for k,reply in enumerate(REPLIES):
            for j,v in enumerate(branch(d,reply)):
                if d['claims'][j]['mode']=='check':assert not v['approved'] and v['action'] is None
                if d['claims'][j]['status']=='ASK' and reply!='yes':
                    assert not v['approved'] and v['action'] is None
                if v['action']:batch.append(dict(v,trial=144+3*i+k))
    changed=xdb18.apply_file(path,batch)
    again=xdb18.apply_file(path)
    assert changed['events']==again['events']==seed+[dict(v,seq=len(seed)+i+1) for i,v in enumerate(batch)]
    branches=defaultdict(list)
    for e in again['events'][len(seed):]:branches[e['trial']].append(e)
    tallies=defaultdict(lambda:defaultdict(Counter))
    for i,r in enumerate(rows):
        r['responses']={}
        for k,reply in enumerate(REPLIES):
            extra=branches[144+3*i+k];added=[e['action'] for e in extra]
            status=EDITS.get(r['variant'])
            gold=[r['replacement']] if status=='REVIEW' or status=='ASK' and reply=='yes' else []
            log=[(e['year'],*e['action']) for e in r['events']+extra]
            old=snapshot(log,2017);new=snapshot(log)
            def at(g,op):
                path=g.trace(op[2],[op[3]])
                assert path[0]['sources']==[r['source']]
                return path[0]['value']
            before=at(old,r['original']);now=at(new,r['original'])
            other=at(new,r['distractor'])
            assert before==r['original'][4] and at(old,r['distractor'])==r['distractor'][4]
            ok=now==(gold[0][4] if gold else before)
            stable=other==r['distractor'][4]
            r['responses'][reply]=dict(added=added,before=before,now=now,other=other,exact=added==gold)
            for group in ['all',r['variant']]:
                tallies[reply][group].update(n=1,events=len(extra),exact=int(added==gold),current=int(ok),
                    preserved=int(stable),unwanted=sum(op not in gold for op in added))
        assert r['responses']['no']==r['responses']['unsure']
    return dict(branches=len(rows)*len(REPLIES),seed=len(seed),appended=len(batch),reopened=True,by_reply=tallies)

def evaluate():
    verify()
    torch.set_num_threads(2)
    with tempfile.TemporaryDirectory() as folder:
        path=Path(folder)/'memory.json'
        rows,seed=initialize(path)
        assert len(rows)==1152
        predict(rows)
        storage=replay(path,rows,seed)
    return dict(storage=storage,**summarize(rows)),rows

if __name__=='__main__':
    report,rows=evaluate()
    write(ROOT/'stance/score.json',report)
    data=b''.join((json.dumps(x,ensure_ascii=False,separators=(',',':'))+'\n').encode() for x in rows)
    (ROOT/'stance/traces.jsonl.gz').write_bytes(gzip.compress(data,mtime=0))
    for group in ['all',*CFG['variants']]:print(group,report['groups'][group]['1.17'])
    print('Pairs',report['paired']['1.17'],'Reopened',report['storage']['appended'])
