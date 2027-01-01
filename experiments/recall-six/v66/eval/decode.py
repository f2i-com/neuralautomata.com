"""Only model paths and token sequences cross this interface. Fixed greedy generation."""
import sys, json
from pathlib import Path
import torch

ROOT=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(ROOT/'v65'),str(ROOT/'v61/eval')]
from scale_decode import Large
from backend import Packed

def send(out):
    print(json.dumps(out,ensure_ascii=True,separators=(',',':')),flush=True)

@torch.inference_mode()
def main():
    device=sys.argv[1]
    torch.set_num_threads(4)
    torch.manual_seed(0)
    torch.backends.cuda.matmul.allow_tf32=False
    if device.startswith('cuda'): torch.cuda.set_device(device)
    send(dict(device=device,python=sys.version.split()[0],torch=str(torch.__version__),seed=0,tf32=False,
              hardware=torch.cuda.get_device_name(device) if device.startswith('cuda') else 'CPU'))
    writers={}
    for line in sys.stdin:
        q=json.loads(line);sha=q['sha256']
        if sha not in writers:
            file=Path(q['path'])
            cls=Packed if file.stat().st_size==50050848 else Large
            writers[sha]=cls(device,file,sha)
        rows=[dict(id=i,ids=ids,seed=0) for i,ids in enumerate(q['ids'])]
        assert 1<=len(rows)<=64
        send([{k:r[k] for k in ('id','text','tokens','status')} for r in writers[sha].run(rows)])

if __name__=='__main__':main()
