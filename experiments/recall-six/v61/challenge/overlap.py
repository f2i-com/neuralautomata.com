"""Post-run overlap diagnostic. Export aggregate counts and matching probe IDs, never training rows."""
import contextlib
import io
import json
import sys
from pathlib import Path
HERE=Path(__file__).resolve().parent
ROOT=HERE.parent
OUT=Path(sys.argv[1]) if len(sys.argv)>1 else HERE.parents[4]/'recall61-work'/'challenge'
sys.path.insert(0,str(ROOT))
from train import examples
def read(name):
    return [json.loads(r) for r in (OUT/(name+'.jsonl')).read_text(encoding='utf8').splitlines()]
writer=json.loads((ROOT/'writer.json').read_text(encoding='utf8'))
with contextlib.redirect_stdout(io.StringIO()):
    train,dev,meta=examples(OUT,False)
for key in ['training','development','train','dev']:
    assert meta[key]==writer['recipe']['data'][key],key
tr={tuple(x) for x,_ in train}
dv={tuple(x) for x,_ in dev}
cases=read('cases')
report={'scope':'exact full token ID sequences for fine-tuning and its development split only','training':meta['training'],'development':meta['development']}
for arm in ['base','trained']:
    rows=read(arm)
    assert len(rows)==len(cases)==100
    if arm=='trained':
        assert all(r['model']==writer['sha256'] for r in rows)
    groups={}
    matches=[]
    for c,r in zip(cases,rows):
        assert c['id']==r['id']
        group=groups.setdefault(c['kind'],{'total':0,'training':0,'development':0})
        seq=tuple(r['ids'])
        group['total']+=1
        group['training']+=int(seq in tr)
        group['development']+=int(seq in dv)
        if seq in tr or seq in dv:
            matches.append(c['id'])
    report[arm]=groups
    report[arm+'_shared_probes']=matches
(OUT/'overlap.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf8')
print(report)
