"""Hold all six learned selectors fixed and substitute each greedy writer."""
import argparse, hashlib, shutil, json, subprocess, sys
from pathlib import Path
from collections import defaultdict
import numpy as np

HERE=Path(__file__).resolve().parent
p=argparse.ArgumentParser()
p.add_argument('--from-run',required=True,type=Path)
p.add_argument('--out',required=True,type=Path)
p.add_argument('--device',default='cpu')
p.add_argument('--writer',type=Path,help='Alternative directory containing a verified writer.json and recall.bin')
a=p.parse_args()
origin=a.from_run.resolve()
root=a.out.resolve()
if origin==root or origin in root.parents: raise ValueError('Use a new output path outside the archived run')
def digest(x):return hashlib.sha256(x.read_bytes()).hexdigest()
def rows(path):return [json.loads(x) for x in path.read_text(encoding='utf8').splitlines()]
def indexed(path):
    rs=rows(path)
    table={x['id']:x for x in rs}
    assert len(table)==len(rs)
    return table
inp=origin/'writer.jsonl'
source=indexed(inp)
assert len(source)==10800
selected=rows(origin/'predictions.jsonl')+rows(origin/'gold.jsonl')
assert all(source[x['id']]=={'id':x['id'],'ids':x['ids']} for x in selected)
report={'writerInputs':digest(inp),'protocol':'Fixed retrieved turns. Strict raw both sides. Average matched seeds within world. 10,000 paired bootstrap draws.'}
worlds=defaultdict(lambda:defaultdict(lambda:defaultdict(dict)))
for arm,backend in [('original',HERE.parent/'batch.py'),('trained',HERE/'eval/backend.py')]:
    folder=root/arm
    folder.mkdir(exist_ok=True,parents=True)
    for item in ['predictions.jsonl','gold.jsonl','test.jsonl','test.windows.jsonl','test.labels.jsonl']:
        shutil.copyfile(origin/item,folder/item)
    gen=folder/'generated.jsonl'
    extra=[]
    if arm=='trained' and a.writer:
        expected=json.loads((a.writer/'writer.json').read_text())['sha256']
        extra=['--model',a.writer/'recall.bin','--sha256',expected]
    subprocess.run([sys.executable,'-B',backend,'--device',a.device,'--batch','64','--input',inp,'--output',gen,*extra],check=True)
    subprocess.run(['node',HERE.parent/'selector/diagnose.mjs',folder,'grade'],check=True)
    output=indexed(gen)
    assert output.keys()==source.keys() and all(x['status']=='ok' for x in output.values())
    grades=indexed(folder/'grades.jsonl')
    assert grades.keys()==source.keys()
    report[arm]=dict(complete=len(output),sha256=digest(gen),pending=sum(x['judgment']=='pending' for x in grades.values()))
    if arm=='original':
        released=indexed(origin/'generated.jsonl')
        report[arm]['changedIDs']=sum(x['tokens']!=released[key]['tokens'] for key,x in output.items())
    cases=indexed(origin/'test.jsonl')
    for item in selected:
        c=cases[item['caseId']]
        if c['family']=='intent': continue
        key=item['run'].split('-')[0]
        m=worlds[key][c['world']][item['run']]
        m.setdefault(arm,[]).append(grades[item['id']]['judgment'])
report['arms']={}
for name,ws in worlds.items():
    assert len(ws)==500
    matrix=[]
    for _,runs in sorted(ws.items()):
        assert len(runs)==(3 if name in ('joint','reply') else 1)
        assert all(len(v[a])==2 for a in ('original','trained') for v in runs.values())
        matrix.append([[all(g=='pass' for g in v[a]) for a in ['original','trained']] for v in runs.values()])
    scores=np.array(matrix,dtype=float)
    n=scores.shape[0]*scores.shape[1]
    diff=(scores[:,:,1]-scores[:,:,0]).mean(axis=1)*100
    samples=np.random.default_rng(62905).integers(0,len(ws),size=(10000,len(ws)),dtype=np.int32)
    report['arms'][name]=dict(pairs=n,old=int(scores[:,:,0].sum()),new=int(scores[:,:,1].sum()),
                              pp=float(diff.mean()),ci=np.percentile(diff[samples].mean(1),[2.5,97.5]).tolist())
print(report)
(root/'results.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf8')
