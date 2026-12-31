"""Exact ID overlap check. No rehearsal examples or weights leave local storage."""
from pathlib import Path
import hashlib,sys,json,contextlib,io
import numpy as np
here=Path(__file__).resolve().parent
root=here.parents[1]
sys.path.insert(0,str(root))
import refine,train
work=Path(sys.argv[1]).resolve()
def read(p):return json.loads(p.read_text(encoding='utf8'))
writer=read(work/'robust'/'writer.json')
cfg=writer['refinement']
with contextlib.redirect_stdout(io.StringIO()):
    training,validation,meta=train.examples(work,False)
    original={tuple(x) for x,_ in training}
    dev={tuple(x) for x,_ in validation}
    del training,validation
    extra=refine.extra()
for k in ['training','development']:
    assert meta[k]==writer['recipe']['data'][k]
sha=hashlib.sha256()
for kind,x,y in extra:
    sha.update(np.array(x+y,np.uint16).tobytes())
assert sha.hexdigest()==cfg['data']
assert len(extra)==cfg['rows']
additional={tuple(x) for _,x,_ in extra}
report={'base':meta['training'],'validation':meta['development'],'additional':cfg['data'],'size':len(extra),'audit':{}}
for arm in ('canonical','candidate'):
    probes=read(work/'fresh'/arm/'traces.json')
    assert len(probes)==90
    report['audit'][arm]=[(r['input']['id'],tuple(r['input']['ids'])) for r in probes]
for arm in ('challenge','challenge-refined'):
    probes=[json.loads(x) for x in (work/arm/'trained.jsonl').read_text(encoding='utf8').splitlines()]
    assert len(probes)==100
    report['audit'][arm]=[(r['id'],tuple(r['ids'])) for r in probes]
for name,rows in list(report['audit'].items()):
    report['audit'][name]={k:[p for p,s in rows if s in data] for k,data in [('base',original),('validation',dev),('additional',additional)]}
(work/'fresh'/'overlap.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf8')
print(report)
