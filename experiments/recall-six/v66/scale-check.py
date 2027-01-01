"""Independent CPU unpack, full-sequence logits and comparison to the actual WASM."""
import argparse,hashlib,json,subprocess
from pathlib import Path
import numpy as np
import torch
from tokenizers import Tokenizer
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"v65"))
from large import Wide,D,V
HERE=Path(__file__).resolve().parent

@torch.inference_mode()
def check(dir,output):
    output=output.resolve()
    if output.exists():raise FileExistsError(output)
    path=dir/'recall.bin'
    info=json.loads((dir/'writer.json').read_text())
    assert info['format']=='trit-128'
    with path.open('rb') as f:
        assert hashlib.file_digest(f,'sha256').hexdigest()==info['sha256']
    torch.set_num_threads(5)
    net=Wide().eval()
    with path.open('rb') as f:
        raw=lambda n,fmt:np.fromfile(f,dtype=fmt,count=n)
        for name,weight in net.named_parameters():
            n=weight.numel()
            if weight.ndim==1: values=raw(n,'<f4')
            elif name=='token.weight':
                scales=raw(V,'<f4')
                values=raw(n,'i1').reshape(V,D)*scales[:,None]
            else:
                scales=raw(n//128,'<f4')
                packed=raw(n//128*26,'u1').reshape(-1,26)
                assert (packed<243).all() and (packed[:,-1]<27).all()
                q=np.stack([packed//(3**k)%3 for k in range(5)],axis=2).reshape(-1,130)
                assert not q[:,128:].any()
                integers=q[:,:128].astype('i1')-1
                values=integers*scales[:,None]
            weight.copy_(torch.from_numpy(values).reshape_as(weight))
        assert not f.read(1)
    tok=Tokenizer.from_file(str(HERE.parent.parent/'recall-chat/tokenizer.json'))
    # One full context, including diacritics and the final legal position.
    # All tokens are supplied to both decoders. We score every prefix,
    # including each model's preferred next token before the last step.
    turns=[
        ('No\u00ebl lives in C\u00e1diz.', 'Okay.'),
        ('Where does No\u00ebl live?', 'No\u00ebl lives in C\u00e1diz.'),
        ('I had a difficult morning on the train. Just listen.', 'I hear you.'),
        ('Thanks for listening. Let\u2019s talk about the garden.', 'What are you growing?'),
        ('Which city is home to me?', 'I don\u2019t know.'),
        ('I gave the purple book to L\u00e9a on Monday.', 'Got it.'),
    ]
    seq=[]
    for user,assistant in turns:
        seq.extend([1,*tok.encode(user).ids,2,*tok.encode(assistant).ids,3])
    ids=(seq*4)[:256]
    assert len(ids)==256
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
