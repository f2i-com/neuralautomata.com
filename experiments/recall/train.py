"""Train all three language models on identical generated streams per seed."""
import argparse, json, time, math
from pathlib import Path
import torch
from torch.nn import functional as F
import numpy as np
from dialogue import batch
from cellular import Cellular

SEEDS = [71, 83, 97]
MODELS = ['cellular', 'transformer', 'gru', 'offset', 'neutral']


def make(key):
    if key in ('cellular', 'neutral'):
        return Cellular(paired=key == 'cellular')
    from baselines import Transformer, GRU
    if key == 'gru':
        return GRU(32, 32, embed=39)
    model = Transformer(32, 20, heads=2, ff=60)
    model.blocks[0].offset = key == 'offset'
    return model


def train(key, seed, args):
    # No answer is supplied to any model before its causal prediction.
    rng = np.random.default_rng(90_000 + seed)
    torch.manual_seed(seed)
    model = make(key).to(args.device)
    optim = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=.01,
                              fused=args.device.startswith('cuda'))
    val, _ = batch(np.random.default_rng(52122), 256)
    val = torch.from_numpy(val).to(args.device)
    print(key, seed, sum(p.numel() for p in model.parameters()), flush=True)
    begin = time.perf_counter()
    trace = []
    for step in range(1, args.steps+1):
        for group in optim.param_groups:
            group['lr'] = args.lr*min(1, step/60)*(.55+.45*math.cos(math.pi*step/args.steps))
        # The same schedule and batches are replayed for every model.
        tokens, _ = batch(rng, args.batch, int(rng.integers(1, 5)))
        z = torch.from_numpy(tokens).to(args.device)
        balance = 0.
        if args.balance and key in ('cellular','neutral'):
            pred, reads = model(z[:, :-1], return_routes=True)
            # Prevent collapse to one shared route. No address or writer labels.
            mean = reads.mean(0)
            entropy = -(reads*reads.clamp_min(1e-9).log()).sum(-1).mean()
            balance = args.balance * (entropy + (mean*mean.clamp_min(1e-9).log()).sum())
        else:
            pred = model(z[:, :-1])
        lm = F.cross_entropy(pred.reshape(-1, 32), z[:, 1:].reshape(-1))
        ans = F.cross_entropy(pred[:, -3], z[:, -3])
        loss = lm + ans + balance
        optim.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.)
        optim.step()
        if step == 1 or step % 200 == 0 or step == args.steps:
            with torch.no_grad():
                out = model(val[:, :-1])[:, -3]
                a = (out.argmax(-1) == val[:, -3]).float().mean().item()
                trace.append([step, round(lm.item(), 6), round(ans.item(), 6), a])
                print(key, seed, trace[-1], 's', round(time.perf_counter()-begin,1), flush=True)
    args.out.mkdir(parents=True, exist_ok=True)
    torch.save({'model': model.cpu().state_dict(), 'trace': trace, 'seed': seed,
                'balance': args.balance, 'steps': args.steps, 'batch': args.batch, 'lr': args.lr}, args.out/f'{key}-{seed}.pt')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--models', choices=MODELS, nargs='+', default=MODELS)
    parser.add_argument('--seeds', type=int, nargs='+', default=SEEDS)
    parser.add_argument('--steps', type=int, default=2000)
    parser.add_argument('--batch', type=int, default=96)
    parser.add_argument('--balance', type=float, default=0.)
    parser.add_argument('--lr', type=float, default=.004)
    parser.add_argument('--device', default='cuda' if torch.cuda.is_available() else 'cpu')
    parser.add_argument('--out', type=Path, default=Path('runs'))
    options = parser.parse_args()
    torch.set_num_threads(2)
    for seed in options.seeds:
        for key in options.models:
            train(key, seed, options)
