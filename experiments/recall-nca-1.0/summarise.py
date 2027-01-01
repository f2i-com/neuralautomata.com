"""Regenerate per-condition summaries from saved measurements. Standard library only."""
from collections import defaultdict
import csv
import json
from pathlib import Path
from statistics import mean, median, stdev

ROOT = Path(__file__).resolve().parent
RUNS = ROOT/"runs"


def write(name, rows):
    keys = list(dict.fromkeys(key for row in rows for key in row))
    with (ROOT/name).open("w", newline="", encoding="utf8") as out:
        writer = csv.DictWriter(out,fieldnames=keys)
        writer.writeheader()
        for row in rows:
            writer.writerow({k:round(v,7) if isinstance(v,float) else v for k,v in row.items()})


def main():
    fact, words = defaultdict(list), defaultdict(list)
    for path in sorted(RUNS.glob("*/*.json")):
        report = json.loads(path.read_text())
        group = path.parent.name
        if "stages" in report:
            for stage in report["stages"]:
                for task, scores in stage["test"].items():
                    words[(group,stage["task"],task)].append(dict(**scores,seconds=stage["seconds"],
                        positions=stage["train_positions"],targets_trained=stage["train_targets"],
                        peak_bytes=stage["peak_allocated_bytes"],params=report["parameters"]))
        elif "scores" in report:
            fact[(group,report["model"])].append(report)

    results = []
    for (group, model), logs in fact.items():
        pilot = [r["scores"]["pilot"] for r in logs]
        accs = [s["correct"]/s["total"] for s in pilot]
        peak = [r["peak_allocated_bytes"] for r in logs if r["peak_allocated_bytes"] is not None]
        metrics = dict(run=group, model=model, seeds=len(logs), params=logs[0]["params"],
                       updates=logs[0]["updates"], tokens_each=logs[0]["tokens"],
                       pilot=mean(accs), sample_sd=stdev(accs) if len(logs)>1 else None,
                       paired=mean(s["paired"] for s in pilot),
                       all_four=mean(r["scores"]["swap"]["all_four"] for r in logs),
                       pilot_nll=mean(s["nll"] for s in pilot),
                       median_train_tps=median(r["train_tps"] for r in logs),
                       median_infer_tps=median(r["infer_tps"] for r in logs),
                       median_latency_ms=median(r["latency_ms"] for r in logs),
                       total_train_s=sum(r["train_seconds"] for r in logs),
                       peak_allocated_bytes=max(peak) if peak else None)
        for k in logs[0]["scores"]:
            if k in ("pilot","swap"):
                continue
            metrics[k] = mean(row["scores"][k]["correct"]/row["scores"][k]["total"] for row in logs)
        results.append(metrics)
    write("benchmarks.csv", results)
    text = []
    for (group,stage,task), logs in words.items():
        stats = {k:mean(x[k] for x in logs) for k in logs[0] if all(x[k] is not None for x in logs)}
        text.append(dict(run=group, after=stage, task=task, seeds=len(logs), **stats))
    write("language.csv",text)
    print("Fact inputs",sum(row["tokens_each"]*row["seeds"] for row in results))
    stages = [row for row in text if row["after"]==row["task"]]
    print("Language positions including padding",sum(row["positions"]*row["seeds"] for row in stages))
    print("Summed training seconds",sum(row["total_train_s"] for row in results)
          +sum(row["seconds"]*row["seeds"] for row in stages))


if __name__ == "__main__":
    main()
