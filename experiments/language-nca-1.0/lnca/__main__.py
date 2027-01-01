"""Command line orchestrator. All evaluation runs in a separate Python process."""
import sys,os,argparse,subprocess,tempfile,json
from pathlib import Path
import torch
from .tokens import ROOT
from .model import SIZES,census
from .train import BUDGETS
from .jobs import job,name,plan,ledger,budget,status,run_job

def call(*args):
    subprocess.run([sys.executable,'-X','utf8','-B',*args],cwd=ROOT,check=True)

def main(argv=None):
    p=argparse.ArgumentParser(prog='python -m lnca')
    cmds=p.add_subparsers(dest='cmd',required=True)
    smoke=cmds.add_parser('smoke')
    smoke.add_argument('--device',default='cpu')
    pre=cmds.add_parser('prepare')
    pre.add_argument('--dataset',choices=['wikitext-103'],default='wikitext-103')
    pre.add_argument('--local')
    schedule=cmds.add_parser('plan')
    schedule.add_argument('--dry-run',action='store_true')
    sweep=cmds.add_parser('sweep')
    for opt in [schedule,sweep]:
        opt.add_argument('--suite',choices=['main','pilots','controls'],default='main')
    sweep.add_argument('--resume',action='store_true')
    sweep.add_argument('--only',nargs='+')
    one=cmds.add_parser('run')
    one.add_argument('--size',choices=SIZES,default='1M')
    one.add_argument('--arm',choices=['raw','swapped','syntax'],default='swapped')
    one.add_argument('--seed',type=int,default=11)
    one.add_argument('--profile',choices=BUDGETS,default='main')
    one.add_argument('--variant',choices=['base','full','mask-value','predict-value','no-grid'],default='base')
    one.add_argument('--max-steps',type=int,default=0)
    one.add_argument('--fp32',action='store_true')
    review=cmds.add_parser('evaluate')
    review.add_argument('--frozen',required=True,action='store_true')
    review.add_argument('--all-complete',action='store_true')
    review.add_argument('--runs',nargs='+')
    review.add_argument('--split',choices=['validation','test'],default='validation')
    export=cmds.add_parser('export')
    export.add_argument('--select',choices=['validation'],default='validation')
    verify=cmds.add_parser('verify')
    verify.add_argument('--corpus',action='store_true')
    for opt in [one,sweep,review]:
        opt.add_argument('--device',default='cuda:0' if torch.cuda.is_available() else 'cpu')
    a=p.parse_args(argv)
    torch.set_num_threads(2)
    if not __debug__:raise RuntimeError('Run without Python -O so that assertions remain enabled')
    if a.cmd=='smoke':
        from .smoke import smoke
        smoke(a.device)
        with tempfile.TemporaryDirectory() as d:
            from .train import run
            run(profile='smoke',device=a.device,folder=d)
        if (ROOT/'viewer/weights.js').exists():
            from .portable import portable
            from .runtime import demo
            r,info=portable()
            for v in ['Perth','Hobart',None]:
                s=demo(r,v)
                print(v,s['commands'],s['plan'],s['exact'],s['grid'])
    elif a.cmd=='prepare':
        from .corpus import prepare
        print(prepare(local=a.local)['splits'])
    elif a.cmd=='plan':
        jobs=plan(a.suite)
        print(json.dumps(list(census()),indent=2))
        for j in jobs:print(name(j),status(j),budget(j))
        print(len(jobs),'jobs',sum(sum(budget(j)) for j in jobs),'training token exposures')
    elif a.cmd=='run':
        run_job(job(a.size,a.arm,a.seed,a.variant,a.profile),a.device,a.max_steps,a.fp32)
    elif a.cmd=='sweep':
        jobs=plan(a.suite)
        if a.only:
            if set(a.only)-{name(j) for j in jobs}:p.error('Unknown job in --only')
            jobs=[j for j in jobs if name(j) in a.only]
        for j in jobs:
            if status(j)=='completed':continue
            if not a.resume and status(j)!='unrun':p.error('Use --resume for an incomplete job')
            call('-m','lnca','run','--size',j['size'],'--arm',j['arm'],'--seed',str(j['seed']),
                 '--variant',j['variant'],'--device',a.device,'--profile',j['profile'])
    elif a.cmd=='evaluate':
        ids=a.runs or ([d.parent.name for d in sorted((ROOT/'runs').glob('*/complete.json'))
                        if not d.parent.name.startswith('smoke-')] if a.all_complete else [])
        if not ids:p.error('No completed jobs specified')
        for k in ids:
            if Path(k).name!=k:p.error('Expected local run IDs')
            call('-m','eval.score',k,'--split',a.split,'--device',a.device)
            call('-m','eval.language',k,'--split',a.split)
            if a.split=='validation':call('-m','eval.conversation','runs/'+k)
        ledger()
    elif a.cmd=='export':
        call('-m','eval.select')
    elif a.cmd=='verify':
        call('-m','unittest','discover','-s','tests')
        from .portable import parity
        parity()
        if a.corpus:
            from .corpus import verify
            verify()
        for line in (ROOT/'SHA256SUMS').read_text().splitlines() if (ROOT/'SHA256SUMS').exists() else []:
            from .train import digest
            h,path=line.split('  ',1)
            assert digest(ROOT/path)==h,path

if __name__=='__main__':main()
