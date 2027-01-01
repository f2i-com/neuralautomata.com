"""Verify frozen inference and replay both studies with the distributed artifacts."""
import argparse,gzip,json,subprocess,unittest
import torch
from lnca.io import ROOT,digest
from eval import score19,regression19,overlap19
from guard import evaluate as detail
from guard.detail import export as detail_export
from writer19 import export
from viewer.pack import OUT,render

def same(a,b,path='root'):
    if isinstance(a,dict):
        assert a.keys()==b.keys(),path
        for k,v in a.items():same(v,b[k],path+'.'+k)
    elif isinstance(a,(tuple,list)):
        assert len(a)==len(b),path
        for i,(x,y) in enumerate(zip(a,b,strict=True)):same(x,y,path+'.'+str(i))
    elif isinstance(a,float):assert abs(a-b)<1e-4,(path,a,b)
    else:assert a==b,(path,a,b)

def saved(name):
    return score19.read('results/'+name+'.json')

def run(args):
    if not __debug__:raise RuntimeError('Keep assertions enabled.')
    torch.set_num_threads(2)
    detail.check()
    manifest=ROOT/'SHA256SUMS'
    if manifest.exists():
        for line in manifest.read_text(encoding='utf8').splitlines():
            h,k=line.split('  ',1)
            assert digest(ROOT/k)==h,k
    assert OUT.read_bytes()==render()
    assert export()==(ROOT/'viewer/heads19.js').read_bytes()
    assert detail_export()==(ROOT/'viewer/review/heads.js').read_bytes()
    for seed in (11,23,47):
        fit=saved('fit-writer19-'+str(seed))
        assert fit['sha']==digest(ROOT/f'weights/writer19-{seed}.npz')
        assert fit['parameters']==159036 and fit['steps']*fit['batch']==172800
    assert digest(ROOT/'guard/detail.npz')==saved('fit-detail')['sha']
    overlap=saved('overlap19')
    for k,v in overlap['sha256'].items():assert digest(ROOT/k)==v,k
    checks=saved('detail19')
    if args.audit:
        same(overlap19.audit(),overlap)
        same(detail.matches(),checks['overlap'])
    report,rows=score19.evaluate()
    same(report,saved('score19'))
    with gzip.open(ROOT/'results/traces19.jsonl.gz') as f:
        same(rows,[json.loads(x) for x in f])
    print('Replayed 2,304 reports, 2,304 questions and the matched controls.',flush=True)
    same(detail.evaluate(checks['overlap']),checks)
    print('Replayed the evidence check and 576 fresh reports.',flush=True)
    same(regression19.replay(),saved('regression19'))
    assert saved('dialogue')['summary']['correct']==360
    regression=saved('preservation17')
    for k,n in [('paired',600),('middle',2700)]:assert regression[k]['1.7']['total']['correct']==n
    assert regression['dated']['total']['correct']==600
    if args.node:subprocess.run(['node','eval/parity19.cjs'],cwd=ROOT,check=True)
    result=unittest.TextTestRunner().run(unittest.defaultTestLoader.discover(str(ROOT/'tests')))
    if not result.wasSuccessful():raise SystemExit(1)

if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--node',action='store_true',help='Also compare JavaScript inference, evidence and XDB.')
    cli.add_argument('--audit',action='store_true',help='Also regenerate exact wording checks for both studies.')
    run(cli.parse_args())
