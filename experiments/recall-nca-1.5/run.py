"""Run selected checks from any directory without overwriting training checkpoints."""
import argparse
import os
from pathlib import Path
import subprocess
import sys

ROOT=Path(__file__).resolve().parent
TASKS={
    'reference':['reference/run.py','reference/damage.py','reference/legacy.py','reference/figure.py'],
    'smoke':['-m unittest -v test_recall','recall.py'],
    'verify':['-m unittest -v test_recall','audit.py','verify.py'],
    'language':['fieldtest/run.py --first','fieldtest/run.py','fresh/run.py'],
    'study':['study.py','damage.py'],
    'lab':['export.py','viewer/pack.py','verify.py'],
}
TASKS['full']=sum((TASKS[k] for k in ('reference','study','language','verify')),[])


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('task',choices=TASKS)
    opts=parser.parse_args()
    env=dict(os.environ,OPENBLAS_NUM_THREADS='1',OMP_NUM_THREADS='1')
    for cmd in TASKS[opts.task]:
        print('Running',cmd,flush=True)
        subprocess.run([sys.executable,'-B','-X','utf8',*cmd.split()],cwd=ROOT,check=True,env=env)
