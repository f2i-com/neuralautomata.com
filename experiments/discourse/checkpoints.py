"""Exchange all Recall checkpoints as numeric arrays and JSON, without pickle."""
import argparse
from collections import OrderedDict
import json
from pathlib import Path

import numpy as np
import torch

from discourse import MODELS as TRAINED, SEEDS, make

MODELS = TRAINED + ['pilot']


ARCHIVE = Path(__file__).with_name('checkpoints.npz')


def runs():
    for key in MODELS:
        for seed in SEEDS:
            yield key, seed, f'{key}-{seed}'


def validate(key, seed, record):
    if record['seed'] != seed:
        raise ValueError(f'Wrong seed for {key}-{seed}')
    make(key).load_state_dict(record['model'], strict=True)


def pack(folder):
    arrays, metadata = {}, {}
    for key, seed, name in runs():
        record = torch.load(folder / f'{name}.pt', map_location='cpu', weights_only=True)
        validate(key, seed, record)
        state = record.pop('model')
        metadata[name] = dict(training=record, layers=state._metadata, names=list(state))
        for field, tensor in state.items():
            arrays[f'{name}/{field}'] = tensor.numpy()
    arrays['metadata'] = np.array(json.dumps(metadata, allow_nan=False, separators=(',', ':')))
    np.savez_compressed(ARCHIVE, **arrays)
    print(f'Packed {len(metadata)} runs into {ARCHIVE}')


def restore(folder):
    folder.mkdir(parents=True, exist_ok=True)
    with np.load(ARCHIVE, allow_pickle=False) as data:
        metadata = json.loads(data['metadata'].item())
        for key, seed, name in runs():
            info = metadata[name]
            state = OrderedDict((field, torch.from_numpy(data[f'{name}/{field}']))
                                for field in info['names'])
            state._metadata = OrderedDict(info['layers'])
            record = dict(model=state, **info['training'])
            validate(key, seed, record)
            torch.save(record, folder / f'{name}.pt')
    print(f'Restored {len(MODELS)*len(SEEDS)} runs to {folder}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--pack', type=Path, metavar='RUNS', help='Replace checkpoints.npz with local runs')
    group.add_argument('--restore', type=Path, metavar='RUNS', help='Write local .pt files from checkpoints.npz')
    args = parser.parse_args()
    if args.pack:
        pack(args.pack)
    else:
        restore(args.restore)
