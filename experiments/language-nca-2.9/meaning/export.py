"""Pack the existing local MiniLM model. No network calls or pickled code."""
import argparse, base64, hashlib, json, sys
from pathlib import Path
import numpy as np
ROOT=Path(__file__).resolve().parents[1]
REV='c9745ed1d9f207416be6d2e6f8de32d1f16199bf'
SOURCE=Path.home()/'.cache/huggingface/hub/models--sentence-transformers--all-MiniLM-L6-v2/snapshots'/REV
def encode(array):
    return base64.b64encode(array.tobytes()).decode('ascii')
def export(folder):
    from safetensors.numpy import load_file
    p=folder/'model.safetensors'
    arrays=load_file(p)
    vocab=(folder/'vocab.txt').read_text('utf8').splitlines()
    assert len(vocab)==30522
    data=dict(model='sentence-transformers/all-MiniLM-L6-v2',revision=REV,weightsSha256=hashlib.sha256(p.read_bytes()).hexdigest(),maxLength=64,vocab=vocab,layers={})
    for key,a in sorted(arrays.items()):
        if key.endswith('position_ids'):continue
        if key=='embeddings.position_embeddings.weight':a=a[:64]
        a=a.astype('<f4')
        if a.ndim==2 and a.shape[0]>100:
            scale=np.maximum(np.abs(a).max(axis=1),1e-12)/np.float32(127)
            b=np.rint(a/scale[:,None]).clip(-127,127).astype('i1')
            data['layers'][key]=[encode(b),encode(scale)]
        else:data['layers'][key]=encode(a)
    file=ROOT/'chat/context-weights.js'
    file.write_text('// Per-output-row int8 weights. See NOTICE and LICENSE.\nglobalThis.ContextWeights='+json.dumps(data,separators=(',',':'),ensure_ascii=True)+';\n',encoding='ascii',newline='\n')
    print(file.name,file.stat().st_size,hashlib.sha256(file.read_bytes()).hexdigest(),flush=True)
def reference(folder):
    import torch
    from transformers import AutoTokenizer,AutoModel
    torch.set_num_threads(4)
    tok=AutoTokenizer.from_pretrained(folder,local_files_only=True)
    model=AutoModel.from_pretrained(folder,local_files_only=True,trust_remote_code=False).eval()
    tests=['I finally finished my drawing!','I got 7 out of 10.','The blue bicycle is missing.','Noor was thanked by Alice.',"Maël’s café opened at 8:30 am.",'The delivery has been postponed.','I cannot believe they moved the deadline again.','Jin handed Vera the keys.']
    out=[]
    with torch.no_grad():
        for text in tests:
            x=tok(text,return_tensors='pt')
            h=model(**x).last_hidden_state[0]
            out.append(dict(text=text,tokens=x.input_ids[0].tolist(),embedding=torch.nn.functional.normalize(h.mean(0),dim=0).tolist()))
    (ROOT/'meaning/reference.json').write_text(json.dumps(out,indent=1)+'\n',encoding='utf8',newline='\n')
if __name__=='__main__':
    folder=Path(sys.argv[1]) if len(sys.argv)>1 else SOURCE
    export(folder)
    reference(folder)
