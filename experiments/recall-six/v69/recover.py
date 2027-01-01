"""Validate the final 6.8 continuous state against its original packed export."""
from pathlib import Path
import argparse,json,sys,torch
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT.parent/'v66'))
import train66 as training
from corpus import dump,digest
BASE='0ed117b195b91195ed745607bab56d1ef7483a6cdc8b9458e60a16b542814537'
def check(prior,out):
    info=json.loads((ROOT.parent/'v68/writer.json').read_text())
    assert digest(ROOT.parent/'v68/recall.bin')==info['sha256']==digest(prior/'recall.bin')==BASE
    assert digest(prior/'latent.pt')==info['scales']['latentSHA256']
    torch.set_num_threads(5)
    net=training.Wide()
    _,layers=training.start(net,'learned')
    net.load_state_dict(torch.load(prior/'latent.pt',map_location='cpu',weights_only=True))
    # Reproduce the original packer's floating point scale arithmetic.
    net=net.to('cuda:0')
    training.pack(net,layers,'learned')
    out.mkdir(exist_ok=False,parents=True)
    training.export(net,out,dict(parameters=training.COUNT,experimental=True),'trit-128')
    assert digest(out/'recall.bin')==BASE
    dump(out/'verified.json',dict(base=BASE,latent=info['scales']['latentSHA256'],checkpointStep=info['selection']['step'],
        source=digest(ROOT/'recover.py'),trainer=digest(ROOT.parent/'v66/train66.py')))
    print('Full precision 6.8 parent reproduced',BASE)
if __name__=='__main__':
    p=argparse.ArgumentParser()
    for k in ('prior','out'):p.add_argument('--'+k,required=True,type=Path)
    check(**vars(p.parse_args()))
