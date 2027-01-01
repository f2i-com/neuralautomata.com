"""Reproduce the 1.10 writer, clarification, storage and retrieval checks offline."""
import argparse,json,gzip,subprocess,unittest
from unittest.mock import patch
import torch
from lnca.io import ROOT,digest
from eval import score110,localize110,overlap110,attachment110
from freeze import verify
from writer110 import Writer110,export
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
    assert export()==(ROOT/'viewer/heads110.js').read_bytes()
    read=score110.read
    for seed in [11,23,47]:
        fit=read(f'results/fit-writer110-{seed}.json')
        assert fit['parameters']==204549 and fit['batch']*fit['steps']==194560
        assert digest(ROOT/f'weights/writer110-{seed}.npz')==fit['sha']
    if args.audit:
        with patch.object(overlap110,'write') as capture:
            overlap110.main()
            check(capture.call_args.args[1],read('results/overlap110.json'))
    report,rows=score110.evaluate()
    check(report,read('results/score110.json'))
    with gzip.open(ROOT/'results/traces110.jsonl.gz') as f:
        check(rows,[json.loads(x) for x in f])
    print('All three trained writers, clarification trials and database replays match.',flush=True)
    net=Writer110()
    check(localize110.run(net),read('results/localize110.json'))
    check(attachment110.run(net),read('results/attachment110.json'))
    if args.node:subprocess.run(['node','eval/parity110.cjs'],cwd=ROOT,check=True)
    result=unittest.TextTestRunner().run(unittest.defaultTestLoader.discover(str(ROOT/'tests')))
    if not result.wasSuccessful():raise SystemExit(1)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--node',action='store_true',help='Also compare both browser models and replay all reply branches.')
    p.add_argument('--audit',action='store_true',help='Regenerate and compare all training stream fingerprints.')
    run(p.parse_args())
