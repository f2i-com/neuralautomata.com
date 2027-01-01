"""After the original test, freeze a broader classifier and measure it on a second panel."""
from collections import Counter,defaultdict
import json,gzip,hashlib,sys
import torch
from lnca.io import ROOT,write,digest
from lnca.tokens import PERSON
from train18 import TOKEN
from dialogue112 import binding,routing
from eval import score112 as study
from eval.overlap112 import norm,read
from eval.worlds import NAMES
from freeze import verify
from writer112 import Writer112
from .expand import generate
from .model import Conversation

SEEDS=[11,23,47]
PINS={'second112/turns.json':'b283e4dd84ada22ec480e328ad93ff9a98dc1b77b62ac848aff5900e7f3e32f3',
      'second112/README.md':'005464965b9f81dd16833c23f6ef60ca3d0496ccde8e43d46fc6def4f4a72c7f'}
MANIFEST=ROOT/'eval/second112.json'
def lock(create=False):
    verify()
    files=set(PINS)
    for pat in ['routing/*.py','routing/*.npz','routing/*.json','viewer/automatic/*.js','results/overlap112.json']:
        files.update(p.relative_to(ROOT).as_posix() for p in ROOT.glob(pat))
    now={x:digest(ROOT/x) for x in sorted(files)}
    for k,v in PINS.items():assert now[k]==v
    for seed in SEEDS:
        assert read(f'routing/fit-expanded-{seed}.json')['sha']==now[f'routing/expanded-{seed}.npz']
    if create:
        if MANIFEST.exists():raise FileExistsError(MANIFEST)
        write(MANIFEST,now)
    assert now==json.loads(MANIFEST.read_bytes())

def panel():
    data=read('second112/turns.json')
    assert Counter(x['kind'] for x in data)=={k:32 for k in ('CHAT','QUESTION','FOLLOWUP','FACT')}
    return data

def audit():
    forms=[norm(TOKEN.findall(x['text'].format(p='Ada',q='Bea'))) for x in panel()]
    primary=read('challenge112/panel.json')
    previous=[norm(TOKEN.findall(x[k].format(p='Ada',q='Bea',v='Cara',w='Drew'))) for x in primary for k in study.CFG['variants']]
    target=set(forms+previous)
    seen=set();records={}
    for seed in SEEDS:
        for name,reader in [('bind112',binding),('route112',routing),('expanded',generate)]:
            source='routing' if name=='expanded' else 'results'
            meta=read(f'{source}/fit-{name}-{seed}.json')
            sha=hashlib.sha256();hits=set()
            for n,(_,words,*_) in enumerate(reader(seed),1):
                sha.update((' '.join(words)+'\n').encode())
                text=norm(words)
                if text in target:hits.add(text)
                if n==meta['turns']:break
            assert sha.hexdigest()==meta['stream']
            records[name+str(seed)]=dict(count=n,matched=[i for i,s in enumerate(forms) if s in hits])
            seen.update(hits)
    return dict(runs=records,matched=[i for i,s in enumerate(forms) if s in seen],
                original_followups=sum(s in seen for s in previous))

def check_turns(writer,seen):
    reg=dict(zip(NAMES[:12],PERSON));p,q=list(reg)[:2]
    facts=[p+' lives in Perth.',p+' likes red.']
    labelled=panel()
    items=[(facts+[x['text'].format(p=p,q=q)],reg,'S0',2018) for x in labelled]
    outputs=writer.details(items)
    tallies=defaultdict(Counter);confusion=defaultdict(Counter);errors=[]
    for i,(x,d) in enumerate(zip(labelled,outputs)):
        kind=x['kind'];route=d['routes'][-1];actual=route['kind']
        proposed=any(c['turn']==2 and c['status']=='REVIEW' for c in d['claims'])
        disturbed=(kind in ('CHAT','QUESTION') and (len(d['claims'])!=2 or
            any(c['status']!='REVIEW' for c in d['claims'])))
        for group in [kind,'all']+([] if i in seen else ['clean']):
            tallies[group].update(n=1,right=int(actual==kind),raw=int(route['raw']==kind),
                 unsolicited=int(proposed and kind!='FACT'),disturbed=int(disturbed),
                 extra_followup=int(actual=='FOLLOWUP' and kind!='FOLLOWUP'))
        confusion[kind][actual]+=1
        if actual!=kind or disturbed:errors.append(dict(index=i,text=d['turns'][-1],gold=kind,prediction=actual,disturbed=disturbed))
    return dict(counts=tallies,confusion=confusion,errors=errors)

def evaluate():
    lock();torch.set_num_threads(2)
    overlap=read('results/second-overlap112.json')
    w=Conversation()
    methods={'original':Writer112(11,w.initial),'expanded':w,
             **{str(k):Conversation(k,w.initial) for k in SEEDS[1:]}}
    fresh={k:check_turns(v,overlap['matched']) for k,v in methods.items()}
    old_turns=study.standalone(w)
    rows=list(study.worlds())
    batch=[(r['turns'],r['reg'],r['source'],r['year']) for r in rows]
    for r,d in zip(rows,w.details(batch)):
        r['decision']=d;r['predictions']={'1.12':study.policy(d)}
    storage=study.replay(rows)
    return dict(fresh=fresh,revisited=old_turns,storage=storage,**study.summarize(rows)),rows

if __name__=='__main__':
    lock('--initialize' in sys.argv)
    if '--audit' in sys.argv:
        overlap=audit();write(ROOT/'results/second-overlap112.json',overlap)
        print('Whole messages seen',len(overlap['matched']),overlap['original_followups'],flush=True)
    report,rows=evaluate()
    write(ROOT/'results/expanded112.json',report)
    data=b''.join((json.dumps(x,ensure_ascii=False,separators=(',',':'))+'\n').encode() for x in rows)
    (ROOT/'results/expanded112.jsonl.gz').write_bytes(gzip.compress(data,mtime=0))
    print('Independent',report['fresh']['original']['counts']['all'],report['fresh']['expanded']['counts'])
    print('Revisited',report['revisited']['counts']['all'],report['groups']['all'])
