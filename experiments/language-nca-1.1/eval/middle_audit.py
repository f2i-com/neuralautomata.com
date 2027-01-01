"""Four-read omission audit on the existing 1.0 test, with independent causal signal probes."""
import argparse, gzip, hashlib, json, statistics
from collections import Counter
from pathlib import Path

import torch

from lnca.planner import Planner,load_planner
from lnca.runtime import Reader,load,parse_query
from lnca.tokens import SOURCE,PERSON,GROUPS
from .archive_worlds import worlds,reference

ROOT=Path(__file__).resolve().parents[1]
PREVIOUS=ROOT.parent/'language-nca-1.0'
NAMES=['pilot-1M-swapped-11-base','main-1M-raw-11-base','main-1M-swapped-11-base',
       'main-10M-raw-11-base','main-10M-swapped-11-base']
EVIDENCE=ROOT/'results/middle-audit-evidence.json.gz'
OUTPUT=ROOT/'results/middle-audit.json'


def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def read_rows(p):
    with gzip.open(p,'rt',encoding='utf8') as f:
        for line in f:
            yield json.loads(line)


@torch.inference_mode()
def corners(folder):
    # Only for the optional replay with all old training snapshots present.
    model=load(folder,device='cpu')
    examples=[[('WRITE',s,p,'city',v)] for s in SOURCE for p in PERSON for v in GROUPS['city']]
    x=Reader(model,codec=object()).write(examples,7)
    states=x.reshape(-1,4,4,4,32).double()
    # Three alternatives per address. Do not count the reference against itself.
    delta=(states[:,1:]-states[:,:1]).abs()
    result={}
    for label,i in [('input',0),('output',3)]:
        effect=delta[:,:,i,i,:]
        result[label]=dict(peak=float(effect.max()),mean_absolute=float(effect.mean()),
                           mean_peak_channel=float(effect.amax(-1).mean()),nonzero=int(effect.count_nonzero()))
    return result


def extract():
    # Preserve a small fixture so a reader can rerun the audit without training checkpoints.
    evidence={}
    for name in NAMES:
        base=PREVIOUS/'results/memory'/name
        rows=base/'test.jsonl.gz'
        probes=base/'diagnostic.json'
        checkpoints=PREVIOUS/'runs'/name
        record=dict(rows_sha256=digest(rows),diagnostic_sha256=digest(probes),
                    checkpoint_sha256=digest(checkpoints/'phase4.pt'),
                    signal=json.loads(probes.read_text())['signal'],cpu=corners(checkpoints),
                    plans={},writes={})
        count=0
        for a,w in zip(read_rows(rows),worlds('test'),strict=True):
            assert a['world']==w['world'] and a['variant']==w['variant']
            assert a['question']==w['q'][1] and a['registry']==w['q'][2]
            assert a['expected']==w['answer'] and a['paths']['oracle']==[list(x) for x in w['path']]
            if a['variant'] in ('original','edited'):
                count+=1
                assert [list(x) for x in reference(a['writes'],w['plan'])]==a['paths']['gold_plan']
                record['writes'][w['world']+w['variant']]=a['writes']
            if a['depth']==4:
                assert a['plan']==record['plans'].setdefault(w['world'],a['plan'])
        assert count==1200 and len(record['plans'])==100
        evidence[name]=record
    payload=json.dumps(evidence,separators=(',',':')).encode('utf8')
    if EVIDENCE.exists():
        archived=json.loads(gzip.decompress(EVIDENCE.read_bytes()))
        for name in NAMES:
            # CPU hardware may affect tiny channel differences. Print this rerun separately.
            print(name,evidence[name]['cpu'])
            assert {k:v for k,v in evidence[name].items() if k!='cpu'}=={
                k:v for k,v in archived[name].items() if k!='cpu'}
    else:
        EVIDENCE.write_bytes(gzip.compress(payload,mtime=0))


def audit(plans,questions):
    scores=Counter()
    matched=[]
    for pred,w in zip(plans,questions,strict=True):
        start,fields=w['plan']
        a,b,c,d=fields
        assert d=='city'
        middle=pred==(start,[a,c,d])
        unique=b!=a and b!=c
        distinct=len({a,b,c})==3
        scores.update(dict(n=1,correct=int(pred==w['plan']),middle=int(middle),
                           distinct_n=int(distinct),distinct_drop=int(middle and distinct),
                           identifiable_n=int(unique),identifiable_drop=int(middle and unique)))
        if middle:
            matched.append(w['world'])
    return dict(**scores,matching_ids=matched)


def main():
    if not __debug__:
        raise RuntimeError('Run without Python -O')
    parser=argparse.ArgumentParser()
    parser.add_argument('--full-archive',action='store_true')
    opt=parser.parse_args()
    torch.set_num_threads(2)
    if opt.full_archive:
        extract()
    evidence=json.loads(gzip.decompress(EVIDENCE.read_bytes()))
    pairs=[w for w in worlds('test') if w['variant'] in ('original','edited')]
    questions=[w for w in pairs if w['variant']=='original' and w['depth']==4]
    assert len(questions)==100
    result=dict(evidence_sha256=digest(EVIDENCE),previous={})
    for name in NAMES:
        info=evidence[name]
        plans=[parse_query(info['plans'][w['world']]) for w in questions]
        outcomes=[]
        for w in pairs:
            writes=info['writes'][w['world']+w['variant']]
            trace=reference(writes,w['plan'])
            outcomes.append(bool(trace) and trace[-1][2]==w['answer'])
        good=sum(a and b for a,b in zip(outcomes[::2],outcomes[1::2]))
        s=info['signal']['7']
        cpu=info['cpu']
        summary=dict(omission=audit(plans,questions),supplied_plan_pairs=good,
                     peak_ratio=s['input_max_delta']/s['output_max_delta'],
                     archived=s,cpu=cpu,
                     cpu_mean_ratio=cpu['input']['mean_absolute']/cpu['output']['mean_absolute'])
        result['previous'][name]=summary
        print(name,summary['omission']['middle'],good,summary['peak_ratio'],summary['cpu_mean_ratio'])
    for subset,keys in [('all',NAMES),('main',NAMES[1:])]:
        rates=[result['previous'][k]['peak_ratio'] for k in keys]
        result[subset]=dict(mean_peak_ratio=statistics.mean(rates),max_peak_ratio=max(rates),
                            mean_output_max_delta=statistics.mean(evidence[k]['signal']['7']['output_max_delta'] for k in keys))
    weights=ROOT/'weights/extended-11.npz'
    planner=Planner(load_planner(weights,'cpu'))
    answers=planner.infer([(w['q'][1],w['q'][2]) for w in questions])
    result['extended_11']=dict(omission=audit([p for p,t in answers],questions),
                               sha256=digest(weights),plans=[p for p,t in answers])
    print('extended-11',result['extended_11']['omission'])
    OUTPUT.write_bytes((json.dumps(result,indent=2)+'\n').encode())


if __name__=='__main__':
    main()
