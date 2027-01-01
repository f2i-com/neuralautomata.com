"""Generate browser inference from seed 1 of both training schedules."""
from pathlib import Path
import json
from model import NAMES, COLOURS, load_model

ROOT=Path(__file__).resolve().parent


def weights(group):
    net=load_model(ROOT/f'runs/{group}/seed-1.pt')
    return dict(vocab=net.vocab.tolist(),
                first=net.controller[0].weight.tolist(),second=net.controller[2].weight.tolist(),
                reader=net.readout.weight.tolist())


if __name__=='__main__':
    values=dict(names=NAMES,colours=COLOURS,models=dict(primary=weights('primary'),reset=weights('retention')))
    template=(ROOT/'engine.template.js').read_text(encoding='utf8')
    assert template.count('__WEIGHTS__')==1
    (ROOT/'viewer/engine.js').write_bytes(template.replace(
        '__WEIGHTS__',json.dumps(values,allow_nan=False,separators=(',',':'))).encode())
