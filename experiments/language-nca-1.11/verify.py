"""Check the distributed Language NCA 1.11 model, independent panel and offline behaviour."""
import argparse,gzip,json,subprocess,unittest
import torch
from lnca.io import ROOT,digest
from eval import score111,overlap111,probes111,errors111
from freeze import verify
from writer111 import export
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
    verify()
    torch.set_num_threads(2)
    manifest=ROOT/'SHA256SUMS'
    if manifest.exists():
        for line in manifest.read_text(encoding='utf8').splitlines():
            h,key=line.split('  ',1)
            assert digest(ROOT/key)==h,key
    assert OUT.read_bytes()==render()
    assert export()==(ROOT/'viewer/heads111.js').read_bytes()
    read=overlap111.read
    for seed in [11,23,47]:
        fit=read(f'results/fit111-{seed}.json')
        assert fit['parameters']==178694 and fit['batch']*fit['steps']==224000
        assert digest(ROOT/f'weights/later-{seed}.npz')==fit['sha']
    if args.audit:
        check(overlap111.run(),read('results/overlap111.json'))
        print('Three training streams and exact follow-up overlaps verified.',flush=True)
    report,rows=score111.evaluate()
    check(report,read('results/score111.json'))
    with gzip.open(ROOT/'results/traces111.jsonl.gz') as f:
        check(rows,[json.loads(x) for x in f])
    check(errors111.run(rows),read('results/errors111.json'))
    check(probes111.run(),read('results/probes111.json'))
    print('All model decisions, XDB readbacks, previous failure cases and length checks match.',flush=True)
    if args.node:subprocess.run(['node','eval/parity111.cjs'],cwd=ROOT,check=True)
    result=unittest.TextTestRunner().run(unittest.defaultTestLoader.discover(str(ROOT/'tests')))
    if not result.wasSuccessful():raise SystemExit(1)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--node',action='store_true',help='Replay the browser writer and all three XDB branches.')
    p.add_argument('--audit',action='store_true',help='Regenerate the synthetic follow-ups from training.')
    run(p.parse_args())
