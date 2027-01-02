"""Replay the 1.13 decisions, independent XDB branches and secondary controls."""
import argparse,gzip,hashlib,json,subprocess,unittest
import torch
from lnca.io import ROOT,digest
from eval import score113,overlap113,continuity113
from freeze import verify
from writer113 import export
from review113 import checked
from viewer.pack import OUT,render

def check(a,b,path='root'):
    if isinstance(a,dict):
        assert a.keys()==b.keys(),path
        for k in a:check(a[k],b[k],path+'.'+str(k))
    elif isinstance(a,(tuple,list)):
        assert len(a)==len(b),path
        for i,(x,y) in enumerate(zip(a,b,strict=True)):check(x,y,path+'.'+str(i))
    elif isinstance(a,float):assert abs(a-b)<.0001,(path,a,b)
    else:assert a==b,(path,a,b)

def run(args):
    torch.set_num_threads(2)
    verify()
    read=overlap113.read
    # The first scoring run reached a nested tally with only one level initialized.
    earlier=read('eval/before-repair113.json')
    key='eval/score113.py'
    prior=(ROOT/key).read_bytes().replace(b'tallies=defaultdict(lambda:defaultdict(Counter))',
                                         b'tallies=defaultdict(Counter)')
    assert hashlib.sha256(prior).hexdigest()==earlier[key]
    assert {**earlier,key:digest(ROOT/key)}==read('eval/frozen113.json')
    manifest=ROOT/'SHA256SUMS'
    if manifest.exists():
        for line in manifest.read_text(encoding='utf8').splitlines():
            h,key=line.split('  ',1)
            assert digest(ROOT/key)==h,key
    assert OUT.read_bytes()==render()
    assert export()==(ROOT/'viewer/heads113.js').read_bytes()
    for seed in [11,23,47]:
        fit=read(f'results/fit-edit113-{seed}.json')
        assert fit['parameters']==178694 and fit['steps']*fit['batch']==275200==sum(fit['classes'])
        assert fit['sha']==digest(ROOT/f'weights/edit113-{seed}.npz')
    if args.audit:
        check(overlap113.run(),read('results/overlap113.json'))
        print('Three training streams and the overlap audit match.',flush=True)
    report,rows=score113.evaluate()
    check(report,read('results/score113.json'))
    with gzip.open(ROOT/'results/traces113.jsonl.gz') as f:
        for row,saved in zip(rows,f,strict=True):
            check(row,json.loads(saved),row['id'])
            assert checked(row['decision'],row['reg'])==row['decision']
    print('Matched all 960 traces and 2,880 XDB outcomes.',flush=True)
    if args.node:
        subprocess.run(['node','eval/parity113.cjs'],cwd=ROOT,check=True)
    check(continuity113.run(),read('results/continuity113.json'))
    result=unittest.TextTestRunner().run(unittest.defaultTestLoader.discover(str(ROOT/'tests')))
    if not result.wasSuccessful():raise SystemExit(1)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--node',action='store_true',help='Compare JavaScript predictions and XDB replay.')
    p.add_argument('--audit',action='store_true',help='Regenerate training messages for the overlap check.')
    run(p.parse_args())
