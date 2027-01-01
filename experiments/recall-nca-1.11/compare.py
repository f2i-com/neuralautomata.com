"""Replay the first scored build and compare the independent test outcomes directly."""
import csv, json, shutil, tempfile, subprocess, sys
from collections import Counter
from pathlib import Path
from evaluate import ROOT, RESULT, digest, check

def rows(path):
    with path.open(encoding='utf8',newline='') as fp:
        return list(csv.DictReader(fp))

def run():
    check()
    expected=json.loads((ROOT/'scored/digests.json').read_text())
    with tempfile.TemporaryDirectory(prefix='NCA111initial') as d:
        work=Path(d)
        (work/'viewer').mkdir()
        for name in ['language.py','freeze.json','dialogue.py','export.py','evaluate.py']:shutil.copyfile(ROOT/'scored'/name,work/name)
        for name in ['grammar.js','links.js']:shutil.copyfile(ROOT/name,work/name)
        for name in ['previous','holdout']:shutil.copytree(ROOT/name,work/name)
        for name in ['export.py','evaluate.py']:
            subprocess.run([sys.executable,'-X','utf8','-B',name],cwd=work,check=True)
        for name,h in expected.items():
            path=work/'results'/name
            if name.startswith('stress'):
                assert digest(RESULT/name)==h
                continue
            assert digest(path)==h,name
            if name.endswith('.csv'):
                before,after=rows(path),rows(RESULT/name)
                fresh=lambda data:[r for r in data if r['panel']=='holdout']
                assert fresh(before)==fresh(after),name
                print(name,'identical independent test records',len(fresh(before)))
                if name=='answers.csv':
                    assert len(before)==len(after)
                    print('Changed earlier answers by set',Counter(a['panel'] for a,b in zip(before,after) if a!=b))
            else:
                a,b=[json.loads(p.read_text()) for p in (path,RESULT/name)]
                for score in (a,b):
                    for model in ('1.10','1.11'):score[model].pop('previous')
                assert a==b
        print('Original digests verified. The two builds agree on all fresh test results.')
if __name__=='__main__':run()
