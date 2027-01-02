"""Keep the second round separate from the original 2.5 evaluation."""
import hashlib,json,sys
from pathlib import Path
here=Path(__file__).resolve().parent
root=here.parent
def verify(lock=False):
    files=[root/'results/freeze.json',root/'reserve/reserve.json',root/'reserve/SHA256SUMS',
           *[here/n for n in ['discourse.js','runtime.cjs','pack.py','evaluate.cjs','score_paths.py']]]
    sums={p.relative_to(root).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in files}
    assert sums['reserve/SHA256SUMS']=='ce5121b6c6b5431a18da97c003e4a6ce70ac10bdd3f68ca3e1a0b31bd923e3fb'
    manifest=here/'lock.json'
    if lock:
        with manifest.open('x',encoding='utf8',newline='\n') as f:
            json.dump(dict(primary='Paths seed 11',comparator='frozen 2.5',controls=['2.4 main','rules','learned'],
                     scoring='Exact action, value set and evidence set on reserve. Original panels are development replays only. Same scoring and paired bootstrap as round one.',sha256=sums),f,indent=2)
            f.write('\n')
    assert sums==json.loads(manifest.read_text())['sha256']
    print('Paths lock verified.')
if __name__=='__main__':verify('--lock' in sys.argv)
