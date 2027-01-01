"""Embed the five original value networks and selected upstream heads."""
from frozen import Frozen,ROOT,json
def build():
    heads=json.loads((ROOT/'heads.json').read_text())['models']
    models={}
    for seed in range(1,6):
        w=Frozen(seed).w
        rec={k:w[key].tolist() for k,key in dict(F='features.0.weight',H='object_head.weight',
            b0='object_head.bias',S='status_head.0.weight',b1='status_head.0.bias',
            O='status_head.2.weight',b2='status_head.2.bias').items()}
        rec['head']=heads[str(seed)]['upstream']
        models[seed]=rec
    src=(ROOT/'engine.template.js').read_text(encoding='utf8')
    return src.replace('__MODELS__',json.dumps(models,separators=(',',':'),allow_nan=False)).encode()
if __name__=='__main__':
    target=ROOT/'engine.js'
    target.write_bytes(build())
    print('Generated',target.stat().st_size,'bytes.')
