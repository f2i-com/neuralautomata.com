"""Prepare an isolated working copy with the original model and scoring protocol."""
import json,shutil,sys
from pathlib import Path
from lnca.io import ROOT,digest

def restore(folder):
    out=Path(folder).resolve()
    if out.is_relative_to(ROOT) or out.exists():raise ValueError('Choose an unused folder outside the experiment')
    old=ROOT/'round1'
    files=json.loads((old/'freeze.json').read_bytes())
    out.mkdir(parents=True)
    for name in [*files,'freeze.json','freeze.py','eval/__init__.py','eval/audit.py','eval/lengths.py','eval/stress.py','eval/dialogue.py']:
        source=old/name if (old/name).is_file() else ROOT/name
        if name in files:assert digest(source)==files[name]
        path=out/name
        path.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(source,path)
    print('Restored',len(files),'first-run inputs in',out)

if __name__=='__main__':restore(sys.argv[1])
