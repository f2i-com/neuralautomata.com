import json,sys,hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import freeze
def verify(lock=False):
    freeze.verify()
    hashes=freeze.hashes()
    for name in ['routed/events.js','routed/runtime.cjs','evaluate.cjs','reserve/reserve.json']:
        hashes[name]=hashlib.sha256((ROOT/name).read_bytes()).hexdigest()
    assert hashes['reserve/reserve.json']==(ROOT/'reserve/SHA256SUMS').read_text().split()[0]
    path=ROOT/'routed/results/freeze.json'
    if lock:
        with path.open('x',encoding='utf8',newline='\n') as f:
            json.dump(dict(scope='Reserve set only. All other sets now exposed.',primary='routed',controls=['preview','current','lexical'],scoring='Same as results/freeze.json',sha256=hashes),f,indent=2)
            f.write('\n')
    assert json.loads(path.read_text())['sha256']==hashes
    print('Routed freeze verified.')
if __name__=='__main__':verify('--lock' in sys.argv)
