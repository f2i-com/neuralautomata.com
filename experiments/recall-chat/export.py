"""Usage: python export.py PATH_TO_RESEARCH_CHECKPOINT PATH_TO_TOKENIZER. No text corpus needed."""
import argparse
import hashlib
import json
from pathlib import Path

import torch

ROOT = Path(__file__).resolve().parent
FIELDS = ['a.scale', 'qkv.weight', 'mix.weight', 'b.scale', 'expand.weight', 'reduce.weight']
ORDER = ['token.weight', *(f'blocks.{i}.{field}' for i in range(11) for field in FIELDS),
         'final.scale', 'read.weight']


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def convert(state, path):
    assert set(state) == set(ORDER)
    assert sum(w.numel() for w in state.values()) == 49750400
    with path.open('wb') as output:
        for name in ORDER:
            w = state[name].float().contiguous()
            assert torch.isfinite(w).all()
            if w.ndim == 1:
                output.write(w.numpy().astype('<f4').tobytes())
            else:
                scale = (w.abs().amax(dim=1, keepdim=True)/127).clamp(min=1.e-12)
                q = (w/scale).round().clamp(-127, 127).to(torch.int8)
                output.write(scale.numpy().astype('<f4').tobytes())
                output.write(q.numpy().tobytes())
                state[name] = scale*q.float()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('checkpoint', type=Path)
    parser.add_argument('tokenizer', type=Path)
    parser.add_argument('--reference', type=Path, help='Research directory with the scaling.model implementation')
    args = parser.parse_args()
    torch.set_num_threads(4)
    cp = torch.load(args.checkpoint, map_location='cpu', weights_only=True)
    assert cp['meta']['recipe']['tokenizer'] == digest(args.tokenizer)
    state = cp['model']
    path = ROOT/'recall.bin'
    convert(state, path)
    (ROOT/'tokenizer.json').write_bytes(args.tokenizer.read_bytes())
    print('source', digest(args.checkpoint), 'model', digest(path), path.stat().st_size)
    if args.reference:
        import sys
        sys.path.insert(0, str(args.reference.resolve()))
        from scaling.context6 import CONFIG, Decoder
        from tokenizers import Tokenizer
        model = Decoder(CONFIG).eval()
        model.load_state_dict(state)
        tok = Tokenizer.from_file(str(args.tokenizer))
        examples = []
        with torch.inference_mode():
            for text in ["Let's have tea.", "I’m going to Zürich! 🌱", "Can we meet on Friday instead?",
                         "I left the blue book on the table. " * 11]:
                tokens = [1, *tok.encode(text).ids, 2]
                n = len(tokens)
                outputs = []
                for _ in range(4):
                    logits = model(torch.tensor([tokens]))[0, -1]
                    outputs.append(logits.tolist())
                    tokens.append(int(logits.argmax()))
                examples.append(dict(text=text, ids=tokens[:n], logits=outputs))
        (ROOT/'reference.json').write_text(json.dumps(examples), encoding='utf8')
