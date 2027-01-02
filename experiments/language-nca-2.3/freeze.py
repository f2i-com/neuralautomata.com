"""Record the chosen inference and scoring protocol prior to panel inspection."""
import json,hashlib,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parent
def hashes():
    files=[f for f in (ROOT/'viewer').glob('*.js') if f.name!='app.js']
    files += [ROOT/'viewer/runtime.cjs',ROOT/'train.py',*sorted((ROOT/'results').glob('weights-*.js'))]
    files += [ROOT/'independent'/f for f in ('panel.json','stress.json')]
    return {p.relative_to(ROOT).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(files)}
def verify():
    locked=json.loads((ROOT/'results/freeze.json').read_text())
    assert locked['sha256']==hashes(), 'Inference, training code, weights or independent sets have changed'
    print('Inference and independent passages match the freeze.')
if __name__=='__main__':
    if '--lock' in sys.argv:
        with (ROOT/'results/freeze.json').open('x',encoding='utf8',newline='\n') as out:
            json.dump(dict(primary=2301,other=[2303,2305],baseline='2.2 Preview',controls=['lexical status with shared guards','raw GRU without status guards'],unit='one turn in passage order',criterion='exact action, set of case-folded values and set of supporting sentence numbers. UNKNOWN requires no evidence or values.',uncertainty='10000 paired family resamples, percentile 95% interval. Separate panel and stress.',sha256=hashes()),out,indent=2)
            out.write('\n')
    verify()
