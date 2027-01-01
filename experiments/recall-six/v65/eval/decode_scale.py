"""Decode saved 6.5 request IDs once per checkpoint. Accept no targets."""
import sys, json, hashlib, argparse, time
from pathlib import Path
import torch

HERE=Path(__file__).resolve().parent.parent
sys.path[:0]=[str(HERE),str(HERE.parent/'v61/eval')]

def digest(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest()

@torch.inference_mode()
def main():
    cli=argparse.ArgumentParser()
    cli.add_argument('model',type=Path)
    cli.add_argument('sha256')
    cli.add_argument('device')
    cli.add_argument('inputs',type=Path)
    cli.add_argument('outputs',type=Path)
    cli.add_argument('--batch',type=int,default=32)
    a=cli.parse_args()
    assert 1<=a.batch<=64
    torch.set_num_threads(4)
    torch.backends.cuda.matmul.allow_tf32=False
    torch.manual_seed(0)
    if a.device.startswith('cuda'):
        torch.cuda.set_device(a.device)
    large=a.model.stat().st_size!=50050848
    if large:
        from scale_decode import Large as Model
    else:
        from backend import Packed as Model
    assert a.sha256==digest(a.model)
    config=dict(model=a.sha256,large=large,device=a.device,inputs=digest(a.inputs),
        code=digest(Path(__file__)),batch=a.batch,
        backend=digest(HERE/'scale_decode.py' if large else HERE.parent/'v61/eval/backend.py'),
        layout=digest(HERE/'large.py') if large else None,
        torch=str(torch.__version__),python=sys.version.split()[0],tf32=False,seed=0,
        hardware=torch.cuda.get_device_name(a.device) if a.device.startswith('cuda') else 'CPU')
    ids=json.loads(a.inputs.read_text(encoding='utf8'))
    assert all(0<len(row)<=160 and all(type(i) is int and 0<=i<4096 for i in row) for row in ids)
    progress=a.outputs.with_suffix('.manifest.json')
    if progress.exists():
        if config!=json.loads(progress.read_text(encoding='utf8')):
            raise ValueError('Changed decoder settings. Use a fresh directory.')
    else:
        assert not a.outputs.exists()
        progress.write_text(json.dumps(config,indent=2)+'\n',encoding='utf8')
    n=0
    if a.outputs.exists():
        with a.outputs.open('r',encoding='utf8') as stream:
            for line in stream:
                assert json.loads(line)['id']==n and line.endswith('\n')
                n+=1
    if n==len(ids):return
    model=Model(a.device,a.model,a.sha256)
    start=time.monotonic()
    with a.outputs.open('a',encoding='utf8',newline='\n') as stream:
        for i in range(n,len(ids),a.batch):
            req=[dict(id=j,ids=ids[j],seed=0) for j in range(i,min(i+a.batch,len(ids)))]
            output=list(model.run(req))
            assert len(req)==len(output)
            for question,reply in zip(req,output):
                assert question['id']==reply['id'] and len(reply['tokens'])<=96
                stream.write(json.dumps({k:reply[k] for k in ('id','tokens','text','status')})+'\n')
            stream.flush()
            if (i-n)%(a.batch*8)==0 or i+len(req)==len(ids):
                print(a.model.parent.name,i+len(req),'/',len(ids),'seconds',round(time.monotonic()-start,1),flush=True)

if __name__=='__main__':
    main()
