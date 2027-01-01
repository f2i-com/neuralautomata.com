"""Recreate the first model and separate changes in probing from model changes."""
from pathlib import Path
import sys, shutil, subprocess, tempfile
from evaluate import ROOT

# The archived scorer is kept unchanged. Only the second pass below isolates its probes.
ISOLATE = """
import evaluate as e
e.check()
base=e.prior.Session.ask
def isolate(g,q):
    try:return base(g.copy(),q)
    finally:g.wait(7)
e.prior.Session.ask=isolate
gold=e.json.loads((e.ROOT/'blind/facts.json').read_text(encoding='utf8'))
for model in ('1.8','1.9'):
    q=f=0
    for seed in range(1,6):
        answers,records,_=e.replay('blind',model,e.Reader(seed),gold)
        q+=sum(t['correct'] for t in answers)
        f+=sum(t['exact'] for t in records)
    print('First version with isolated probes',model,q,'/ 480 questions,',f,'/ 320 turns')
"""
def main():
    with tempfile.TemporaryDirectory(prefix="recall19-") as d:
        root=Path(d)
        for src in (ROOT/'first').iterdir():
            if src.is_file():shutil.copyfile(src,root/src.name)
        for folder in ['blind','runs','previous']:
            shutil.copytree(ROOT/folder,root/folder)
        def run(*cmd):
            subprocess.run([sys.executable,'-B','-X','utf8',*cmd],cwd=root,check=True)
        run('export.py')
        run('evaluate.py')
        for name in ['answers.csv','decisions.csv','scores.json','sentences.csv']:
            assert (root/'results'/name).read_bytes()==(ROOT/'first/results'/name).read_bytes(),name
        print("Original scores and decisions reproduced",flush=True)
        run('-c',ISOLATE)
if __name__=='__main__':main()
