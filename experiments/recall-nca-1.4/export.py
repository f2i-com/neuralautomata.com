"""Render the JS engine with learned gate outputs and reader parameters."""
import json
from pathlib import Path
from model import load_model, NAMES, RELATIONS, VALUES

ROOT=Path(__file__).resolve().parent


def linear(layer):
    return [layer.weight.tolist(),None if layer.bias is None else layer.bias.tolist()]


if __name__=='__main__':
    model=load_model(ROOT/'runs/main/seed-1.pt')
    data=dict(names=NAMES,relations=RELATIONS,values=VALUES,keys=model.keys.tolist(),
              gates=model.gates().tolist(),features=linear(model.features[0]),
              object=linear(model.object_head),status=linear(model.status_head[0]),
              out=linear(model.status_head[2]))
    template=(ROOT/'engine.template.js').read_text(encoding='utf8')
    assert template.count('__WEIGHTS__')==1
    (ROOT/'viewer/engine.js').write_bytes(template.replace(
        '__WEIGHTS__',json.dumps(data,separators=(',',':'),allow_nan=False)).encode())
