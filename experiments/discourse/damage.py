"""Re-run the original and Recall 2 damage probes with fresh focus."""
import argparse
import csv
from pathlib import Path
from statistics import fmean
import torch

from discourse import ROWS, S, SEEDS, make
from robustness import N, LOSSES, order, contexts, score


class Probe:
    def __init__(self,model):
        self.model=model

    def step(self, token, state):
        if len(state)==3:
            blank=state[0]
            state=(*state,blank.new_zeros(len(token),2,blank.size(-1)),
                   blank.new_zeros(len(token),2,1),torch.zeros_like(blank))
        return self.model.step(token,state)


@torch.inference_mode()
def measure(runs, seeds=SEEDS):
    torch.set_num_threads(1)
    rows = []
    orders = {p: torch.tensor([order(i+1, p) for i in range(N)]) for p in ('scatter', 'banks')}
    for seed in seeds:
        record = torch.load(runs / f'cellular-{seed}.pt', weights_only=True, map_location='cpu')
        assert record['seed'] == seed
        model = make('cellular').eval()
        model.load_state_dict(record['model'])
        probe = Probe(model)
        for mode in ('original', 'both'):
            groups = contexts(model, mode)
            for pattern, sequence in orders.items():
                for percent in LOSSES:
                    loss = torch.zeros(N, ROWS*S, dtype=torch.bool)
                    loss.scatter_(1, sequence[:, :ROWS*S*percent//100], True)
                    loss = loss.reshape(N, ROWS, S)
                    for policy in ('none', 'adaptive', 'full'):
                        stats = score(probe, groups, loss, policy)
                        if pattern == 'banks' or percent in (0, 100):
                            if policy == 'none':
                                reference = stats
                            assert stats == reference
                        rows.append(dict(seed=seed, mode=mode, pattern=pattern, percent=percent,
                                         policy=policy, **stats))
            print('Checked', seed, mode, flush=True)
    return rows


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--runs', type=Path, required=True)
    parser.add_argument('--out', type=Path, required=True)
    args = parser.parse_args()
    rows = measure(args.runs)
    args.out.mkdir(exist_ok=True, parents=True)
    with (args.out / 'robustness.csv').open('w', encoding='utf-8', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)
    print('50% loss, mean accuracy / stale rate / copying rounds / question passes / total confident errors')
    for mode in ('original', 'both'):
        for pattern in ('scatter', 'banks'):
            for policy in ('none', 'adaptive', 'full'):
                subset = [r for r in rows if r['mode'] == mode and r['pattern'] == pattern
                          and r['percent'] == 50 and r['policy'] == policy]
                print(mode, pattern, policy,
                      *(fmean(r[k] for r in subset) for k in
                        ('accuracy', 'stale_rate', 'mean_rounds', 'mean_passes')),
                      sum(r['confident_errors'] for r in subset))
