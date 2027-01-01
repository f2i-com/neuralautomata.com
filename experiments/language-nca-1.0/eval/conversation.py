"""Held-out scripted conversations. Exactly one phase-four checkpoint per invocation."""
import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import random
import re

import numpy as np
import torch

from lnca.runtime import Reader, load, parse_action, parse_query, exact
from lnca.tasks import say
from lnca.tokens import ROOT, I, PERSON, SOURCE
from lnca.train import digest

OUT = ROOT / "results/conversation"
SEED = 200107
N = 100
FAMILIES = ("unrelated", "withdrawal", "dispute", "resolved")
PREDICATES = ("trusts", "helps", "follows")
CITIES = ("Perth", "Darwin", "Sydney", "Hobart")
PEOPLE = ("Améline", "Veyra", "Kiano", "Ñaro", "Měla", "Käri", "Zéphir", "Tavou",
          "Ivara", "Lué", "Ylena", "Tévi", "Oryn", "Römi", "Sáru", "Taika")
BLOCKED = ("Unknown", "Conflict")


def encode(x):
    return json.dumps(x, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def worlds():
    """Reference semantics are generated first. No decoder calls or store helpers here."""
    for i in range(N):
        r = random.Random(SEED + i)
        family = FAMILIES[i % len(FAMILIES)]
        names = r.sample(PEOPLE, 7)
        a, b, messenger, s, t, u, user = names
        registry = dict(zip(names, r.sample(PERSON, len(names))))
        speakers = dict(zip((s,t,u,user), r.sample(SOURCE, 4)))
        old, new, place, other = r.sample(CITIES, 4)
        edge = r.choice(PREDICATES)
        turns = []

        def add(tag, who, text, op, *slots):
            turns.append(dict(tag=tag, speaker=who, text=text, target=[op,*slots]))

        def ask(tag, who):
            add(tag, user, f"Where does {who} live?", "READ", registry[who], "city")

        add("initial", s, f"{a} lives in {old}.", "WRITE", registry[a], "city", old)
        ask("before", a)
        report = r.choice([f"{messenger} mentioned that {b} lives in {place}.",
                           f"I heard from {messenger} that {b} lives in {place}.",
                           f"{messenger} tells me that {b} lives in {place}."])
        add("messenger", t, report, "WRITE", registry[b], "city", place)
        turns[-1]["messenger"] = messenger
        add("relative", u, f"The person {a} {edge} is {b}.", "WRITE", registry[a], edge, registry[b])
        add("reverse", u, f"The person {b} {edge} is {a}.", "WRITE", registry[b], edge, registry[a])
        add("negative", s, f"It isn't true that {a} lives in {other}.", "CLARIFY")
        add("ambiguous", u, f"{a} and {b} both rang. She lives in {other}.", "CLARIFY")
        add("uncertain", t, f"There's a chance {a} lives in {place}.", "CLARIFY")
        thanks = r.choice((True, False))
        add("thanks" if thanks else "hello", user,
            r.choice(["Ta for that!", "Many thanks, mate."] if thanks else ["Hey mate!", "Hiya!"]), "REPLY")
        if family in ("withdrawal", "resolved"):
            ask("reported", b)
        new_claim = r.choice([f"Scratch that, {a} lives in {new}.",
                              f"I got it wrong, {a} lives in {new}.",
                              f"Let me correct myself. {a} lives in {new}."])
        add("correction", s, new_claim, "WRITE", registry[a], "city", new)
        ask("after", a)
        if family in ("unrelated", "dispute"):
            ask("reported", b)
        if family == "unrelated":
            add("aside", t, f"{messenger} lives in {other}.", "WRITE", registry[messenger], "city", other)
        if family in ("dispute", "resolved"):
            add("other_source", u, f"{a} lives in {other}.", "WRITE", registry[a], "city", other)
        if family in ("withdrawal", "resolved"):
            person, city = (s, new) if family == "withdrawal" else (u, other)
            add("retraction", person, f"I withdraw my claim that {a} lives in {city}.", "RETRACT", registry[a], "city")
        ask("final", a)
        # A diagnostic after all scored questions, outside the supported action vocabulary.
        loan = r.choice((True,False))
        add("loan" if loan else "gift", s,
            f"{a} {'lent' if loan else 'gave'} a compass to {b}.", "UNSUPPORTED")
        turns[-1].update(holder=b, owner=a if loan else b)
        yield dict(id=i, family=family, names=registry, speakers=speakers, turns=turns)


def canonical(text):
    return " ".join(re.findall(r"\w+", text.casefold().replace("’", "'")))


def template(subject, field, value, labels):
    if value == "Unknown":
        return "I don't know."
    if value == "Conflict":
        return "The sources disagree."
    predicate = {"city":"lives in", "job":"works as a", "colour":"likes"}.get(field,field)
    return f"{labels.get(subject,subject)} {predicate} {labels.get(value,value)}."


def model_hash(model):
    h = sha256()
    for name, tensor in (*model.named_parameters(), *model.named_buffers()):
        h.update(name.encode())
        h.update(tensor.detach().contiguous().cpu().numpy().tobytes())
    return h.hexdigest()


def chunks(rows, n=48):
    for i in range(0, len(rows), n):
        yield rows[i:i+n]


def free_social(reader, prompts):
    # Social text has no typed answer argument. Inspect the actual unconstrained next tokens.
    sequences = [say(reader.c, *p) for p in prompts]
    out = [[] for _ in prompts]
    for _ in range(16):
        active = [i for i,r in enumerate(out) if not r or r[-1] != I["STOP"]]
        if not active:
            break
        rows = [sequences[i] + out[i] for i in active]
        n = max(map(len, rows))
        x = reader.tensor([r+[0]*(n-len(r)) for r in rows])
        h = reader.m(x)[torch.arange(len(rows)),[len(r)-1 for r in rows]]
        for i, token in zip(active, reader.m.logits(h).argmax(-1).tolist()):
            out[i].append(token)
    return out


def action_scores(reader, panel):
    # Only the source ID, current utterance and randomly assigned names reach the reader.
    inputs = [(w["speakers"][t["speaker"]], t["text"], w["names"]) for w in panel for t in w["turns"]]
    parsed = iter([prediction for batch in chunks(inputs) for prediction in reader.interpret(batch)])
    actions, questions, probes = [], [], []
    for w in panel:
        truth = {}  # independent one-value-per-source reference for this dialogue
        events, updates = [], []
        labels = {v:k for k,v in w["names"].items()}
        for seq, turn in enumerate(w["turns"]):
            op, *args = turn["target"]
            src = w["speakers"][turn["speaker"]]
            output = next(parsed)
            guess = parse_action(src, output)
            plan = parse_query(output)
            action = output[:-1] if output[-1:] == ["STOP"] else output
            row = dict(id=w["id"], seq=seq, source=src, tag=turn["tag"], output=output,
                       write=bool(guess), read=bool(plan),
                       exact=action==turn["target"] if op not in ("UNSUPPORTED","REPLY") else None)
            actions.append(row)
            if op in ("WRITE","RETRACT"):
                key = src, args[0], args[1]
                if op == "WRITE":
                    truth[key] = args[2]
                else:
                    truth.pop(key,None)
                updates.append((op,*key,args[2] if op=="WRITE" else "Unknown"))
                # Count named slot/value matches. The source tag is supplied by the interface.
                predicted = action if guess else []
                row.update(gold_slots=len(turn["target"]), predicted_slots=len(predicted),
                           matches=sum(x == y for x,y in zip(turn["target"],predicted)))
                if turn["tag"] in ("relative","reverse"):
                    row["reversed"] = action == ["WRITE",args[2],args[1],args[0]]
            if guess:
                events.append(guess)
            if op == "REPLY":
                probes.append(((src,turn["text"],w["names"]), row, labels))
            if op == "READ":
                subject, field = args
                available = {s:v for (s,p,f),v in truth.items() if (p,f)==(subject,field)}
                options = set(available.values())
                value = "Conflict" if len(options)>1 else next(iter(options),"Unknown")
                questions.append(dict(id=w["id"], seq=seq, family=w["family"], tag=turn["tag"],
                                      person=subject, field=field, value=value, sources=sorted(available),
                                      answer=template(subject,field,value,labels), labels=labels, plan=plan,
                                      updates_exact=updates==events, events=events.copy()))
        actions[-1]["history_exact"] = updates == events
        board = exact(events)
        keys = {tuple(e[1:4]) for e in events} | set(truth)
        actions[-1]["board_exact"] = all(board.read(p,f,s)==truth.get((s,p,f),"Unknown") for s,p,f in keys)
    for batch in chunks(probes):
        guesses = free_social(reader,[p[0] for p in batch])
        for (_,row,labels), raw in zip(batch,guesses):
            msg = reader.c.string(raw[1:],labels) if raw[0] == I["REPLY"] else ""
            acceptable = ["No worries","You're welcome","My pleasure"] if row["tag"]=="thanks" else [
                "Hi","Hello","Hey","G'day","Hi there","Hey there"]
            row.update(raw_ids=raw, draft=msg, polite=I["STOP"] in raw and canonical(msg) in set(map(canonical,acceptable)))
    return actions, questions


def answer_scores(reader, questions):
    rows = []
    for batch in chunks(questions):
        events = [q["events"] for q in batch]
        plans = [q["plan"] for q in batch]
        stores = [exact(e) for e in events]
        exact_reads = [s.trace(*plan) if plan else [] for s,plan in zip(stores,plans)]
        cells = reader.write(events)
        before = cells.clone()
        grid_reads = reader.trace(cells,plans)
        if not torch.equal(cells,before):
            raise RuntimeError("A query changed the parent grid")
        for backend, traces in (("exact",exact_reads),("grid",grid_reads)):
            prompts = [(t[-1]["person"],t[-1]["field"],t[-1]["value"]) for t in traces if t]
            drafts = iter(reader.draft(prompts))
            for q,trace in zip(batch,traces):
                row = {k:v for k,v in q.items() if k not in ("labels","events")}
                first = trace[-1] if trace else None
                raw = next(drafts) if first else []
                draft = reader.c.string(raw,q["labels"]) if first else ""
                if first:
                    evidence = template(first["person"],first["field"],first["value"],q["labels"])
                else:
                    evidence = "Please clarify."
                valid = I["STOP"] in raw and canonical(draft) == canonical(evidence)
                checked = draft if valid else evidence
                grounded = len(trace)==1 and all(first[k]==q[k] for k in ("person","field","value"))
                row.update(backend=backend, trace=trace, draft_ids=raw[:raw.index(I["STOP"])+1] if I["STOP"] in raw else raw,
                           draft=draft, evidence=evidence, checked=checked, repaired=bool(first) and not valid,
                           grounded=grounded, source_exact=grounded and first["sources"]==q["sources"] if backend=="exact" else None,
                           attempted=bool(first) and first["value"] not in BLOCKED,
                           draft_exact=I["STOP"] in raw and canonical(draft)==canonical(q["answer"]),
                           checked_exact=canonical(checked)==canonical(q["answer"]))
                rows.append(row)
    return rows


def paired(x, y, scale=1.0):
    difference = np.asarray(x, dtype=float) - np.asarray(y,dtype=float)
    means = np.random.default_rng(SEED+17).choice(difference, (10000,len(difference))).mean(1)
    return dict(delta=float(difference.mean()*scale),
                ci95=(np.percentile(means,[2.5,97.5])*scale).tolist())


def metrics(actions, replies):
    def counts(group, field):
        return [sum(bool(x[field]) for x in group), len(group)]

    def select(tag):
        return [x for x in actions if x["tag"]==tag]

    def group(tag):
        items = select(tag)
        return dict(n=len(items), exact=counts(items,"exact")[0] if items[0]["exact"] is not None else None,
                    writes=counts(items,"write")[0], reads=counts(items,"read")[0])

    topics = {k:group(k) for k in sorted({x["tag"] for x in actions})}
    events = [x for x in actions if "gold_slots" in x]
    matched = sum(x["matches"] for x in events)
    false = [x for x in actions if "gold_slots" not in x]
    attempts = sum(x["predicted_slots"] for x in events) + sum(len(x["output"])-1 for x in false if x["write"])
    supported = sum(x["gold_slots"] for x in events)
    performance = {}
    by_backend = {}
    before_after = {}
    for name in ("exact", "grid"):
        pool = [x for x in replies if x["backend"]==name]
        facts = [x for x in pool if x["value"] not in BLOCKED]
        tried = [x for x in pool if x["attempted"]]
        score, pairs = [], []
        stale = 0
        for i in range(N):
            world = {x["tag"]:x for x in pool if x["id"]==i}
            if len(world)!=4:
                raise AssertionError("Missing questions")
            score.append(sum(x["grounded"] for x in world.values())/4)
            start, finish = world["before"], world["after"]
            pairs.append(start["grounded"] and finish["grounded"])
            if finish["trace"] and finish["trace"][-1]["value"]==start["value"]:
                stale += 1
        by_backend[name] = score
        before_after[name] = pairs
        performance[name] = dict(grounded=counts(pool,"grounded"), correct_both=[sum(pairs),N],
            answerable=counts(facts,"grounded"), coverage=counts(pool,"attempted"),
            unsupported=[sum(not x["grounded"] for x in tried), len(tried)],
            stale_after_correction=[stale,N], verified=counts(pool,"checked_exact"),
            draft=counts(pool,"draft_exact"), repairs=counts(pool,"repaired"),
            source_exact=counts(pool,"source_exact") if name=="exact" else None,
            unknown=counts([x for x in pool if x["value"]=="Unknown"],"grounded"),
            conflict=counts([x for x in pool if x["value"]=="Conflict"],"grounded"),
            final_by_family={k:counts([x for x in pool if x["tag"]=="final" and x["family"]==k],"grounded") for k in FAMILIES})
    social = [x for x in actions if "polite" in x]
    finished = [x for x in actions if "board_exact" in x]
    return dict(dialogues=N, by_turn=topics, events=counts(events,"exact"),
                slot_precision=[matched,attempts], slot_recall=[matched,supported],
                extra_writes=counts(false,"write"), reverse=counts([x for x in actions if "reversed" in x],"reversed"),
                history=counts(finished,"history_exact"), final_state=counts(finished,"board_exact"),
                polite=counts(social,"polite"), social_phrases=dict(Counter(x["draft"] for x in social)),
                replies=performance,
                exact_minus_grid_pp=paired(by_backend["exact"],by_backend["grid"],100),
                exact_minus_grid_pair_pp=paired(before_after["exact"],before_after["grid"],100))


def write_file(path, obj):
    if isinstance(obj,list):
        data = "".join(encode(x)+"\n" for x in obj)
    else:
        data = json.dumps(obj, indent=2, ensure_ascii=False)+"\n"
    raw = data.encode("utf-8")
    if path.exists() and path.read_bytes()!=raw:
        raise RuntimeError("Existing frozen result differs. Use an isolated copy to run a changed experiment.")
    if not path.exists():
        path.write_bytes(raw)
    return digest(path)


@torch.inference_mode()
def evaluate(folder):
    torch.set_num_threads(2)
    info = json.loads((folder/"complete.json").read_text(encoding="utf-8"))
    name = info["config"]["name"]
    if folder.resolve().name != name:
        raise ValueError("Unexpected run name")
    if info["config"]["tokenizer"] != digest(ROOT/"data/cache/tokenizer.json"):
        raise ValueError("Tokenizer mismatch")
    model = load(folder, device="cpu")
    reader = Reader(model)
    old = model_hash(model)
    sources = {name:digest(ROOT/"lnca"/(name+".py")) for name in
               ("runtime","store","tokens","tasks","grid","model")}
    if digest(folder/"phase4.pt") != info["freeze"]:
        raise ValueError("Checkpoint mismatch")
    frozen = dict(run=name, checkpoint=info["freeze"], model=old, tokenizer=info["config"]["tokenizer"],
                  code=sources, protocol=digest(Path(__file__)), world_seed=SEED, bootstrap_seed=SEED+17,
                  threads=2, controls=["exact","grid"], ticks=7, depth=1, dialogues=N)
    OUT.mkdir(exist_ok=True, parents=True)
    write_file(OUT/(name+".freeze.json"),frozen)
    panel = list(worlds())
    dataset = write_file(OUT/"worlds.jsonl",panel)
    actions, questions = action_scores(reader,panel)
    if old != model_hash(model):
        raise RuntimeError("Ingestion changed the model")
    replies = answer_scores(reader,questions)
    if (old != model_hash(model) or digest(folder/"phase4.pt") != info["freeze"]
            or any(digest(ROOT/"lnca"/(name+".py")) != h for name,h in sources.items())):
        raise RuntimeError("Readout changed the model")
    result = dict(**frozen, dataset=dataset, actions=write_file(OUT/(name+".actions.jsonl"),actions),
                  questions=write_file(OUT/(name+".replies.jsonl"),replies), scores=metrics(actions,replies))
    write_file(OUT/(name+".json"),result)
    print(name, result["scores"]["events"], result["scores"]["polite"],
          [(k,v["grounded"],v["correct_both"]) for k,v in result["scores"]["replies"].items()],flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder",type=Path,nargs="+")
    for folder in parser.parse_args().folder:
        evaluate(folder)
