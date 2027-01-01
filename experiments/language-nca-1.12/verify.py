"""Re-evaluate both 1.12 experiments and the lab's portable model."""
import argparse,gzip,json,subprocess,unittest
import torch
from lnca.io import ROOT,digest
from eval import score112,overlap112,continuity112
from routing import evaluate as expanded,model
from writer112 import export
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
    expanded.lock()
    torch.set_num_threads(2)
    manifest=ROOT/'SHA256SUMS'
    if manifest.exists():
        for line in manifest.read_text(encoding='utf8').splitlines():
            h,key=line.split('  ',1)
            assert digest(ROOT/key)==h,key
    assert OUT.read_bytes()==render()
    assert export()==(ROOT/'viewer/heads112.js').read_bytes()
    assert model.export()==(ROOT/'viewer/automatic/heads112.js').read_bytes()
    read=overlap112.read
    for seed in [11,23,47]:
        for kind,n in [('route112',96000),('bind112',224000),('expanded',140800)]:
            folder='routing' if kind=='expanded' else 'results'
            weights='routing' if kind=='expanded' else 'weights'
            fit=read(f'{folder}/fit-{kind}-{seed}.json')
            assert fit['parameters']==178694 and fit['steps']*fit['batch']==n
            assert fit['sha']==digest(ROOT/f'{weights}/{kind}-{seed}.npz')
    if args.audit:
        check(overlap112.run(),read('results/overlap112.json'))
        check(expanded.audit(),read('results/second-overlap112.json'))
        print('All training streams and both overlap audits match.',flush=True)
    for study,name,trace in [(score112,'score112','traces112'),(expanded,'expanded112','expanded112')]:
        report,rows=study.evaluate()
        check(report,read('results/'+name+'.json'))
        with gzip.open(ROOT/('results/'+trace+'.jsonl.gz')) as f:
            check(rows,[json.loads(x) for x in f])
        print(name,'decisions and XDB replay confirmed.',flush=True)
        if args.node:
            subprocess.run(['node','eval/parity112.cjs']+(['--expanded'] if study==expanded else []),cwd=ROOT,check=True)
    check(continuity112.run(),read('results/continuity112.json'))
    result=unittest.TextTestRunner().run(unittest.defaultTestLoader.discover(str(ROOT/'tests')))
    if not result.wasSuccessful():raise SystemExit(1)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--node',action='store_true',help='Compare both JavaScript classifiers and XDB replays.')
    p.add_argument('--audit',action='store_true',help='Resample all training streams for the overlap checks.')
    run(p.parse_args())
