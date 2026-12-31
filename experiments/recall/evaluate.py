"""Evaluate frozen preference-story checkpoints on paired held-out streams.

Run from the site repository root with python -B experiments/recall/evaluate.py
--runs checks/example --out checks/metrics. See results.json for the protocol.
"""

import argparse
import csv
import json
import math
import os
import platform
from pathlib import Path
from statistics import fmean

import numpy as np
import torch
from torch.nn import functional as F

from baselines import check_parity, count_params, profile
from dialogue import VOCAB, VISIT, batch
from train import MODELS, SEEDS, make


SAMPLE_SEED = 55811
STORIES = 512
UPDATES = 2
DELAYS = (0, 16, 64)
REPEATS = 5
QUERY = 9  # <visit> What does NAME like/prefer ? ANSWER . <end>
# The parallel cellular path sums log survival instead of iterating writes.
# Check numerical agreement separately from exact equality of winning tokens.
TOLERANCE = dict(rtol=1e-4, atol=1e-3)
METRICS = (
    'accuracy', 'updated_accuracy', 'unchanged_accuracy', 'stale_rate',
    'cold_accuracy', 'nll', 'perplexity', 'answer_nll', 'answer_max_abs_diff',
    'parity_max_abs_diff', 'median_ms_per_token', 'tokens_per_second',
    'state_bytes', 'peak_bytes', 'parameter_bytes', 'buffer_bytes',
)


def heldout(size=STORIES):
    """Share the initial stories, probe wording and nested distractors."""
    if size <= 0 or size % 2:
        raise ValueError('Use an even number of stories')
    cases = {}
    for delay in DELAYS:
        data, old = batch(np.random.default_rng(SAMPLE_SEED), size, UPDATES, delay)
        z, old = torch.from_numpy(data), torch.from_numpy(old)
        if delay:
            first, original = cases[0]
            assert torch.equal(old, original)
            assert torch.equal(z[:, -QUERY + 3], first[:, -QUERY + 3])  # same person
            assert torch.equal(z[:, -3], first[:, -3])  # same requested value
            # Drawing additional statements changes the RNG position before
            # the question verb. Force zero-delay phrasing on every stream.
            z[:, -QUERY:] = first[:, -QUERY:]
            previous = cases[max(cases)][0][:, :-QUERY]
            assert torch.equal(z[:, :previous.size(1)], previous)
            extra = z[:, first.size(1)-QUERY:-QUERY].reshape(size, delay, 4)
            assert (extra[:, :, 0] != z[:, -QUERY + 3, None]).all()
        assert (z[:, -QUERY] == VISIT).all() and (z[:, -4] == VOCAB.index('?')).all()
        assert int((old != z[:, -3]).sum()) == size // 2
        cases[delay] = (z, old)
    return cases


def _advance(model, tokens, state=None):
    """Return only the latest logits. Boundaries are ordinary input tokens."""
    for token in tokens.unbind(1):
        logits, state = model.step(token, state)
    return logits, state


@torch.inference_mode()
def score(model, z, old):
    """Read the answer once from the question alone, with no forced suffix.

    Teacher-forced next-token cross entropy uses every token except <start>.
    Chunk its independent parallel check along the batch dimension only.
    """
    n, length = z.shape
    answer = z[:, -3]
    updated = answer != old
    logits, _ = _advance(model, z[:, :-3])
    predicted = logits.argmax(-1)
    cold, _ = _advance(model, z[:, -QUERY:-3])
    cold_hits = int((cold.argmax(-1) == answer).sum())

    # Limit peak allocation of the parallel cellular survival matrix on long
    # prompts. Recurrent state never passes between separate stories.
    total, max_diff = 0.0, 0.0
    chunk = min(64, max(1, 1_000_000 // (length * length)))
    for i in range(0, n, chunk):
        part = z[i:i + chunk]
        full = model(part[:, :-1])
        teacher = full[:, -3, :]
        online = logits[i:i + chunk]
        torch.testing.assert_close(online, teacher, **TOLERANCE)
        if not torch.equal(teacher.argmax(-1), predicted[i:i + chunk]):
            raise AssertionError('Online and teacher-forced answer predictions disagree')
        max_diff = max(max_diff, (online - teacher).abs().max().item())
        token_loss = F.cross_entropy(full.transpose(1, 2), part[:, 1:], reduction='none')
        total += token_loss.double().sum().item()

    correct = predicted == answer
    updated_n = int(updated.sum())
    unchanged_n = n - updated_n
    hits = int(correct.sum())
    updated_hits = int((correct & updated).sum())
    unchanged_hits = hits - updated_hits
    stale = int(((predicted == old) & updated).sum())
    count = n * (length - 1)
    nll = total / count
    return dict(
        n=n, prompt_tokens=length-3, updated_n=updated_n, unchanged_n=unchanged_n,
        predicted_tokens=count, correct=hits, updated_correct=updated_hits,
        unchanged_correct=unchanged_hits, stale=stale, cold_correct=cold_hits,
        accuracy=hits/n, updated_accuracy=updated_hits/updated_n,
        unchanged_accuracy=unchanged_hits/unchanged_n, stale_rate=stale/updated_n,
        cold_accuracy=cold_hits/n, nll=nll, perplexity=math.exp(nll),
        answer_nll=F.cross_entropy(logits.double(), answer).item(),
        answer_max_abs_diff=max_diff,
    )


def aggregate(rows, models=MODELS, seeds=SEEDS):
    out = []
    for key in models:
        for delay in DELAYS:
            group = [r for r in rows if r['key'] == key and r['delay'] == delay]
            if sorted(r['seed'] for r in group) != sorted(seeds):
                raise ValueError(f'Incomplete seed set for {key}, delay {delay}')
            summary = {name: group[0][name] for name in (
                'key', 'delay', 'delay_tokens', 'n', 'prompt_tokens', 'updated_n',
                'unchanged_n', 'predicted_tokens', 'params')}
            summary['seeds'] = len(group)
            for name in METRICS:
                values = [r[name] for r in group]
                summary[name] = dict(mean=fmean(values), min=min(values), max=max(values))
            out.append(summary)
    return out


def cpu_name():
    if os.name == 'nt':
        import winreg
        try:
            with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE,
                                r'HARDWARE\DESCRIPTION\System\CentralProcessor\0') as k:
                return winreg.QueryValueEx(k, 'ProcessorNameString')[0].strip()
        except OSError:
            pass
    if Path('/proc/cpuinfo').is_file():
        for line in Path('/proc/cpuinfo').read_text().splitlines():
            if line.startswith('model name'):
                return line.partition(':')[2].strip()
    return platform.processor() or platform.machine()


def protocol(models=MODELS, seeds=SEEDS):
    return dict(
        sample_seed=SAMPLE_SEED, stories=STORIES, updates=UPDATES,
        updated=STORIES//2, unchanged=STORIES//2, seeds=list(seeds), models=list(models),
        vocabulary_size=len(VOCAB), delays=list(DELAYS),
        pairing='Same stories, probes and targets across all models, seeds and delays. '
                'Each delay unit adds a four-token statement about another person. '
                'Longer conditions retain the shorter distractor prefix.',
        predictions='Highest logit over the full vocabulary immediately after ?. '
                    'Online state starts empty once per story and persists across visits. '
                    'Cold control starts at the final <visit> and sees only the six question tokens.',
        denominators='Rates are fractions. Stale is the old colour among updated probes. '
                     'Counts refer to a single seed. Repeated test stories are paired.',
        loss='Mean natural-log next-token loss under teacher forcing, including all '
             'targets after <start> through <end>. Perplexity is exp(nll) per seed. '
             'Answer NLL uses only the next token after ?.',
        summary='Arithmetic mean, minimum and maximum across training seeds per model and delay.',
        parity=dict(**TOLERANCE, procedure='All prefix answers must match teacher-forced '
                    'argmax exactly and logits within tolerance. Full vs online logits at '
                    'every prompt position are also checked on the first story.'),
        profile=dict(batch=1, sample_index=0, warmups=1, repeats=REPEATS,
                     prompt='From <start> through ?, counting both endpoints.',
                     timing='Median duration of a fresh online pass divided by prompt length. '
                            'Includes Python, output projection and initial allocation. '
                            'The Transformer preallocates key/value space for the prompt length.',
                     storage='State bytes count final backing tensor storage. Peak bytes '
                             'track live tensor storage at CPU operator boundaries in a '
                             'separate pass. Both exclude weights, model buffers and input. '
                             'No Python overhead, allocator slack, opaque workspaces or RSS.'),
    )


def evaluate(runs, out, models=MODELS, seeds=SEEDS):
    if len(set(models)) != len(models) or len(set(seeds)) != len(seeds):
        raise ValueError('Repeat model or seed')
    torch.set_num_threads(1)
    torch.set_num_interop_threads(1)
    cases = heldout()
    rows, training, parameters = [], [], {}
    for key in models:
        for seed in seeds:
            checkpoint = torch.load(runs / f'{key}-{seed}.pt', weights_only=True, map_location='cpu')
            if checkpoint['seed'] != seed:
                raise ValueError(f'Seed mismatch for {key}-{seed}')
            model = make(key).eval()
            model.load_state_dict(checkpoint['model'], strict=True)
            parameters[key] = count_params(model)
            config = {name: checkpoint[name] for name in ('seed', 'steps', 'batch', 'lr', 'balance')}
            config.update(key=key, balance_applied=bool(config['balance'] and key in ('cellular', 'neutral')))
            training.append(config)
            for delay, (z, old) in cases.items():
                row = dict(key=key, seed=seed, delay=delay, delay_tokens=delay*4,
                           params=parameters[key], **score(model, z, old))
                sample = z[:1, :-3].contiguous()
                row['parity_max_abs_diff'] = check_parity(model, sample, **TOLERANCE)
                costs = profile(model, sample, repeats=REPEATS)
                if costs.pop('tokens') != row['prompt_tokens']:
                    raise ValueError('Profile prompt length mismatch')
                costs.pop('repeats')
                row.update(costs)
                rows.append(row)
                print(key, seed, delay, row['correct'], '/', row['n'], flush=True)
    results = dict(
        protocol=protocol(models, seeds), training=training, parameters=parameters,
        hardware=dict(cpu=cpu_name(), system=platform.system(), machine=platform.machine(),
                      python=platform.python_version(), pytorch=str(torch.__version__),
                      numpy=np.__version__, device='cpu', dtype='float32',
                      threads=torch.get_num_threads(), interop_threads=torch.get_num_interop_threads()),
        rows=rows, aggregate=aggregate(rows, models, seeds),
    )
    serialized = json.dumps(results, indent=2, allow_nan=False)
    out.mkdir(parents=True, exist_ok=True)
    with (out / 'measurements.csv').open('w', encoding='utf-8', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)
    (out / 'results.json').write_text(serialized + '\n', encoding='utf-8', newline='\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--runs', required=True, type=Path)
    parser.add_argument('--out', required=True, type=Path)
    parser.add_argument('--models', nargs='+', choices=MODELS, default=MODELS)
    parser.add_argument('--seeds', nargs='+', type=int, default=SEEDS)
    args = parser.parse_args()
    evaluate(args.runs, args.out, args.models, args.seeds)
