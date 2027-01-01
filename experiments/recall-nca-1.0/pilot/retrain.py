"""Rerun the original NumPy trainer, in an empty directory only."""

import argparse
import json
import platform
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.dont_write_bytecode = True  # Leave the original sources alone.

from original.replay import trial

ROOT = Path(__file__).resolve().parent
TRAINER = ROOT / "original" / "replay" / "trial.py"


def train(target, args):
    stage, k, h, init, batches = args
    name = f"r{k}h{h}s{init}"
    folder = target
    trainer = TRAINER
    steps = 2400
    if stage != "replay":
        folder = target / stage
        folder.mkdir(exist_ok=True)
        trainer = ROOT / "original" / ("more" if stage == "seven" else "") / "trial.py"
        steps = 750
    command = [sys.executable, "-B", str(trainer), str(k), str(h), str(init), str(steps)]
    if init != batches:
        folder = target / f"batch{batches}"
        folder.mkdir(exist_ok=True)
        # Off-diagonal runs use the original fit() sampler. Override only
        # the seed that reaches init() in this subprocess.
        code = f"""
import sys
sys.path.insert(0, {str(TRAINER.parent)!r})
import trial
old_init = trial.init
trial.init = lambda K, H, seed: old_init(K, H, {init})
trial.fit({k}, {h}, {batches}, 2400)
"""
        command = [sys.executable, "-B", "-c", code]
    start = time.perf_counter()
    with (folder / f"{name}.log").open("x", encoding="utf-8") as log:
        subprocess.run(command, cwd=folder, stdout=log, check=True)
    metrics = json.loads((folder / f"r{k}h{h}s{batches}.json").read_text())["metrics"]
    print(stage, name, "batches", batches, metrics["test"], flush=True)
    return dict(stage=stage, init=init, batch_seed=batches + 2000, metrics=metrics,
                wall_seconds=time.perf_counter() - start)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", help="New folder name for this run")
    parser.add_argument("--workers", type=int, default=4, choices=range(1, 6))
    parser.add_argument("--early", action="store_true", help="Repeat the two 750-step pilot splits instead")
    args = parser.parse_args()
    folder = (ROOT / args.output).resolve()
    if folder.parent != ROOT:
        parser.error("Choose an unused folder name inside pilot.")
    folder.mkdir(exist_ok=False)
    jobs = [("replay", k, h, seed, seed) for k, h in [(1, 22), (3, 12)] for seed in range(1, 11)]
    # Include one weak and one strong archived run for each rule count.
    jobs += [("replay", 1, 22, 5, 6), ("replay", 1, 22, 6, 5),
             ("replay", 3, 12, 1, 7), ("replay", 3, 12, 7, 1)]
    if args.early:
        jobs = [(stage, k, h, seed, seed) for stage in ("four", "seven")
                for k, h in [(1, 22), (3, 12)] for seed in range(1, 4)]
    start = time.perf_counter()
    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        runs = list(pool.map(lambda job: train(folder, job), jobs))
    results = dict(python=platform.python_version(), numpy=trial.np.__version__,
                   platform=platform.platform(), workers=args.workers,
                   wall_seconds=time.perf_counter() - start, runs=runs)
    (folder / "runs.json").write_text(json.dumps(results, indent=2) + "\n")


if __name__ == "__main__":
    main()
