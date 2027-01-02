"""Verify the primary study, the follow-up and the assembled 1.17 lab."""
import argparse,gzip,json,subprocess,unittest
import torch
from lnca.io import ROOT,digest
from eval import contrast117,continuity117
from stance import freeze,writer,score,overlap
from viewer.pack import OUT,render

def read(name):return json.loads((ROOT/name).read_bytes())

def check(a,b,path='study'):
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
    freeze.verify()
    contrast117.verify()
    manifest=ROOT/'SHA256SUMS'
    if manifest.exists():
        for line in manifest.read_text(encoding='utf8').splitlines():
            h,key=line.split('  ',1)
            assert digest(ROOT/key)==h,key
    assert OUT.read_bytes()==render()
    assert writer.export()==(ROOT/'viewer/stance/weights.js').read_bytes()
    with gzip.open(ROOT/'stance/traces.jsonl.gz') as f:rows=[json.loads(s) for s in f]
    base=read('stance/score.json')
    assert len(rows)==1152
    check(score.summarize(rows),{k:v for k,v in base.items() if k!='storage'})
    assert base['storage']['branches']==3456
    assert sum(len(d['added']) for r in rows for d in r['responses'].values())==base['storage']['appended']
    follow=read('contrast117/traces.json')
    assert len(follow)==192
    check(contrast117.summarize(follow),read('contrast117/report.json'))
    matches=read('contrast117/overlap.json')
    if args.audit:
        check(overlap.run(),read('stance/overlap.json'))
        check(contrast117.audit(),matches)
        print('Generated training streams and overlap checks match.',flush=True)
    if not args.saved:
        report,new=score.evaluate()
        check(report,base);check(new,rows)
        print('Matched 1,152 original traces and 3,456 branches.',flush=True)
        report,new=contrast117.run(matches)
        check(report,read('contrast117/report.json'));check(new,follow)
        check(continuity117.run(),read('results/continuity117.json'))
        print('Matched 192 follow-up traces and earlier controls.',flush=True)
    if args.node:
        for script in ['stance/parity.cjs','contrast117/parity.cjs']:
            subprocess.run(['node',script],cwd=ROOT,check=True)
    result=unittest.TextTestRunner().run(unittest.defaultTestLoader.discover(str(ROOT/'tests')))
    if not result.wasSuccessful():raise SystemExit(1)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--node',action='store_true',help='Run the browser model in Node and replay XDB.')
    p.add_argument('--audit',action='store_true',help='Replay all three new training streams.')
    p.add_argument('--saved',action='store_true',help='Use saved traces instead of running complete inference again.')
    run(p.parse_args())
