"""Build the 2.5 Paths reserve study from its recorded questions and the frozen page template."""
import argparse
import gzip
import json
from pathlib import Path
import runpy

ROOT = Path(__file__).resolve().parent
FROZEN = runpy.run_path(str(ROOT.parent / "study.py"))


def load(path):
    with gzip.open(path, "rt", encoding="utf8") as stream:
        rows = [json.loads(line) for line in stream]
    if len(rows) != 192 or any(r.get("set") != "reserve" for r in rows):
        raise ValueError("The Paths study expects exactly 192 reserve questions")
    baseline = any("baseline" in r for r in rows)
    readers = (("baseline",) if baseline else ()) + FROZEN["READERS"]
    for n, row in enumerate(rows, 1):
        for key in readers:
            if not all(isinstance(row.get(key, {}).get(flag), bool) for flag in ("content", "correct")):
                raise ValueError(f"Missing {key} scores on line {n}")
        discourse = row["discourse"]
        records = [entry["source"] for entry in discourse["turns"] + discourse["stances"]]
        for source in row["sentences"] + records:
            start, end = source["span"]
            if not 0 <= start <= end <= len(row["text"]):
                raise ValueError(f"Invalid source span on line {n}")
    return rows


def template(baseline):
    # Adapt the presentation only. Keep the frozen experiment and both result files intact.
    page = FROZEN["PAGE"]
    def sub(old, new):
        nonlocal page
        if page.count(old) != 1:
            raise ValueError(f"Unexpected frozen page structure near {old!r}")
        page = page.replace(old, new)

    sub("Who heard what? · Frozen Language NCA 2.5 study", "Who told whom? · Language NCA 2.5 Paths reserve study")
    sub("viewer/Language%20NCA%202.5.html", "Language%20NCA%202.5%20Paths.html")
    sub("LANGUAGE NCA · FROZEN 2.5", "LANGUAGE NCA · 2.5 PATHS · RESERVE")
    sub("Who heard what<span>?", "Who told whom<span>?")
    sub("Compare frozen 2.5 with 2.4 Main and two 2.5 controls. Select a category to see each reader’s answers and evidence.",
        "Compare Paths with frozen 2.5 on 192 reserve questions. See which answers changed and whether the reader cited the right sentences.")
    sub("Correct turns by test set", "Reserve accuracy with and without the evidence requirement")
    sub("<th>Panel</th><th>Stress</th><th>Overall</th>", "<th>Content</th><th>With evidence</th>")
    sub("th:first-child{width:25%}", "th:first-child{width:34%}")
    sub("Correct answers with evidence", "Category scores include evidence")
    sub("Accuracy with evidence by category across both sets", "Reserve accuracy with evidence by category")
    sub('<label>Test set<select id="panel"><option value="">Both sets</option><option value="panel">Panel</option><option value="stress">Stress</option>',
        '<label>Expected<select id="panel"><option value="">Any</option><option value="ANSWER">Answer</option><option value="UNKNOWN">Unknown</option>')
    sub("!panel||r.set===panel", "!panel||r.gold.action===panel")
    sub("Paired comparison against 2.4 Main", "Paired comparison against frozen 2.5")
    sub("What 2.5 recorded", "What Paths recorded")
    sub("how 2.5 interprets", "how Paths interprets")
    sub("Frozen 2.5 combines predictions", "Paths combines predictions")
    sub("previous:'2.4 Main',current:'Frozen 2.5'", "previous:'Frozen 2.5',current:'2.5 Paths'")
    if baseline:
        sub("const models=['previous'", "const models=['baseline','previous'")
        sub("gold:'Expected'", "gold:'Expected',baseline:'2.4 Main'")

    filters = page[page.index("const tests=["):page.index("const filters=")]
    sub(filters, filters.replace("2.5", "Paths").replace("2.4 Main", "Frozen 2.5"))
    sub("Across both sets, ", "On the reserve questions, ")
    sub("frozen 2.5 fixed", "Paths fixed")
    sub("compared with 2.4 Main", "compared with frozen 2.5")
    sub("const sets=['panel','stress'].map(name=>rows.filter(r=>r.set===name));\n", "")
    sub(" recorded turns", " reserve questions")
    sub("for(const group of [...sets,rows]){", "for(const metric of ['content','correct']){\n  const group=rows;")
    sub("const good=count(group,r=>r[key].correct)", "const good=count(group,r=>r[key][metric])")
    sub("group.length?'2.5 · '", "group.length?'Paths · '")
    sub("'2.4 Main · '", "'Frozen 2.5 · '")
    sub(" / 2.5 used ", " / Paths used ")
    sub("language-nca-2.5-traces-", "language-nca-2.5-paths-reserve-")
    return page


def build(source=ROOT / "reserve.jsonl.gz", output=ROOT / "study.html"):
    rows = load(source)
    payload = json.dumps({"rows": rows}, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    payload = payload.replace("<", r"\u003c").replace("&", r"\u0026")
    page = template("baseline" in rows[0])
    output.write_text(page.replace("<!--DATA-->", payload), encoding="utf8", newline="\n")
    print(output.name, len(rows), "reserve questions", output.stat().st_size, "bytes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=ROOT / "reserve.jsonl.gz")
    parser.add_argument("--output", type=Path, default=ROOT / "study.html")
    options = parser.parse_args()
    build(options.source, options.output)
