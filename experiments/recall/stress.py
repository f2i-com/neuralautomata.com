"""Paired word order probes of frozen models on the 50-token benchmark stories."""
import argparse
import csv
from pathlib import Path

import torch

from dialogue import VOCAB
from evaluate import _advance, heldout
from train import MODELS, SEEDS, make


def variants(prompt):
    """Keep the same people, verbs, colours and visits in every condition."""
    n = len(prompt)
    now = VOCAB.index('Now')
    assert prompt.size(1) == 50 and (prompt[:, -1] == VOCAB.index('?')).all()
    prefix, ask = prompt[:, :-5], prompt[:, -5:]
    word = prompt.new_full((n, 1), now)
    # A single additional word before What or before the final question mark.
    q1 = torch.cat([prefix, word, ask], 1)
    q2 = torch.cat([prompt[:, :-1], word, prompt[:, -1:]], 1)
    assert torch.equal(q1.sort(1).values, q2.sort(1).values)

    # First eight facts lack Now. Both updates already begin with it.
    facts = prompt[:, 1:33].reshape(n, 8, 4)
    facts = torch.cat([word[:, None].expand(-1, 8, -1), facts], 2)
    updates = prompt[:, 34:44].reshape(n, 2, 5)
    assert (updates[:, :, 0] == now).all()

    def writes(all_facts, swap):
        order = [1, 0, 2, 3, 4] if swap else list(range(5))
        first = facts[:, :, order].flatten(1) if all_facts else prompt[:, 1:33]
        last = updates[:, :, order].flatten(1)
        return torch.cat([prompt[:, :1], first, prompt[:, 33:34], last, prompt[:, 44:]], 1)

    assert torch.equal(writes(False, False), prompt)
    return dict(original=prompt, updates_after_name=writes(False, True),
                now_before_what=q1, now_before_question_mark=q2,
                all_before_name=writes(True, False), all_after_name=writes(True, True))


@torch.inference_mode()
def run(runs, out, measurements):
    torch.set_num_threads(1)
    torch.set_num_interop_threads(1)
    z, old = heldout()[0]
    answer = z[:, -3]
    changed = answer != old
    prompts = variants(z[:, :-3])
    with measurements.open(newline='') as f:
        reference = {(r['key'], int(r['seed'])): int(r['correct'])
                     for r in csv.DictReader(f) if r['delay'] == '0'}
    rows = []
    for key in MODELS:
        for seed in SEEDS:
            saved = torch.load(runs / f'{key}-{seed}.pt', map_location='cpu', weights_only=True)
            assert saved['seed'] == seed
            model = make(key).eval()
            model.load_state_dict(saved['model'])
            for case, prompt in prompts.items():
                logits, _ = _advance(model, prompt)
                pred = logits.argmax(-1)
                hits = pred == answer
                correct = int(hits.sum())
                verb = (pred == VOCAB.index('likes')) | (pred == VOCAB.index('prefers'))
                if case == 'original':
                    assert correct == reference[key, seed], (key, seed, correct)
                rows.append(dict(key=key, seed=seed, case=case, prompt_tokens=prompt.size(1),
                                 n=len(answer), correct=correct, accuracy=correct / len(answer),
                                 updated_n=int(changed.sum()), updated_correct=int((hits & changed).sum()),
                                 unchanged_correct=int((hits & ~changed).sum()),
                                 stale=int(((pred == old) & changed).sum()), verbs=int(verb.sum())))
        means = [sum(r['accuracy'] for r in rows if r['key'] == key and r['case'] == c) / len(SEEDS)
                 for c in prompts]
        print(key, ' '.join(f'{x:.2%}' for x in means), flush=True)
    out.mkdir(exist_ok=True, parents=True)
    with (out / 'stress.csv').open('w', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--runs', type=Path, required=True)
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--measurements', type=Path, default=Path(__file__).with_name('measurements.csv'))
    args = parser.parse_args()
    run(args.runs, args.out, args.measurements)
