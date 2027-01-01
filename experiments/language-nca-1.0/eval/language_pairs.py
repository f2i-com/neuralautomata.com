"""Paired article and lexical-frame intervals for the two prose arms."""
from pathlib import Path
import json

import numpy as np
from lnca.corpus import ROOT, atomic
from .language import bootstrap

OUT = ROOT / "results" / "language"


def pair(raw, alt):
    a, b = [r["summary"] for r in (raw,alt)]
    for key in ("tokenizer","protocol","articles","tokens","phase","split"):
        if a[key]!=b[key]:
            raise ValueError(f"Paired protocol mismatch at {key}")
    if set(raw["articles"]) != set(alt["articles"]):
        raise ValueError("Articles differ")
    counts = []
    for k in sorted(raw["articles"]):
        x, n = raw["articles"][k]
        y, m = alt["articles"][k]
        if n != m:
            raise ValueError("Token counts differ")
        counts.append((x,y,n))
    deltas = []
    for p,q in zip(raw["questions"],alt["questions"],strict=True):
        for field in ("frame","family","pair","good","foil"):
            if p[field] != q[field]:
                raise ValueError("Question mismatch")
        deltas.append(q["correct"]-p["correct"])
    city = []
    for p,q in zip(raw["city_probes"],alt["city_probes"],strict=True):
        if (p["article"],p["source_offset"]) != (q["article"],q["source_offset"]):
            raise ValueError("City probes differ")
        city.append(q["raw_preferred"]-p["raw_preferred"])
    return dict(raw=a["run"], swapped=b["run"],
                raw_perplexity=a["perplexity"], swapped_perplexity=b["perplexity"],
                perplexity_difference=b["perplexity"]-a["perplexity"],
                perplexity_ci=bootstrap(counts, lambda z:np.exp(z[:,1]/z[:,2])-np.exp(z[:,0]/z[:,2])),
                raw_grammar=a["grammar"], swapped_grammar=b["grammar"],
                grammar_difference=np.mean(deltas),
                grammar_ci=bootstrap(np.array(deltas).reshape(-1,8).mean(axis=1),lambda x:x),
                city_probe_count=len(city), raw_preference_difference=np.mean(city) if city else None)


def aggregate():
    results = []
    for path in sorted(OUT.glob("*-raw-*/validation-phase1.json")):
        alt = OUT / path.parent.name.replace("-raw-", "-swapped-") / path.name
        if alt.exists():
            results.append(pair(*[json.loads(p.read_text(encoding="utf8")) for p in (path,alt)]))
    if not results:
        raise ValueError("No matched scores")
    atomic(OUT/"paired.json", {"contrast":"swapped minus raw", "resamples":10000,
                              "seed":12311,"pairs":results})
    return results


if __name__=="__main__":
    print(json.dumps(aggregate()))
