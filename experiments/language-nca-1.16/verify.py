"""Reproduce the frozen two-turn study, the earlier controls and portable export."""
import argparse,gzip,json,subprocess,unittest
import torch
from lnca.io import ROOT,digest
from eval import score116,overlap116,continuity116
from review_study import application,benchmark,replay,gates
from revision import writer
from eval import development116
from refinement import editor,score,overlap,freeze as second
import freeze
from writer116 import export
from review115 import export as review_export
from viewer.pack import OUT,render
read=overlap116.read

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
    benchmark.verify()
    assert application.export()==(ROOT/'viewer/commitment/review.js').read_bytes()
    with gzip.open(ROOT/'review_study/traces.jsonl.gz') as f:review_rows=list(map(json.loads,f))
    review_report=read('review_study/results.json')
    check(benchmark.summarize(review_rows),review_report)
    assert len(review_rows)==257
    for r in review_rows:
        if r['panel']=='blind':continue
        assert r['gold']==r['predictions']['final']
        if r['gold']:
            assert len(r['proposals']['final'])==1 and r['proposals']['final'][0]['status']=='REVIEW'
    if args.audit:check(benchmark.audit(),read('review_study/overlap.json'))
    if not args.saved:
        check(gates.run(),read('review_study/gates.json'))
        scores,traces=benchmark.run()
        check(scores,review_report)
        check(traces,review_rows)
        check(replay.replay(),read('review_study/replay.json'))
    if args.node:subprocess.run(['node','review_study/parity.cjs'],cwd=ROOT,check=True)
    print('Review validator and application checks match.',flush=True)
    second.verify()
    assert editor.export()==(ROOT/"viewer/decision/weights.js").read_bytes()
    manifest=ROOT/'SHA256SUMS'
    if manifest.exists():
        for line in manifest.read_text(encoding='utf8').splitlines():
            h,key=line.split('  ',1)
            assert digest(ROOT/key)==h,key
    assert OUT.read_bytes()==render()
    assert export()==(ROOT/'viewer/heads116.js').read_bytes()
    assert writer.export()==(ROOT/'viewer/context/heads115.js').read_bytes()
    assert review_export()==(ROOT/'viewer/approval/rules.js').read_bytes()
    for seed in [11,23,47]:
        for kind,n in [('open',192000),('reply',179200)]:
            fit=read(f'results/fit-{kind}116-{seed}.json')
            assert fit['parameters']==178694 and fit['steps']*fit['batch']==n==sum(fit['classes'])
            assert fit['sha']==digest(ROOT/f'weights/{kind}116-{seed}.npz')
    if args.audit:
        check(overlap116.run(),read('results/overlap116.json'))
        check(overlap.run(),read('refinement/overlap.json'))
        print('Training streams match.',flush=True)
    study(score116,'results','116',args)
    study(score,'refinement','',args)
    if not args.saved:
        check(development116.run(),read('results/development116.json'))
        check(continuity116.run(),read('results/continuity116.json'))
        print('Both public 1.15 panels and transfer pairs match.',flush=True)
    result=unittest.TextTestRunner().run(unittest.defaultTestLoader.discover(str(ROOT/'tests')))
    if not result.wasSuccessful():raise SystemExit(1)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--node',action='store_true',help='Compare the JavaScript model with Python and replay XDB.')
    p.add_argument('--audit',action='store_true',help='Regenerate all training streams and check overlap.')
    p.add_argument('--saved',action='store_true',help='Check stored traces and skip full Python model replay.')
    run(p.parse_args())
