"""Handle only packed writer hashes and token IDs. No text, prompts or labels as input."""
from pathlib import Path
import sys
import json
import torch

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'v61/eval'))
from backend import Packed


def send(payload):
    print(json.dumps(payload, ensure_ascii=True, separators=(',',':')),flush=True)


@torch.inference_mode()
def main():
    device=sys.argv[1]
    torch.set_num_threads(4)
    torch.backends.cuda.matmul.allow_tf32=False
    if device.startswith('cuda'):
        torch.cuda.set_device(device)
    send(dict(device=device, python=sys.version.split()[0], torch=str(torch.__version__),
              precision='float32', tf32=False,
              hardware=torch.cuda.get_device_name(device) if device.startswith('cuda') else 'CPU'))
    models={}
    for line in sys.stdin:
        req=json.loads(line)
        sha=req['sha256']
        if sha not in models:
            # Keep memory bounded even for many candidate checkpoints.
            if len(models)>=4:
                models.pop(next(iter(models)))
            models[sha]=Packed(device,req['path'],sha)
        rows=[{'id':i,'ids':ids,'seed':0} for i,ids in enumerate(req['ids'])]
        assert 1<=len(rows)<=96
        send(list(models[sha].run(rows)))


if __name__=='__main__':
    main()
