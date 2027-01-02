"""Post-selection diagnostic using the released INT8 weights on the locked test split."""
import argparse
from collections import Counter
import gzip
import json
import shutil
from tempfile import TemporaryDirectory
from pathlib import Path
from unittest.mock import patch

import torch

from . import evaluate
from .export import unpack
from .schema import DATA, ROOT, RUN, read, sha, write

SIZE = '5m'
SEED = 11
NAME = f'{SIZE}-{SEED}'
SOURCE = RUN/'main'/NAME
OUTPUT = RUN/'deployment'/NAME
EXPORT = SOURCE/'int8.bin'


def check():
    lock = read(RUN/'selection.json')
    assert lock['selection'] == SIZE and lock['seed'] == SEED
    assert lock['files'] == evaluate.files()
    assert lock['models']['main/'+NAME] == sha(SOURCE/'final.pt')
    assert read(SOURCE/'test-hash.json') == dict(files=lock['files'], model=sha(SOURCE/'final.pt'))
    assert sha(DATA/'test.jsonl') == read(DATA/'manifest.json')['splits']['test']['sha256']
    assert sha(EXPORT) == read(SOURCE/'exports.json')['int8']['sha']
    assert OUTPUT.resolve() != SOURCE.resolve() and not OUTPUT.is_symlink()


def score(device):
    check()
    OUTPUT.mkdir(parents=True, exist_ok=True)
    torch.set_num_threads(3)
    # The common input builder writes a split cache. Give it an isolated root so that
    # a diagnostic can never overwrite the selection run's test inputs.
    with TemporaryDirectory(dir=OUTPUT) as name:
        root = Path(name)
        runs = root/'runs'
        (runs/'data').mkdir(parents=True)
        (root/'viewer').mkdir()
        for f in ('reader.js', 'logic.js', 'bench.cjs', 'audit.cjs'):
            shutil.copyfile(ROOT/'viewer'/f, root/'viewer'/f)
        shutil.copyfile(RUN/'vocab.json', runs/'vocab.json')
        shutil.copyfile(DATA/'test.jsonl', runs/'data'/'test.jsonl')
        torch.save(unpack(EXPORT), root/'final.pt')
        (root/'final.pt').replace(OUTPUT/'final.pt')
        with patch.object(evaluate, 'RUN', runs), patch.object(evaluate, 'ROOT', root):
            keys, batches = evaluate.inputs('test')
            evaluate.predict(SIZE, OUTPUT, keys, batches, device)
            evaluate.node('score', 'test', str(OUTPUT))
    (OUTPUT/'cache.json').unlink()
    write(OUTPUT/'test-hash.json', dict(files=evaluate.files(), export=sha(EXPORT),
          model=sha(OUTPUT/'final.pt'), device=device, encoder_inputs=len(keys)))


def summarize(report):
    from .select import READERS, aggregates, combine, divide, reduce_score
    panels = combine(report['worlds'])
    assert len({row['family'] for row in report['worlds']}) == 1000
    rates = {**reduce_score(list(panels.values())), **aggregates(report['readers']['graph'])}
    readers = {}
    for name in READERS:
        counts = {k: v for k, v in report['readers'][name].items() if k != 'milliseconds'}
        readers[name] = dict(counts=counts, world_accuracy=rates[name],
                             turn_accuracy=divide(counts['correct'], counts['turns']),
                             action_accuracy=divide(counts['correctAction'], counts['turns']),
                             dialogue=divide(counts['completeDialogue'], counts['dialogues']))
    return dict(metrics=rates, panels=panels, readers=readers, first_errors=report['firstErrors'])


def compare_traces(expected, deployed):
    """Paired differences can cancel in aggregate scores. Count both directions."""
    measures = ('turns', 'action', 'subject', 'relation', 'value', 'evidence', 'structured',
                'gained', 'lost')
    counters = {name: Counter(dict.fromkeys(measures, 0)) for name in expected['readers']}
    counters['graph'].update(dict.fromkeys(('validated', 'template', 'admitted_passages',
                                            'neural_relation', 'neural_action', 'neural_reference'), 0))
    with gzip.open(SOURCE/'test.jsonl.gz') as a, gzip.open(OUTPUT/'test.jsonl.gz') as b:
        for left, right in zip(a, b, strict=True):
            first, second = json.loads(left), json.loads(right)
            assert first[:3] == second[:3]
            reader = first[2]
            stats = counters[reader]
            if reader == 'graph':
                stats['admitted_passages'] += int(first[4] != second[4])
            for x, y in zip(first[3], second[3], strict=True):
                stats['turns'] += 1
                for i, key in enumerate(measures[1:6]):
                    stats[key] += int(x[i] != y[i])
                stats['structured'] += int(x[:5] != y[:5])
                stats['gained'] += int(not x[5] and y[5])
                stats['lost'] += int(x[5] and not y[5])
                if reader == 'graph':
                    for index, key in ((8, 'validated'), (9, 'template'), (12, 'neural_relation'),
                                       (14, 'neural_action'), (15, 'neural_reference')):
                        stats[key] += int(x[index] != y[index])
    for reader, stats in counters.items():
        ref, got = expected['readers'][reader]['counts'], deployed['readers'][reader]['counts']
        assert stats['turns'] == ref['turns'] == got['turns']
        assert stats['gained']-stats['lost'] == got['correct']-ref['correct']
    return counters


def report():
    check()
    info = read(OUTPUT/'test-hash.json')
    assert info['files'] == evaluate.files() and info['export'] == sha(EXPORT)
    assert info['model'] == sha(OUTPUT/'final.pt')
    full, quantized = read(SOURCE/'test.json'), read(OUTPUT/'test.json')
    for a, b in zip(full['worlds'], quantized['worlds'], strict=True):
        assert all(a[k] == b[k] for k in ('id', 'panel', 'family'))
    ref, got = summarize(full), summarize(quantized)
    paired = compare_traces(ref, got)
    delta = {k: round(100*(v-ref['metrics'][k]), 10) if v is not None and ref['metrics'][k] is not None else None
             for k, v in got['metrics'].items()}
    binary = ROOT/'viewer/model.bin'
    output = dict(size=SIZE, seed=SEED, split='test', worlds=len(quantized['worlds']),
                  passages=got['readers']['graph']['counts']['passages'],
                  turns_per_reader=got['readers']['graph']['counts']['turns'],
                  backend='PyTorch with unpacked INT8 weights and shared Node decision policy',
                  command='python -m reading.deployment --device '+info['device'],
                  encoder_inputs=info['encoder_inputs'], torch=str(torch.__version__),
                  packed_bytes=EXPORT.stat().st_size, sha256=sha(EXPORT),
                  matches_viewer_model=binary.exists() and sha(binary)==sha(EXPORT),
                  test_sha256=sha(DATA/'test.jsonl'), lock_sha256=sha(RUN/'selection.json'),
                  fp32_sha256=sha(SOURCE/'final.pt'), fp32_traces_sha256=sha(SOURCE/'test.jsonl.gz'),
                  int8_traces_sha256=sha(OUTPUT/'test.jsonl.gz'),
                  fp32=ref, int8=got, delta_pp=delta, paired_changes=paired)
    write(ROOT/'results/deployment.json', output)
    print('INT8 minus FP32, percentage points', delta)
    print('Paired changes', paired)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--device', default='cuda:0' if torch.cuda.is_available() else 'cpu')
    args = parser.parse_args()
    score(args.device)
    report()
