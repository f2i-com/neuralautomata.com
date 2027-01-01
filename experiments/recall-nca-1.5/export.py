import json
from pathlib import Path
from language import VOC, REL, VAL, ACT

ROOT=Path(__file__).resolve().parent
def build():
    w=json.loads((ROOT/'runs/seed-1.json').read_text())
    data=dict(vocab=VOC,relations=REL,values=VAL,acts=ACT,**{k:w[k] for k in ('text','memory','gates')})
    source=(ROOT/'engine.template.js').read_text(encoding='utf8')
    assert source.count('__MODEL__')==1
    return source.replace('__MODEL__',json.dumps(data,separators=(',',':'),allow_nan=False)).encode()

if __name__=='__main__':
    (ROOT/'viewer').mkdir(exist_ok=True)
    (ROOT/'viewer/engine.js').write_bytes(build())
