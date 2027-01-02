"""Replay local viewer model APIs and the shared graph against an actual PyTorch checkpoint."""
import argparse
import hashlib
import json
import math
from pathlib import Path
import struct
import subprocess

from .schema import (ACT, REF, REL, ROOT, RUN, SIZE, encode, plan_input, query_input, read, relation,
                     sha, words, write)
from .pack import VIEW, assemble

TOLERANCE = 1e-4
PRECISIONS = ('fp32', 'int8', 'int4')
ONLINE = ['index.html', 'style.css', 'app.js', 'presentation.js', 'worker.js', 'kernels.wasm', 'net.js', 'reader.js',
          'logic.js', 'saved.js', 'assets/mark.svg', 'assets/plex.woff2', 'assets/geist.woff2']
SOURCES = ONLINE + ['parity.cjs'] + [f'assets/{p.name}' for p in sorted((VIEW/'assets').glob('*.txt'))]


def node(action, data=None):
    result = subprocess.run(['node', str(VIEW/'parity.cjs'), str(action)], cwd=ROOT, check=True,
                            input=json.dumps(data).encode() if data else None, stdout=subprocess.PIPE)
    return json.loads(result.stdout)


def exports():
    for size in SIZE:
        folder = RUN/'main'/f'{size}-11'
        entries = read(folder/'exports.json')
        for precision in PRECISIONS:
            path = folder/f'{precision}.bin'
            assert entries[precision]['sha'] == sha(path)
            yield size, folder, path, entries[precision]


def viewer(path, cache=None):
    if cache:
        source_files = ['reader.js', 'logic.js', 'presentation.js', 'kernels.wasm', 'net.js', 'parity.cjs']
        fingerprint = sha(path) + ''.join(sha(VIEW/f) for f in source_files)
        filename = Path(cache)/(hashlib.sha256(fingerprint.encode()).hexdigest()+'.json')
        if filename.is_file():
            return read(filename)
    trace = node(path)
    if cache:
        write(filename, trace)
    return trace


def inputs(request, vocab):
    method, text, extra = json.loads(request)
    if method == 'query':
        return query_input(text, vocab, extra)
    if method == 'proof':
        return [3, 32+relation(extra)] + encode(text, vocab)
    assert method == 'analyse'
    tokens = words(text)
    ids = [1]+encode(text, vocab)
    phrases = [vocab[p] for n in (4, 3, 2) for i in range(len(tokens)-n+1)
               if (p := ' '.join(tokens[i:i+n])) in vocab]
    ids += phrases[:max(0, min(6, 40-len(ids)))]
    if extra:
        ids += ([7]+encode(extra, vocab)[-12:])[:max(0, 40-len(ids))]
    return ids


def reference(reader, requests):
    """Use the Python tokenizer, learned heads and full autoregressive two-step decoder."""
    import torch
    vocab = read(RUN/'vocab.json')
    xs = [inputs(key, vocab) for key in requests]
    width = max(map(len, xs))
    assert width < 512, 'Replay requires windowing'
    ids = torch.tensor([x+[0]*(width-len(x)) for x in xs])
    h, _ = reader.encode(ids)
    rel, act, ref, support, types = reader.head(h[:, 0]).split([16, 4, 6, 2, 16], 1)
    scores, rels = rel.softmax(-1).max(-1)
    actions, refs = act.argmax(-1), ref.argmax(-1)
    support, types = support.softmax(-1)[:, 1], types.sigmoid()
    tags = reader.span(h).argmax(-1)
    table = {}
    for i, key in enumerate(requests):
        item = dict(relation=REL[rels[i]], score=float(scores[i]), action=ACT[actions[i]],
                    reference=REF[refs[i]], support=float(support[i]), types=types[i].tolist(),
                    tags=tags[i, :len(xs[i])].tolist())
        table[key] = item['support'] if json.loads(key)[0] == 'proof' else item
    # All possible frame inputs. The second token depends on the first prediction.
    frames = [(a, r) for a in ACT for r in REL]
    mem, mask = reader.encode(torch.tensor([plan_input(*pair) for pair in frames]))
    tgt = torch.full((len(frames), 1), 6)
    for _ in range(2):
        token = reader.decode(mem, mask, tgt)[:, -1].argmax(-1, keepdim=True)
        tgt = torch.cat([tgt, token], 1)
    for (a, r), (x, y) in zip(frames, tgt[:, 1:].tolist()):
        table[json.dumps(['caption', a, r], separators=(',', ':'))] = {
            'action': ACT[x-64] if 64 <= x < 68 else '',
            'relation': REL[y-80] if 80 <= y < 96 else None, 'ids': [x, y]}
    return {'cfg': {'size': reader.size, 'rel': REL}, 'values': table}


def numeric(predictions, ref):
    diffs = []
    mismatches = dict(action=0, relation=0, reference=0, tag=0, caption=0)
    counts = dict(analyse=0, query=0, proof=0, caption=0)
    tag_count = 0
    for key, actual in predictions.items():
        op = json.loads(key)[0]
        counts[op] += 1
        expected = ref['values'][key]
        if op == 'caption':
            mismatches['caption'] += int(expected['ids'] != actual['ids'])
        elif op == 'proof':
            diffs.append(abs(expected-actual))
        else:
            for label in ('action', 'relation', 'reference'):
                mismatches[label] += int(actual[label] != expected[label])
            tag_count += len(actual['tags'])
            mismatches['tag'] += sum(x != y for x, y in zip(actual['tags'], expected['tags'], strict=True))
            diffs.extend(abs(expected[k]-actual[k]) for k in ('score', 'support'))
            diffs.extend(abs(x-y) for x, y in zip(expected['types'], actual['types'], strict=True))
    assert all(math.isfinite(x) for x in diffs)
    return dict(requests=counts, tags=tag_count, mismatches=mismatches, probabilities=len(diffs),
                max_abs=max(diffs), mean_abs=sum(diffs)/len(diffs),
                outside_tolerance=sum(d > TOLERANCE for d in diffs))


def costs(path, trace, runtime):
    with path.open('rb') as stream:
        length, = struct.unpack('<I', stream.read(4))
        header = stream.read(length)
        meta = json.loads(header)
    assert meta['precision'] == trace['precision'] and meta['size'] == trace['size']
    vocab = json.dumps(meta['vocab'], separators=(',', ':'), ensure_ascii=False).encode()
    assert vocab in header and meta['vocab'] == read(RUN/'vocab.json')
    params = sum(math.prod(shape) for _, shape, _, _ in meta['tensors'])
    scales = sum(4*shape[0] for _, shape, bits, _ in meta['tensors'] if bits != 32)
    values = sum(math.prod(shape)*bits//8 for _, shape, bits, _ in meta['tensors'])
    assert path.stat().st_size == values+scales+length+4
    d, f = SIZE[trace['size']]
    # net.js reserves eight 512 x d buffers, an FFN matrix and z. Position table is separate.
    scratch = (512*(8*d+f)+16384)*4
    offline = assemble(path)
    return dict(packed_bytes=path.stat().st_size, scales_bytes=scales, values_bytes=values,
                vocab_bytes=len(vocab), other_header_bytes=length+4-len(vocab),
                parameters=params, online_bytes=runtime+path.stat().st_size,
                offline_bytes=len(offline), offline_sha256=hashlib.sha256(offline).hexdigest(),
                wasm_bytes=trace['wasm_bytes'], expanded_weights_bytes=params*4,
                activation_workspace_bytes=scratch, position_table_bytes=512*d*4,
                retained_kv_cache_bytes=0, **trace['sample'])


def quality(output, expected):
    assert list(expected) == [row['id'] for row in output]
    incorrect = [r['id'] for r in output if any(r[k] != expected[r['id']][k] for k in ('action', 'value'))]
    return dict(correct=len(output)-len(incorrect), turns=len(output), accuracy=1-len(incorrect)/len(output),
                incorrect=incorrect, fallbacks=sum(bool(r['fallback']) for r in output))


def comparison(output, target):
    metrics = ['action', 'ids', 'spans', 'validated', 'relation', 'value', 'candidates', 'template', 'frame', 'fallback']
    counts = dict.fromkeys(metrics, 0)
    changes = {}
    for row, ref in zip(output, target, strict=True):
        assert row['id'] == ref['id']
        diff = {key: row[key] for key in metrics if row[key] != ref[key]}
        if diff:
            changes[row['id']] = diff
            for key in diff:
                counts[key] += 1
    return counts, changes


def run(cache=None):
    import torch
    from .train import load_pt
    from .model import Reader
    from .export import unpack
    torch.set_num_threads(4)
    inventory = node('inventory')
    requests = inventory.pop('requests')
    expected = {f'{name}/{i}': turn for name, _, turns in inventory['stories']
                for i, turn in enumerate(turns, start=1)}
    asset_hashes = {name: sha(VIEW/name) for name in SOURCES}
    runtime = sum((VIEW/name).stat().st_size for name in ONLINE)
    rows, targets = [], {}
    for size, folder, path, entry in exports():
        precision = entry['precision']
        trace = viewer(path, cache)
        reader = Reader(size).eval()
        weights = unpack(path)
        if precision == 'fp32':
            baseline = load_pt(folder/'final.pt')
            assert baseline.keys() == weights.keys()
            assert all(torch.equal(value, weights[key]) for key, value in baseline.items())
            reader.load_state_dict(baseline)
            del baseline
        else:
            reader.load_state_dict(weights)
        del weights
        with torch.inference_mode():
            current = reference(reader, requests)
        del reader
        if precision == 'fp32':
            full = current
            result = node('reference', full)['output']
            targets[size] = dict(checkpoint_sha256=sha(folder/'final.pt'), output=result, **quality(result, expected))
        target = targets[size]
        same = numeric(trace['predictions'], current)
        across = numeric(trace['predictions'], full)
        disagreements, changes = comparison(trace['output'], target['output'])
        stats = quality(trace['output'], expected)
        rows.append(dict(size=size, precision=precision, sha256=entry['sha'],
                         **costs(path, trace, runtime), **stats,
                         delta_pp=round(100*(stats['accuracy']-target['accuracy']), 6),
                         disagreements=disagreements, changes=changes,
                         numeric_vs_matching_weights=same, numeric_vs_fp32=across))
        print(size, precision, stats['correct'], disagreements, same['max_abs'], same['mismatches'], flush=True)
    assert asset_hashes == {name: sha(VIEW/name) for name in SOURCES}, 'Viewer changed during replay'
    report = dict(seed=11, pytorch=str(torch.__version__), device='cpu', reader='graph', mode='decoder',
                  atol=TOLERANCE, rtol=0, runtime_bytes=runtime, viewer_sha256=asset_hashes,
                  **inventory, reference=targets, rows=rows)
    write(ROOT/'results'/'parity.json', report)
    if any(row['numeric_vs_matching_weights']['outside_tolerance'] for row in rows):
        raise AssertionError('Matching-weight probability error exceeds the declared tolerance')
    if any(row['precision']=='fp32' and row['changes'] for row in rows):
        raise AssertionError('FP32 structured parity failed')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--cache', type=Path, help='Optional directory for source- and weight-keyed WASM replays')
    run(parser.parse_args().cache)
