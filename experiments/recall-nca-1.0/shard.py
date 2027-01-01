"""Train disjoint seeds in parallel. Remaining options pass through to train.py."""

import argparse
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("--devices", required=True, help="For example cuda:0,cuda:1 or cpu")
    parser.add_argument("--seeds", default="1,2,3")
    parser.add_argument("--out", required=True, help="New runs/<tag>-0, runs/<tag>-1, ...")
    parser.add_argument("--dry-run", action="store_true")
    args, extra = parser.parse_known_args()
    devices = [s.strip() for s in args.devices.split(",")]
    if len(set(devices)) != len(devices) or any(
        not re.fullmatch(r"cpu|cuda:(0|[1-9][0-9]*)", d) for d in devices
    ):
        parser.error("List each device once, using cpu or cuda:N")
    if any(s.split("=")[0] == "--device" for s in extra):
        parser.error("Use --devices to assign workers")
    if not re.fullmatch(r"[a-zA-Z0-9_-][a-zA-Z0-9_.-]*", args.out):
        parser.error("Use a simple output tag without a path")
    try:
        seeds = list(dict.fromkeys(map(int, args.seeds.split(","))))
    except ValueError:
        parser.error("Expected comma-separated integer seeds")
    jobs = []
    for i, device in enumerate(devices[:len(seeds)]):
        tag = f"{args.out}-{i}"
        if (ROOT / "runs" / tag).exists():
            parser.error(f"runs/{tag} exists. Choose another --out tag.")
        subset = ",".join(map(str, seeds[i::len(devices)]))
        jobs.append([sys.executable, "-B", str(ROOT / "train.py"), *extra,
                     "--device", device, "--seeds", subset, "--out", tag])
    for command in jobs:
        print(subprocess.list2cmdline(command), flush=True)
    if not args.dry_run:
        with ThreadPoolExecutor(max_workers=len(jobs)) as pool:
            results = list(pool.map(subprocess.call, jobs))
        if any(results):
            raise SystemExit(f"Training failed. Worker exit codes: {results}")


if __name__ == "__main__":
    main()
