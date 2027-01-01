from pathlib import Path
import hashlib,json,os
from .tokens import ROOT
def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()
def write(path,obj):
    p=Path(path)
    data=json.dumps(obj,ensure_ascii=False,indent=2)+'\n'
    p.parent.mkdir(exist_ok=True,parents=True)
    tmp=p.with_suffix('.tmp')
    tmp.write_bytes(data.encode())
    tmp.replace(p)
