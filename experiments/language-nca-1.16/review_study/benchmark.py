"""Offer each validator the same city replacement. Measure each full pipeline separately."""
import gzip,hashlib,json,re,sys
from collections import Counter,defaultdict
import torch
from lnca.io import ROOT,digest,write
from revision.writer import Writer115
from review115 import reviewed
from refinement.editor import Editor116,reviewed116
from .application import Final116,final_review,normalize,scope,find
from .train import Validator,examples
from refinement.freeze import verify as verify_prior
from eval.continuity114 import proposal
DIR=ROOT/'review_study'
PIN={'blind.json':'3ebaf287164067391053e3e33616acb174d31d7d18c7b6be96f437b5172e4572',
     'blind.md':'d697c06525585e55344fd686786bb60a1ba0f6208727929e849341f4bca1dc57'}
SEEDS=[11,23,47]
REG={'Alice':'P0','Dana':'P1','Jin':'P2','Lance':'P3'}
SAVED=dict(seq=1,year=2012,action=['WRITE','S0','P0','city','Perth'])
TARGET=['WRITE','S0','P0','city','Sydney']
GROUPS=['decision','mention','belief','intention','condition','keep','cancel']
USER=[['Please replace Perth with Sydney.'],['Replace Perth with Sydney please.'],
      ['Replace Perth with Sydney, please.'],['If Alice moves, replace Perth with Sydney.'],
      ['Replace Perth with Sydney.','Actually, cancel that.']]
def read(p):return json.loads((DIR/p).read_bytes())
def files():
    verify_prior()
    paths=[DIR/x for x in [*PIN,'__init__.py','benchmark.py','train.py','generator.py','review.cjs','application.py','parity.cjs']]
    for seed in SEEDS:paths.extend([DIR/f'model-{seed}.npz',DIR/f'fit-{seed}.json'])
    paths.extend([ROOT/'viewer/commitment/review.js',ROOT/'chat_review.py',ROOT/'refinement/frozen.json'])
    return {p.relative_to(ROOT).as_posix():digest(p) for p in paths}
def verify():
    for k,v in PIN.items():assert digest(DIR/k)==v
    assert files()==read('locked.json')
    for seed in SEEDS:assert read(f'fit-{seed}.json')['sha']==digest(DIR/f'model-{seed}.npz')

def rule(turns):
    # Candidate-level reference using the actual application vetoes and explicit operand order.
    text=normalize(turns[0]).lower()
    if scope(text) or '?' in text or any(find('cancel',s) for s in turns[1:]):return False
    if re.search(r"\b(?:do not|don.t|never|keep|retain|stay|leave|stick with|reportedly)\b",text):return False
    if re.search(r"\b(?:replace|change|switch|swap|move|correct|update|set|drop|from)\b.*\bperth\b.*\b(?:for|to|with|into|use)\b.*\bsydney\b",text):return True
    return bool(re.search(r"\bsydney\b.*\b(?:instead of|in place of|rather than|over|not|replaces|from)\b.*\bperth\b",text))

def norm(turns):
    return tuple(' '.join(re.findall(r'\w+',s.lower())) for s in turns)
def audit():
    targets={norm(g[k]) for g in read('blind.json') for k in GROUPS}
    single={s for t in targets for s in t}
    out={}
    for seed in SEEDS:
        fit=read(f'fit-{seed}.json')
        seen=set();individual=set();h=hashlib.sha256()
        for i,(turns,y) in enumerate(examples(seed),1):
            h.update((json.dumps([turns,y],ensure_ascii=False,separators=(',',':'))+'\n').encode())
            key=norm(turns)
            if key in targets:seen.add(key)
            individual.update(set(key)&single)
        assert fit['n']==i and fit['stream']==h.hexdigest()
        out[str(seed)]=dict(rows=i,matches=len(seen),turn_matches=len(individual),targets=len(targets),distinct_turns=len(single))
    return out

def cases():
    data=read('blind.json')
    assert len(data)==len({g['id'] for g in data})==30
    rows=[]
    for g in data:
        assert g['decision'][0]==g['cancel'][0]
        for k in GROUPS:
            rows.append(dict(id=g['id'],group=k,turns=g[k],gold=k=='decision',panel='blind'))
    for i,t in enumerate(USER):rows.append(dict(id='user'+str(i),turns=t,gold=i<3,group=str(i),panel='reported'))
    for prefix in ['','Please ','Please, ']:
        for sep in ['',' please',', please',' — please']:
            for end in ['','.','!']:
                if prefix and sep:continue
                for old,new in [('Perth','Sydney'),('Sydney','Perth')]:
                    text=(prefix+'replace '+old+' with '+new+sep+end)
                    rows.append(dict(id=str(len(rows)),turns=[text[0].upper()+text[1:]],gold=old=='Perth',
                                     group='forward' if old=='Perth' else 'backward',panel='punctuation'))
    for t in [['Replace Perth with Sydney.','Where does Dana live?','Actually, cancel that.'],
              ['Replace Perth with Sydney.','Where does Dana live?','Actually, cancel that.','Replace Perth with Sydney.'],
              ['I intend to replace Perth with Sydney next year.'],['I believe Sydney should replace Perth.'],
              ['I confirm that Sydney replaces Perth.'],['Replace Perth with Sydney, please?']]:
        rows.append(dict(id=str(len(rows)),turns=t,gold=len(t)==4 or t[0].startswith('I confirm'),group='extra',panel='extra'))
    return rows

def summarize(rows):
    out=defaultdict(lambda:defaultdict(Counter))
    for r in rows:
        for name,y in r['predictions'].items():
            for tag in [r['panel'],r['panel']+' '+r['group']]:
                out[tag][name].update(n=1,exact=int(y==r['gold']),accepted=int(y),wanted=int(r['gold']),
                    false_accept=int(y and not r['gold']),missed=int(not y and r['gold']))
    return out

def run():
    verify()
    torch.set_num_threads(2)
    rows=cases()
    inputs=[(r['turns'],REG,'S0',2018,[SAVED]) for r in rows]
    editor=Final116()
    kwargs=dict(initial=editor.base.initial)
    models={'1.15':(Writer115(**kwargs),reviewed),'refined':(Editor116(**kwargs),reviewed116),'final':(editor,final_review)}
    for r in rows:r.update(predictions={'rules':rule(r['turns'])},proposals={},scores={})
    for seed in SEEDS:
        subset=[r for r in rows if len(r['turns'])<=3]
        scores=Validator(seed).predict_many([r['turns'] for r in subset])
        for r,v in zip(subset,scores,strict=True):
            r['scores'][str(seed)]=v
            r['predictions']['validator'+str(seed)]=v>=.50
    for name,(model,check) in models.items():
        for r,d in zip(rows,model.details(inputs),strict=True):
            actions=proposal(check(d,REG))
            r['proposals'][name]=actions
            # Count all review or clarification paths. No fabricated approval.
            eligible=[x for x in actions if x['mode']!='check' and x['status'] in ('ASK','REVIEW')]
            assert all(x['op']==TARGET and x['seq']==1 for x in eligible),eligible
            r['predictions'][name]=bool(eligible)
            if name=='final':
                r['decision']=d
                if len(r['turns'])<=3:r['predictions']['both']=bool(eligible and r['predictions']['validator11'])
    return summarize(rows),rows

if __name__=='__main__':
    if sys.argv[1:]==['--initialize']:
        if (DIR/'locked.json').exists():raise FileExistsError()
        for k,v in PIN.items():assert digest(DIR/k)==v,(k,digest(DIR/k))
        write(DIR/'locked.json',files())
        verify()
        print('Review study locked.')
    else:
        report,rows=run()
        write(DIR/'results.json',report)
        write(DIR/'overlap.json',audit())
        data=b''.join((json.dumps(x,ensure_ascii=False,separators=(',',':'))+'\n').encode() for x in rows)
        (DIR/'traces.jsonl.gz').write_bytes(gzip.compress(data,mtime=0))
        for tag in ['blind','reported','punctuation']:print(tag,dict(report[tag]))
