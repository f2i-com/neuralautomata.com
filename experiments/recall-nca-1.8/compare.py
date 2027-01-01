"""Replay the original frozen prototype on the new panel without changing its code."""
import tempfile,shutil,subprocess,json,sys,csv
from pathlib import Path
from evaluate import ROOT,RESULT,digest,write,check

def main():
    check()
    with tempfile.TemporaryDirectory() as folder:
        d=Path(folder)/'study'
        shutil.copytree(ROOT/'first',d)
        shutil.copytree(ROOT/'baseline',d/'baseline')
        (d/'viewer').mkdir()
        shutil.copytree(ROOT/'validation',d/'validation')
        def call(*cmd):
            subprocess.run([sys.executable,'-X','utf8','-B',*cmd],cwd=d,check=True)
        call('export.py')
        frozen=json.loads((d/'freeze.json').read_text())
        for name,expected in frozen.items():assert digest(d/name)==expected,name
        call('-c',"""from evaluate import *
questions=[]
for seed in range(1,6):
    q,_,_=replay('validation','1.8',Reader(seed),None)
    questions.extend(q)
write('prototype.csv',questions)
""")
        archived=list(csv.DictReader((d/'results/prototype.csv').open(encoding='utf8')))
    current=list(csv.DictReader((RESULT/'answers.csv').open(encoding='utf8')))
    rows=[]
    for a,b in zip(archived,[r for r in current if r['model']=='1.8' and r['panel']=='validation'],strict=True):
        assert all(a[k]==b[k] for k in ('seed','script','question_id','expected','question'))
        rows.append(dict(seed=a['seed'],script=a['script'],group=a['group'],question=a['question'],
                         expected=a['expected'],first=a['answer'],final=b['answer'],first_ok=a['correct'],final_ok=b['correct']))
    assert len(rows)==480
    write('comparison.csv',rows)
    print('Prototype then revision, out of',len(rows),sum(int(r['first_ok']) for r in rows),sum(int(r['final_ok']) for r in rows))
if __name__=='__main__':main()
