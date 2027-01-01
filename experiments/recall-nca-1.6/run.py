"""One-command CPU evaluation using the frozen checkpoints."""
import argparse
import os
from pathlib import Path
import subprocess
import sys

ROOT=Path(__file__).resolve().parent
TASKS={
    'smoke':['-m unittest -v test_recall'],
    'language':['evaluate.py','audit.py'],
    'combined':['combined.py'],
    'reference':['transition/reference.py','transition/damage.py'],
    'transition':['transition/train.py','transition/export.py','transition/verify.py',
                  'transition/analysis.py','transition/plot.py'],
    'lab':['export.py','viewer/pack.py','verify.py'],
    'verify':['-m unittest -v test_recall','audit.py','verify.py','transition/verify.py']}
TASKS['full']=sum((TASKS[k] for k in ('smoke','language','reference','transition','combined','lab')),[])


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('task',choices=TASKS)
    args=p.parse_args()
    env=dict(os.environ,OPENBLAS_NUM_THREADS='1',OMP_NUM_THREADS='1')
    for cmd in TASKS[args.task]:
        print('Running',cmd,flush=True)
        subprocess.run([sys.executable,'-B','-X','utf8',*cmd.split()],cwd=ROOT,check=True,env=env)
