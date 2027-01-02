"""Check both 1.15 studies, their portable networks and the final application."""
import argparse,gzip,json,subprocess,unittest
import torch
from lnca.io import ROOT,digest
from eval import score115,overlap115,continuity115,speech115,review115,transfer
from revision import freeze,writer,score,overlap,continuity
from writer115 import export
from review115 import export as review_export
from viewer.pack import OUT,render
read=overlap115.read

def check(a,b,path='root'):
    if isinstance(a,dict):
        assert a.keys()==b.keys(),path
        for k in a:check(a[k],b[k],path+'.'+str(k))
    elif isinstance(a,(tuple,list)):
        assert len(a)==len(b),path
        for i,(x,y) in enumerate(zip(a,b,strict=True)):check(x,y,path+'.'+str(i))
    elif isinstance(a,float):assert abs(a-b)<.0001,(path,a,b)
    else:assert a==b,(path,a,b)

def study(module,folder,suffix,args):
    path=ROOT/f'{folder}/traces{suffix}.jsonl.gz'
    base=read(f'{folder}/score{suffix}.json')
    with gzip.open(path) as f:rows=[json.loads(x) for x in f]
    assert len(rows)==864
    check(module.summarize(rows),{k:v for k,v in base.items() if k!='storage'})
    assert sum(len(d['added']) for r in rows for d in r['responses'].values())==base['storage']['appended']
    if not args.saved:
        report,new=module.evaluate()
        check(report,base)
        check(new,rows)
    print(folder,'matched 864 traces and 2,592 reply branches.',flush=True)
    if args.node:subprocess.run(['node',f'{folder if not suffix else "eval"}/parity{suffix}.cjs'],cwd=ROOT,check=True)

def run(args):
    torch.set_num_threads(2)
    freeze.verify()
    manifest=ROOT/'SHA256SUMS'
    if manifest.exists():
        for line in manifest.read_text(encoding='utf8').splitlines():
            h,key=line.split('  ',1)
            assert digest(ROOT/key)==h,key
    assert OUT.read_bytes()==render()
    assert export()==(ROOT/'viewer/heads115.js').read_bytes()
    assert writer.export()==(ROOT/'viewer/context/heads115.js').read_bytes()
    assert review_export()==(ROOT/'viewer/approval/rules.js').read_bytes()
    for seed in [11,23,47]:
        for folder,weights,n in [('results','weights',307200),('revision','revision',211200)]:
            fit=read(f'{folder}/fit-intent115-{seed}.json')
            assert fit['parameters']==178694 and fit['steps']*fit['batch']==n==sum(fit['classes'])
            assert fit['sha']==digest(ROOT/f'{weights}/intent115-{seed}.npz')
    if args.audit:
        check(overlap115.run(),read('results/overlap115.json'))
        check(overlap.run(),read('revision/overlap.json'))
        print('Both overlap audits match.',flush=True)
    study(score115,'results','115',args)
    study(score,'revision','',args)
    if not args.saved:
        check(continuity115.run(),read('results/continuity115.json'))
        check(speech115.run(),read('results/speech115.json'))
        check(continuity.run(),read('revision/continuity.json'))
        print('Earlier studies and indirect speech controls match.',flush=True)
    check(review115.run(),read('results/review115.json'))
    check(transfer.run(),read('results/transfer115.json'))
    result=unittest.TextTestRunner().run(unittest.defaultTestLoader.discover(str(ROOT/'tests')))
    if not result.wasSuccessful():raise SystemExit(1)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--node',action='store_true',help='Compare both JavaScript models with Python and replay XDB.')
    p.add_argument('--audit',action='store_true',help='Regenerate all training streams and both overlap checks.')
    p.add_argument('--saved',action='store_true',help='Check stored traces and skip full Python model replay.')
    run(p.parse_args())
