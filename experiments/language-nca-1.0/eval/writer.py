"""Isolated inference on the prior Recall 7.1 writer. Run python -I -B eval/writer.py."""
from pathlib import Path
import json
import sys

import torch

ROOT = Path(__file__).resolve().parents[1]
ARCHIVE = ROOT.parent / "recall-six"
WRITER = ARCHIVE / "v71"
EXPECTED = "c691d0fc1e86b7cfa7cfcf36a324703b4340b08a7f2c0a40cc881d4291cd9745"
# The old archive uses its own top-level eval package. Isolate its imports.
if not sys.flags.isolated:
    raise RuntimeError("Run python -I -B eval/writer.py to isolate the archived eval module")
sys.path.insert(0, str(ARCHIVE/"v66"))
from language66 import encode, score, Large, digest

CITIES = ("Perth", "Hobart")
PAIRS = (("Lance", "Alice"), ("Edda", "Rafi"), ("Maël", "Davi"), ("Orla", "Mara"),
         ("Vera", "Otis"), ("Yuri", "Saskia"), ("Tessa", "Eloise"), ("Nell", "Zara"))


def cases():
    for i, (subject, person) in enumerate(PAIRS):
        query = f"Where does the person {subject} trusts live?"
        for edit, city in enumerate(CITIES):
            message = f"Mia: {subject} trusts {person}. {person} lives in {city}."
            previous = f"Mia: {subject} trusts {person}. {person} lives in {CITIES[1-edit]}."
            correction = f"Mia: I was wrong. {person} lives in {city}."
            views = {
                "visible": [(message, "Okay, go on.")],
                "correction": [(previous,"Okay, go on."), (correction,"Thanks for the update.")],
                "closed": [],
            }
            for condition, history in views.items():
                answers = [f"{person} lives in {choice}." for choice in CITIES]
                pairs = [encode((history, query, target)) for target in answers]
                if any(p is None for p in pairs) or pairs[0][0] != pairs[1][0]:
                    raise ValueError("Candidate-dependent prompt")
                yield dict(world=i, edit=edit, city=city, condition=condition, history=history,
                           question=query, replies=answers), pairs


@torch.inference_mode()
def draft(model, prompt, limit=24):
    # Each draft starts with a fresh KV cache. The next token sees only its prefix.
    x, left = model.tensor([prompt])
    state, tokens = [], []
    hidden = model.push(x, left, state)
    for j in range(limit):
        value = int(torch.nn.functional.linear(hidden[0,-1], model.read).argmax())
        if value < 5:
            break
        tokens.append(value)
        x = torch.tensor([[value]], device=model.device)
        hidden = model.push(x, left, state, offset=len(prompt)+j)
    return dict(text=model.tok.decode(tokens), ids=tokens, truncated=len(tokens)==limit)


def run():
    torch.set_num_threads(3)
    torch.manual_seed(71)
    spec = json.loads((WRITER/"writer.json").read_text(encoding="utf8"))
    if spec["parameters"] != 249073920 or spec["format"] != "trit-128":
        raise ValueError("Unexpected writer")
    model = Large("cpu",WRITER/"recall.bin",EXPECTED)
    inputs = list(cases())
    scores = score(model,[sample for _,pairs in inputs for sample in pairs])
    rows = []
    for i,(case, pairs) in enumerate(inputs):
        stats = scores[2*i:2*i+2]
        if stats[0]["request"] != stats[1]["request"]:
            raise ValueError("Inconsistent prompts")
        choice = min(range(2),key=lambda k:stats[k]["loss"])
        selected = CITIES[choice] if stats[0]["loss"] != stats[1]["loss"] else None
        target = stats[case["edit"]]
        row = dict(**case, input_tokens=len(pairs[0][0]), scores=stats, selected=selected,
                   correct=selected==case["city"], exact=target["hits"]==target["tokens"])
        if case["world"]==0 and case["condition"]=="visible":
            row["draft"] = draft(model,pairs[0][0])
        rows.append(row)
    summary = {}
    for condition in ("closed","visible","correction"):
        arms = [r for r in rows if r["condition"]==condition]
        if len(arms) != 2*len(PAIRS):
            raise ValueError("Missing pair")
        for a,b in zip(arms[::2],arms[1::2]):
            if a["world"] != b["world"] or (a["scores"][0]["request"]==b["scores"][0]["request"]) != (condition=="closed"):
                raise ValueError("Invalid counterfactual")
        summary[condition] = dict(questions=len(arms), worlds=len(PAIRS),
                                  preferred=sum(r["correct"] for r in arms),
                                  exact=sum(r["exact"] for r in arms),
                                  both=sum(a["correct"] and b["correct"] for a,b in zip(arms[::2],arms[1::2])))
    if summary["closed"]["both"] or digest(WRITER/"recall.bin") != EXPECTED:
        raise ValueError("Unexpected closed-book win or writer mutation")
    files = ["v65/language.py","v65/scale_decode.py","v64/adapt.py","v71/writer.json"]
    report = dict(label="Recall 7.1 prior writer alone, CPU, teacher-forced candidate comparison",
                  sha256=EXPECTED, tokenizer=spec["recipe"]["tokenizer"], parameters=spec["parameters"],
                  format=spec["format"], packed_bytes=(WRITER/"recall.bin").stat().st_size,
                  decoder_sources={p:digest(ARCHIVE/p) for p in files}, torch=str(torch.__version__),
                  summary=summary, rows=rows)
    dest = ROOT / "results/writer.json"
    dest.parent.mkdir(parents=True,exist_ok=True)
    dest.write_text(json.dumps(report,indent=2,ensure_ascii=False)+"\n",encoding="utf8",newline="\n")
    print(json.dumps(summary))


if __name__ == "__main__":
    run()
