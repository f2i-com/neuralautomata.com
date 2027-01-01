"""Pinned Recall readers. Isolated workers receive stimuli and interventions only."""
from __future__ import annotations

import csv
from collections import defaultdict
from hashlib import sha256
from itertools import product
import json
from pathlib import Path
import statistics as stats
import subprocess
import sys
from time import perf_counter_ns

ROOT = Path(__file__).resolve().parents[1]
PINS = {
    "1.10": ("565287b5152ce2f8f05ffc8d468e60676f489181",
             "5c896050d36f6339b49b2f2b487a039d8c98e8ca52fd77f849e856e71d9a0938"),
    "1.11": ("7fef783f0d88b59701ef22a9e4b87e3ea01b227d",
             "cbf4c021319e75fbc78e6f1a79aac934626369c6f32a1a111fe8b618713c5e76"),
}
FIXTURE = ROOT / "fixtures/store-hybrid.json"
SEEDS = range(1, 6)


def compact(x):
    return json.dumps(x, ensure_ascii=False, separators=(",", ":"), sort_keys=True)


def pinned(version):
    path = ROOT.parent / ("recall-nca-" + version)
    manifest = (path / "SHA256SUMS").read_bytes()
    if sha256(manifest).hexdigest() != PINS[version][1]:
        raise ValueError("Unrecognised reference manifest")
    for item in manifest.decode().splitlines():
        expected, name = item.split("  ", 1)
        if sha256((path / name).read_bytes()).hexdigest() != expected:
            raise ValueError(f"Reference mismatch in {name}")
    return path


def intervention(g, key):
    if key == "switch":
        g.edit("Lance", "trusts", "Mia", "Dana", range(16))
    elif key == "erase_grid":
        g.damage(range(16))
    elif key != "original":
        verb, corner = key.split("_")
        cells = [{"input":0, "output":15}[corner]]
        if verb == "edit":
            g.edit("Lance", "trusts", "Mia", "Dana", cells)
        else:
            g.damage(cells, permanent=verb == "hold")


class MatchedInput:
    """Advance the read clock on a silent grid, then decode the updated input view."""

    def __init__(self, reader, branch):
        self.reader, self.branch = reader, branch

    def __getattr__(self, name):
        return getattr(self.reader, name)

    def read(self, row):
        self.branch.wait(7)
        return self.reader.read(row)


def worker(version):
    sys.path.insert(0, str(pinned(version)))
    from dialogue import Session, Reader
    if version == "1.11":
        from questions import decompose
        from control import weights

    class Traced(Session):
        def query(self, person, relation, mode="live"):
            answer, probs = super().query(person, relation, mode)
            if hasattr(self, "reads"):
                self.reads.append(dict(person=person, relation=relation, answer=answer,
                                       raw=answer, score=float(probs.max()), decision=None,
                                       action="answer", reason=""))
            return answer, probs

    jobs = json.loads(sys.stdin.buffer.read())
    for seed in SEEDS:
        reader = Reader(seed)
        if version == "1.11":
            control_bytes = sum(x.nbytes for x in weights(seed))
        else:
            control_bytes = 0
        for index, (lines, q, patch, comparison, experiments) in enumerate(jobs):
            options = {"symmetry":comparison} if version == "1.11" else {}
            g = Traced(reader, **options)
            updates = []
            queue_bytes = 0
            started = perf_counter_ns()
            for line in lines:
                for act in g.feed(line):
                    if act["act"] in ("report", "withdraw") and not act["error"]:
                        updates.append([act[k] for k in ("source", "person", "relation", "value")])
                links = getattr(g, "pending_links", [])
                if links:
                    queue_bytes = max(queue_bytes, len(compact(links).encode()))
            g.wait(7)
            ingest_ns = perf_counter_ns() - started
            intervention(g, patch)
            parent = sha256(g.bank.tobytes()).hexdigest()
            registry_bytes = len(compact([g.people, g.sources]).encode())
            for access, decision, restart in experiments:
                b = g.copy()
                b.reads = []
                if access == "matched":
                    b.net = MatchedInput(reader, b)
                start = perf_counter_ns()
                try:
                    if access == "native":
                        answer = b.ask(q)[0]
                    else:
                        plan = decompose(q)
                        answer = b.ask_path(plan, access="routed" if access == "routed" else "input",
                                            controller=decision, restart=restart)[0]
                except ValueError:
                    answer = "Rejected"
                elapsed = perf_counter_ns() - start
                steps = getattr(b, "last_hops", []) or b.reads
                ticks = b.ticks - g.ticks
                if access in ("routed", "matched") and ticks != 7 * len(steps):
                    raise RuntimeError("Mismatched clock")
                if sha256(g.bank.tobytes()).hexdigest() != parent:
                    raise RuntimeError("Parent bank changed")
                result = dict(index=index, seed=seed, access=access, controller=decision,
                              restart=int(restart), answer=answer, trace=steps, updates=updates,
                              ticks=ticks, elapsed_ns=elapsed, ingest_ns=ingest_ns,
                              bank_hash=parent, bank_bytes=g.bank.nbytes, control_bytes=control_bytes,
                              registry_bytes=registry_bytes, pending_bytes=queue_bytes)
                print(json.dumps(result, ensure_ascii=True))


def cases():
    d = json.loads(FIXTURE.read_text(encoding="utf-8"))
    for key, path in d["routing"]["paths"].items():
        yield ("routing", key, d["routing"]["dialogue"], d["routing"]["question"], path, None)
    for key, (lines, first, second) in d["cities"]["worlds"].items():
        path = [["Lance", "trusts", first]]
        if second:
            path.append([first, "lives", second])
        yield ("cities", key, lines, d["cities"]["question"], path, None)
    for key, lines, person, expected in d["links"]:
        yield ("links", key, lines, f"Who does {person} follow?", [[person,"follows",expected]], None)
    for i, (speaker, messenger, subject, value) in enumerate(d["messenger"]):
        for verb in ("told me that", "says that"):
            lines = [f"{speaker}: {messenger} {verb} {subject} lives in {value}."]
            yield ("messenger", f"{i}-{verb}", lines, f"Where does {subject} live?",
                   [[subject,"lives",value]], [[speaker,subject,"lives",value]])


def score(version):
    expanded = []
    jobs = []
    combos = list(product(("routed", "input", "matched"), ("learned", "rule"), (False, True)))
    for group, key, dialogue, question, expected, writes in cases():
        patch = key if group == "routing" else "original"
        modes = combos if version == "1.11" and group == "routing" else [("native","native",False)]
        for policy in (["both", "instant"] if version == "1.11" and group == "links" else ["both"]):
            jobs.append([dialogue, question, patch, policy, modes])
            expanded.append((group,key,question,policy,expected,writes))
    p = subprocess.run([sys.executable,"-I","-B",str(Path(__file__).resolve()),"--reader",version],
                       input=compact(jobs).encode(), stdout=subprocess.PIPE, check=True)
    for line in p.stdout.splitlines():
        row = json.loads(line)
        group, key, question, policy, expected, writes = expanded[row.pop("index")]
        path = [[hop[k] for k in ("person","relation","answer")] for hop in row["trace"]]
        yield dict(reader=version, group=group, case=key, question=question, policy=policy,
                   expected=expected[-1][-1] if expected else None,
                   correct=int(row["answer"] == expected[-1][-1]) if expected else None,
                   path_exact=int(path == expected) if expected else None,
                   writes_exact=int(writes == row["updates"]) if writes else None, **row)


def oracle():
    """Gold operations are a deterministic fixture check, never a model score."""
    from dataclasses import asdict
    from lnca.store import Store

    fixture = json.loads((ROOT / "fixtures/store-v1.json").read_text(encoding="utf-8"))
    parent = Store()
    parent.apply(fixture["root"])
    initial = parent.digest()
    history = parent.ledger_digest()
    rows = []
    for world in fixture["branches"]:
        b = parent.copy()
        if world["actions"]:
            b.apply(world["actions"])
        live, log = b.digest(), b.ledger_digest()
        path = b.trace(fixture["start"], fixture["fields"])
        if path != [
            dict(person="Lance", field="trusts", value="Alice", sources=["Mia"]),
            dict(person="Alice", field="city", value=world["answer"], sources=world["sources"]),
        ]:
            raise AssertionError("Fixture and executor disagree")
        if (b.digest(), b.ledger_digest()) != (live, log) or (parent.digest(), parent.ledger_digest()) != (initial, history):
            raise AssertionError("Unexpected store mutation")
        rows.append(dict(branch=world["id"], trace=path, active_sha256=live, ledger_sha256=log,
                         updates=[asdict(e) for e in b.events[len(parent.events):]]))
        if world["id"] in ("erased", "edited"):
            b.write("Mia", "Alice", "city", "Perth")
            if b.digest() != initial or b.ledger_digest() == history:
                raise AssertionError("Restore failed")
            rows[-1].update(restored_active_sha256=b.digest(), restored_ledger_sha256=b.ledger_digest())
    return dict(backend=parent.backend, label="Gold operations and plan",
                events=[asdict(e) for e in parent.events], rows=rows)


def main():
    if sys.argv[1:2] == ["--reader"]:
        worker(sys.argv[2])
        return
    rows = [r for v in PINS for r in score(v)]
    result = ROOT / "results"
    result.mkdir(exist_ok=True)
    (result / "hybrid-oracle.json").write_text(json.dumps(oracle(), indent=2)+"\n", encoding="utf-8", newline="\n")
    timing = defaultdict(list)
    groups = defaultdict(list)
    for r in rows:
        k = (r["reader"], r["group"], r["policy"], r["access"], r["controller"], r["restart"])
        timing[k].append((r.pop("ingest_ns"), r.pop("elapsed_ns")))
        groups[k].append(r)
    with (result / "hybrid.csv").open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=rows[0], lineterminator="\n")
        writer.writeheader()
        for r in rows:
            writer.writerow(dict(r, trace=compact(r["trace"]), updates=compact(r["updates"])))
    summary = dict(pins=PINS, fixture_sha256=sha256(FIXTURE.read_bytes()).hexdigest(),
                   rows=len(rows), checkpoints=list(SEEDS), conditions=[])
    for key, group in groups.items():
        scored = [r for r in group if r["expected"] is not None]
        ingestion, query = zip(*timing[key])
        entry = dict(zip(("reader", "group", "policy", "access", "controller", "restart"), key))
        entry.update(items=len(scored)//len(SEEDS), trials=len(scored),
                     correct=sum(r["correct"] for r in scored),
                     path_exact=sum(r["path_exact"] for r in scored),
                     writes_exact=sum(r["writes_exact"] for r in scored) if key[1]=="messenger" else None,
                     peak_pending_bytes=max(r["pending_bytes"] for r in group),
                     median_ingest_us=round(stats.median(ingestion)/1000, 2),
                     median_question_us=round(stats.median(query)/1000, 2))
        summary["conditions"].append(entry)
        print(*key, entry["trials"], entry["correct"], entry["path_exact"], entry["writes_exact"])
    (result / "hybrid.json").write_text(json.dumps(summary, indent=2)+"\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
