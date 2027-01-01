"""Deterministic sweep registry. Single process per job, one job per selected GPU."""
from pathlib import Path
from contextlib import contextmanager
import json,time,subprocess,sys,os
from .model import SIZES,census
from .train import BUDGETS,ROOT,run,report,digest

def read(path):return json.loads(Path(path).read_text(encoding='utf8'))
def job(size,arm,seed,variant='base',profile='main'):
    return dict(size=size,arm=arm,seed=seed,profile=profile,variant=variant)
def name(j):return '{profile}-{size}-{arm}-{seed}-{variant}'.format(**j)
def plan(suite):
    if suite=='main':
        return [job(s,a,i) for i in [11,23,47] for s in SIZES for a in ('raw','swapped')]
    if suite=='controls':
        return [job('10M',a,11,v) for a,v in [('raw','full'),('swapped','full'),('syntax','base'),
               ('raw','no-grid'),('raw','predict-value'),('raw','mask-value')]]
    if suite=='pilots':
        return [job(s,a,11,profile='pilot') for s in ('1M','10M') for a in ('raw','swapped')]
    raise ValueError(suite)
def budget(j):
    limits=BUDGETS[j['profile']].copy()
    if j['variant']=='full':
        limits[0]=read(ROOT/'data/provenance.json')['splits']['train']['tokens'] if j['arm']=='raw' else read(ROOT/'data/train-swapped-11-0-wiki-v1.json')['tokens']
    return limits
def status(j):
    out=ROOT/'runs'/name(j)
    meta=out/'complete.json'
    if meta.exists():return 'completed'
    if (out/'failed.json').exists():return 'failed'
    if (out/'lock').exists():return 'running'
    if (out/'resume.pt').exists():return 'interrupted'
    return 'unrun'
def ledger():
    rows=[]
    for suite in ['pilots','main','controls']:
        for j in plan(suite):
            folder=ROOT/'runs'/name(j)
            entry=dict(id=name(j),suite=suite,**j,state=status(j),parameters=SIZES[j['size']]['n'],budget=budget(j))
            if entry['state']=='completed':
                result=read(folder/'complete.json')
                entry.update(sha256=result['freeze'],phases=result['history'])
            rows.append(entry)
    report(ROOT/'results/jobs.json',rows)
    report(ROOT/'results/census.json',list(census()))
    return rows
def run_job(j,device,steps=0,fp32=False):
    folder=ROOT/'runs'/name(j)
    folder.mkdir(parents=True,exist_ok=True)
    lock=folder/'lock'
    with lock.open('x') as f:f.write(str(os.getpid()))
    try:
        if j['variant']=='full' and j['arm']=='swapped':
            from .corpus import cache_view
            cache_view('swapped',11,0)
        options=dict(**j,device=device,max_steps=steps,fp32=fp32,full_tokens=budget(j)[0])
        if j['variant'] in ('predict-value','mask-value'):
            from .objective import run_control
            result=run_control(options)
        else:result=run(**options)
        if result:
            subprocess.run([sys.executable,'-B','-c',
                'from lnca.runtime import load; import sys,torch; torch.set_num_threads(2); [load(sys.argv[1],phase=i) for i in range(1,5)]',str(folder)],
                check=True)
        (folder/'failed.json').unlink(missing_ok=True)
    except BaseException as e:
        report(folder/'failed.json',dict(error=str(e),when=time.time()))
        raise
    finally:
        lock.unlink(missing_ok=True)
        ledger()
