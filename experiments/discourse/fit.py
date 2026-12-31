"""Train discourse models on matched streams. The pilot omits follow-ups."""
import argparse, time, math
from pathlib import Path
import torch
from torch.nn import functional as F
import numpy as np
from discourse import batch, MODELS, SEEDS, make, V


def train(key, seed, args):
    # No answer is supplied to any model before its causal prediction.
    rng = np.random.default_rng(160_000 + seed)
    torch.manual_seed(seed)
    model = make(key).to(args.device)
    optim = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=.01,
                              fused=args.device.startswith('cuda'))
    val, _ = batch(np.random.default_rng(52122), 256, kind="write")
    val = torch.from_numpy(val).to(args.device)
    print(key, seed, sum(p.numel() for p in model.parameters()), flush=True)
    begin = time.perf_counter()
    trace = []
    for step in range(1, args.steps+1):
        for group in optim.param_groups:
            group['lr'] = args.lr*min(1, step/60)*(.55+.45*math.cos(math.pi*step/args.steps))
        # The pilot has its own mixture. All other models share each batch.
        tokens, _ = batch(rng, args.batch, int(rng.integers(1, 5)), kind='pilot' if key=='pilot' else None)
        z = torch.from_numpy(tokens).to(args.device)
        pred = model(z[:, :-1])
        lm = F.cross_entropy(pred.reshape(-1, V), z[:, 1:].reshape(-1))
        ans = F.cross_entropy(pred[:, -3], z[:, -3])
        loss = lm + ans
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
                 'steps': args.steps, 'batch': args.batch, 'lr': args.lr}, args.out/f'{key}-{seed}.pt')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--models', choices=MODELS+['pilot'], nargs='+', default=MODELS+['pilot'])
    parser.add_argument('--seeds', type=int, nargs='+', default=SEEDS)
    parser.add_argument('--steps', type=int, default=2000)
    parser.add_argument('--batch', type=int, default=96)
    parser.add_argument('--lr', type=float, default=.004)
    parser.add_argument('--device', default='cuda' if torch.cuda.is_available() else 'cpu')
    parser.add_argument('--out', type=Path, default=Path('runs'))
    options = parser.parse_args()
    torch.set_num_threads(2)
    for seed in options.seeds:
        for key in options.models:
            train(key, seed, options)
