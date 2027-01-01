"""Seal second-round training and evidence independently of the first study."""
import json,sys
from freeze import verify
from lnca.io import write,digest,ROOT
NAME='pooled_multi-11'
PIN={'panel':'19828e558cc8417d3673cb4a7ed1d3ae6324ae0b070707d6f403bae4472c0d34',
     'unsupported':'80b06a0c56a4475e8677081412a17d7d37656e7ebc950813d5ec13875245e400'}
def check(create=False):
    verify()
    for k,h in PIN.items():assert digest(ROOT/f'challenge/{k}.json')==h
    for seed in [11,23,47]:
        log=json.loads((ROOT/f'expanded/fit-pooled_multi-{seed}.json').read_bytes())
        assert set(log['by_depth'])==set('0123') and sum(log['by_depth'].values())==96000
        assert log['sha']==digest(ROOT/f'expanded/pooled_multi-{seed}.npz')
    inputs=['freeze.json','phrases.py','flex.py','train_expanded.py','expanded/*','challenge/*','viewer/revised.js',
            'viewer/expanded.js','viewer/direction.js','viewer/routes.js','eval/bench.py','results/report.json']
    data=dict(selection=NAME,criterion='Lowest seed of multi-clause recipe, checked on existing regressions and five user examples.',
              primary='Full original and edited trace on the second panel. Score both rounds and 1.1. Negative controls report nonempty plans separately because inverse requests enter scope in this round.',
              limits='Training capped at three fields. Standard evaluation bounded at six. The original panel is now development evidence.',
              files={p.relative_to(ROOT).as_posix():digest(p) for glob in inputs for p in sorted(ROOT.glob(glob))})
    path=ROOT/'seal.json'
    if create and not path.exists():write(path,data)
    assert json.loads(path.read_bytes())==data
    print('Second study sealed',digest(path),flush=True)
if __name__=='__main__':check('--initialize' in sys.argv)
