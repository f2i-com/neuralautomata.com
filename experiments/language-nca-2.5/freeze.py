"""Freeze inference, weights and protocol before inspecting questions."""
from pathlib import Path
import sys,json,hashlib
root=Path(__file__).resolve().parent
def verify(lock=False):
    files=[p for p in (root/'viewer').glob('*.js') if p.name!='app.js']+[root/'viewer/runtime.cjs',root/'fit.py',root/'evaluate.cjs',root/'score.py',*sorted((root/'results').glob('speech-*.js'))]+[root/f'independent/{name}.json' for name in ['panel','stress']]
    sha={p.relative_to(root).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(files)}
    p=root/'results/freeze.json'
    if lock:
        with p.open('x',encoding='utf8',newline='\n') as f:
            json.dump(dict(primary='combined',seed=11,secondary=[23,47],control=['2.4 main','rules','learned'],scoring='Action and unordered case-folded value set and exact supporting sentence set. Empty proof required on unknown. Turns in order. Separate panel and stress. Paired family bootstrap, 10000 draws, percentile 95%.',sha256=sha),f,indent=2)
            f.write('\n')
    assert sha==json.loads(p.read_text())['sha256']
    print('Inference and independent sets verified.')
if __name__=='__main__':verify('--lock' in sys.argv)
