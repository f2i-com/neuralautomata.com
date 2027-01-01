"""Independent CPU unpack, full-sequence logits and comparison to the actual WASM."""
import argparse,hashlib,json,subprocess
from pathlib import Path
import numpy as np
import torch
from tokenizers import Tokenizer
from large import Wide,D,V
HERE=Path(__file__).resolve().parent

@torch.inference_mode()
def check(dir,output):
    output=output.resolve()
    if output.exists():raise FileExistsError(output)
    path=dir/'recall.bin'
    info=json.loads((dir/'writer.json').read_text())
    assert info['format'] in ('q4-128','trit-128')
    ternary=info['format']=='trit-128'
    with path.open('rb') as f:
        assert hashlib.file_digest(f,'sha256').hexdigest()==info['sha256']
    torch.set_num_threads(5)
    net=Wide().eval()
    with path.open('rb') as f:
        raw=lambda n,fmt:np.fromfile(f,dtype=fmt,count=n)
        for name,weight in net.named_parameters():
            n=weight.numel()
            if weight.ndim==1: values=raw(n,'<f4')
            elif ternary and name=='token.weight':
                scales=raw(V,'<f4')
                values=raw(n,'i1').reshape(V,D)*scales[:,None]
            else:
                scales=raw(n//128,'<f4')
                if ternary:
                    packed=raw(n//128*26,'u1').reshape(-1,26)
                    q=np.stack([packed//(3**k)%3 for k in range(5)],axis=2).reshape(-1,130)
                    assert not q[:,128:].any()
                    integers=q[:,:128].astype('i1')-1
                else:
                    packed=raw(n//2,'u1')
                    integers=np.stack([packed&15,packed>>4],axis=1).reshape(-1,128).astype('i1')-8
                values=integers*scales[:,None]
            weight.copy_(torch.from_numpy(values).reshape_as(weight))
        assert not f.read(1)
    tok=Tokenizer.from_file(str(HERE.parent.parent/'recall-chat/tokenizer.json'))
    ids=[1]+tok.encode('Noël lives in Cádiz.').ids+[2]+tok.encode('Okay.').ids+[3,1]+tok.encode('Where does Noël live?').ids+[2]
    ids=ids[:31] if len(ids)>31 else ids
    logits=net(torch.tensor([ids]),torch.zeros(len(ids),dtype=torch.long),torch.arange(len(ids)))
    assert logits.shape==(len(ids),V) and torch.isfinite(logits).all()
    output.mkdir(parents=True)
    logits.numpy().astype('<f4').tofile(output/'reference.f32')
    (output/'reference.json').write_text(json.dumps(dict(ids=ids,sha256=info['sha256'],format=info['format'])))
    subprocess.run(['node',str(HERE/'scale-check.mjs'),str(dir),str(output)],check=True)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('dir',type=Path)
    p.add_argument('output',type=Path)
    args=p.parse_args()
    check(args.dir,args.output)
