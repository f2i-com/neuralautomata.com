"""Hash the book inference inputs separately from the presentation."""
from pathlib import Path
import sys,json,hashlib
here=Path(__file__).resolve().parent
root=here.parent
def check(lock=False):
    files=[here/p for p in ['query.js','store.js','worker.js','runtime.cjs','assemble.py','evaluate.cjs','holdout/cases.json','holdout/NOTES.md','holdout/SHA256SUMS']]
    files+=[root/p for p in ['runtime.cjs','reader/conversation.js','kit/events.js','build.py','results/freeze.json','paths/lock.json']]
    h={p.relative_to(root).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in files}
    assert h['book/holdout/cases.json']=='ee2504fb45886997fe7e25c459f25f38e1dc23c2f081bcf7deb57e124ecccaf1'
    data=dict(scoring='Primary combined. Exact action, unordered case-folded values and set of verbatim supporting sentences. Empty values and evidence for nonanswers. Secondary graph, reset and search. Synthetic provisional results.',sha256=h)
    path=here/'freeze.json'
    if lock:
        with path.open('x',encoding='utf8',newline='\n') as f:f.write(json.dumps(data,indent=2)+'\n')
    assert data==json.loads(path.read_text('utf8'))
if __name__=='__main__':check('--lock' in sys.argv)
