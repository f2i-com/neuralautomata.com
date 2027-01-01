"""Recreate generated data for scoring the shipped reader on CPU without PyTorch."""
import argparse
import hashlib
import json
from pathlib import Path

from data import generate

HERE = Path(__file__).resolve().parent


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('--out', type=Path, required=True)
    target = args.parse_args().out.resolve()
    ref = json.loads((HERE / 'reference.json').read_text(encoding='utf8'))
    meta = ref['metadata']
    files = {name: (HERE / name).read_bytes() for name in ('reader.json', 'reference.json')}
    if hashlib.sha256(files['reader.json']).hexdigest() != ref['sha256']:
        raise ValueError('Selected reader hash mismatch')
    for split, count in zip(('train', 'dev', 'test'), meta['sizes']):
        rows = generate(split, count, meta['seed'])
        data = ''.join(json.dumps(row, ensure_ascii=False) + '\n' for row in rows).encode('utf8')
        if hashlib.sha256(data).hexdigest() != meta['data'][split]:
            raise ValueError(f'Generator drift in {split}')
        files[split + '.jsonl'] = data
    target.mkdir(parents=True, exist_ok=False)
    for name, data in files.items():
        (target / name).write_bytes(data)


if __name__ == '__main__':
    main()
