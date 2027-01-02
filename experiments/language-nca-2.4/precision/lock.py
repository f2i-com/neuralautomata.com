"""Freeze the revised parser and precommit reserve scoring."""
from pathlib import Path
import sys,hashlib,json
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import freeze
def verify(write=False):
    freeze.verify()
    files=['results/freeze.json','precision/attribution.js','precision/runtime.cjs','reserve/reserve.json','precision/evaluate.cjs']
    hashes={n:hashlib.sha256((ROOT/n).read_bytes()).hexdigest() for n in files}
    assert hashes['reserve/reserve.json']==(ROOT/'reserve/SHA256SUMS').read_text().split()[0]
    name=ROOT/'precision/results/freeze.json'
    if write:
        with name.open('x',encoding='utf8',newline='\n') as f:
            json.dump(dict(primary='precision',comparison='First 2.4, 2.3 Routed, lexical status with same revised roles',data='Reserve only. Both prior sets exposed.',scoring='Exact action, set of values and supporting sentence numbers. Whole-family paired percentile bootstrap 10000 draws.',sha256=hashes),f,indent=2)
            f.write('\n')
    assert hashes==json.loads(name.read_text())['sha256']
if __name__=='__main__':verify('--lock' in sys.argv)
