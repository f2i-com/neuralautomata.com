"""Build fixed 128-dimensional token features locally from an existing MiniLM snapshot."""
from pathlib import Path
import base64,json,hashlib,os,sys
import torch
from transformers import AutoModel,AutoTokenizer
from torch.nn.functional import normalize

revision="c9745ed1d9f207416be6d2e6f8de32d1f16199bf"
root=Path(__file__).resolve().parent
folder=Path(sys.argv[1]) if len(sys.argv)>1 else Path.home()/'.cache/huggingface/hub/models--sentence-transformers--all-MiniLM-L6-v2/snapshots'/revision
device='cuda' if torch.cuda.is_available() else 'cpu'
torch.set_num_threads(4)
tokenizer=AutoTokenizer.from_pretrained(folder,local_files_only=True)
model=AutoModel.from_pretrained(folder,local_files_only=True,trust_remote_code=False).to(device).eval()
items=sorted((i,word) for word,i in tokenizer.get_vocab().items()
  if word.removeprefix('##').isalpha() and word.isascii() and word.lower()==word)
print('Subword vocabulary',len(items),flush=True)
@torch.inference_mode()
def vectors():
 outputs=[]
 for offset in range(0,len(items),512):
    batch=items[offset:offset+512]
    ids=torch.tensor([[tokenizer.cls_token_id,i,tokenizer.sep_token_id] for i,t in batch],device=device)
    hidden=model(ids).last_hidden_state
    outputs.append(normalize(hidden.mean(1),dim=1).cpu())
 return torch.cat(outputs,0)
x=vectors().double()
x-=x.mean(0)
# Discard the strongest three common directions. Retain the next 128.
values,basis=torch.linalg.eigh(x.T@x)
e=basis[:,-131:-3].flip(1)
e*=torch.sign(e[e.abs().argmax(0),torch.arange(e.size(1))])
y=normalize(x@e,dim=1)
b=(y*220).round().clamp(-127,127).to(torch.int8).numpy().tobytes()
out=root/'chat/vectors.js'
data=dict(vocab=[w for i,w in items],width=128,data=base64.b64encode(b).decode('ascii'))
out.write_text('// Derived from sentence-transformers/all-MiniLM-L6-v2 (Apache-2.0). See NOTICE.\nglobalThis.TokenVectors='+json.dumps(data,separators=(',',':'))+';\n',encoding='ascii',newline='\n')
report=dict(source='sentence-transformers/all-MiniLM-L6-v2',revision=revision,tokens=len(items),width=128,device=device,torch=str(torch.__version__),size=out.stat().st_size,sha256=hashlib.sha256(out.read_bytes()).hexdigest())
(root/'results/encoder.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf8',newline='\n')
print(report)
