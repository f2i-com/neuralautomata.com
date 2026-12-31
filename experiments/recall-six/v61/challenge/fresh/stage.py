"""Prepare a self-contained local replay. Keeps source, original freeze and outputs separate."""
import shutil,sys,json,hashlib
from pathlib import Path
here=Path(__file__).resolve().parent
root=here.parents[1]
work=Path(sys.argv[1]).resolve()
new=work/'challenge-refined'
stage=work/'isolated'/'experiments'
arm=stage/'recall-six'/'v61'
if len(sys.argv)==2:
    for group in ['recall-conversation','recall-chat','recall-six']:
        shutil.copytree(root.parents[1]/group,stage/group,ignore=shutil.ignore_patterns('node_modules','__pycache__','*.bin','*.pt','*.softn','*.tgz','checks'))
    new.mkdir()
    for name in ['freeze.json','cases.jsonl','base.contract.json','base.jsonl']:
        shutil.copyfile(work/'challenge'/name,new/name)
else:
    writer=Path(sys.argv[2])
    sha=json.loads((writer/'writer.json').read_text())['sha256']
    assert hashlib.sha256((writer/'recall.bin').read_bytes()).hexdigest()==sha
    for name in ['writer.json','recall.bin']:
        shutil.copyfile(writer/name,arm/name)
    assert (root/'chat.mjs').read_bytes()==(arm/'chat.mjs').read_bytes()
    shutil.copyfile(root.parents[1]/'recall-chat'/'recall.bin',stage/'recall-chat'/'recall.bin')
    print(sha)
