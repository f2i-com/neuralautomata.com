"""Recall 6.1 inference. Reuse the frozen Recall 6 evaluator and replace only weight loading."""

from pathlib import Path
import argparse
import hashlib
import importlib.util
import json
import os
import numpy as np
import torch
from tokenizers import Tokenizer

ROOT = Path(__file__).resolve().parents[1]
MODEL = ROOT / 'recall.bin'
ORIGINAL = ROOT.parent / 'batch.py'
spec = importlib.util.spec_from_file_location('recall_six_batch', ORIGINAL)
released = importlib.util.module_from_spec(spec)
spec.loader.exec_module(released)


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


class Packed(released.Packed):
    """Use the same cache, RoPE, masking, FP32 kernels, sampler and candidate scoring."""

    def __init__(self, device, model=MODEL, sha256=None):
        model = Path(model)
        if sha256 is None:
            if model.resolve() != MODEL.resolve():
                raise ValueError('Specify --sha256 when loading another packed file.')
            sha256 = json.loads((ROOT / 'writer.json').read_text(encoding='utf8'))['sha256']
        self.sha256 = digest(model)
        if self.sha256 != sha256 or model.stat().st_size != 50050848:
            raise ValueError('Recall 6.1 writer digest or size mismatch')
        tokenizer = released.BASE / 'tokenizer.json'
        if digest(tokenizer) != '82a4f75e0e840492f5e168b23b9c8a40d80febdcce8d40c0209f6fd06ace7089':
            raise ValueError('Tokenizer mismatch')
        self.tok = Tokenizer.from_file(str(tokenizer))
        self.tok.encode_special_tokens = True
        self.device = device
        with model.open('rb') as f:
            def vector(n=640):
                return torch.from_numpy(np.fromfile(f, '<f4', n)).to(device)

            def matrix(n, d=640):
                scales = vector(n)
                values = torch.from_numpy(np.fromfile(f, 'i1', n*d)).view(n, d).to(device)
                return values.float() * scales[:, None]

            self.emb = matrix(4096)
            self.layers = [(vector(), matrix(1920), matrix(640), vector(), matrix(1880), matrix(640, 1880))
                           for _ in range(11)]
            self.final, self.read = vector(), matrix(4096)
            if f.read(1):
                raise ValueError('Unexpected packed matrix layout')
        a = torch.arange(256)[:, None] * (1000**(-torch.arange(0, 64, 2)/64))
        self.co, self.si = a.cos().to(device), a.sin().to(device)


def resume(path, rows, batch):
    count = offset = 0
    with path.open('rb+') as f:
        for i, line in enumerate(f):
            if not line.endswith(b'\n'):
                break
            if i >= len(rows) or json.loads(line)['id'] != rows[i]['id']:
                raise ValueError('Response IDs differ from requests')
            if (i+1) % batch == 0 or i+1 == len(rows):
                count = i + 1
                offset = f.tell()
        f.truncate(offset)
    return count


@torch.inference_mode()
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--input', type=Path, required=True)
    ap.add_argument('--output', type=Path, required=True)
    ap.add_argument('--model', type=Path, default=MODEL)
    ap.add_argument('--sha256')
    ap.add_argument('--device', default='cpu')
    ap.add_argument('--batch', type=int, default=64)
    args = ap.parse_args()
    if args.batch < 1:
        raise ValueError('Batch size must be positive')
    torch.set_num_threads(4)
    torch.backends.cuda.matmul.allow_tf32 = False
    model = Packed(args.device, args.model, args.sha256)
    rows = [json.loads(x) for x in args.input.read_text(encoding='utf-8-sig').splitlines() if x.strip()]
    if len({r['id'] for r in rows}) != len(rows):
        raise ValueError('Nonunique IDs')
    args.output.parent.mkdir(parents=True, exist_ok=True)
    meta = Path(str(args.output) + '.manifest.json')
    basis = dict(inputs=digest(args.input), code=digest(__file__), kernels=digest(ORIGINAL),
                 model=model.sha256, torch=str(torch.__version__), device=args.device, batch=args.batch)
    count = 0
    if args.output.exists():
        if not meta.exists() or json.loads(meta.read_text()) != basis:
            raise ValueError('Changed writer, requests or backend. Choose a new --output.')
        count = resume(args.output, rows, args.batch)
    tmp = meta.with_suffix('.tmp')
    tmp.write_text(json.dumps(basis, indent=2), encoding='utf8')
    os.replace(tmp, meta)
    with args.output.open('a', encoding='utf8', newline='\n') as f:
        for i in range(count, len(rows), args.batch):
            for result in model.run(rows[i:i+args.batch]):
                f.write(json.dumps(result) + '\n')
            f.flush()
            if i % (20 * args.batch) == 0 or i+args.batch >= len(rows):
                print(min(i+args.batch, len(rows)), 'of', len(rows), flush=True)


if __name__ == '__main__':
    main()
