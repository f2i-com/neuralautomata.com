"""Lookup only. No model call, training, tools, or execution of retrieved text."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "results/technical.json"
QUESTION = "How could ZIPP, SoftN and OAIY work together in a memory lab?"
SOURCES = [
    {
        "id": "ZIPP",
        "repo": "f2i-com/zipp.org",
        "commit": "541912c5784e684b0fbafdb35698b3b4de7eecbc",
        "blob": "3ca6165e04fb1cd630006fcd82f5158f86a8a8c0",
        "line": 93,
        "start": 2,
        "end": 89,
        "sha256": "d0742b1c8f646a2648b24ad85006673ddb542c74785ad2be813a774dc1efd8cb",
        "span_sha256": "008401aa16286fecf5fce458e5d1cc49f8b00140f5f8875d68a45ec9d699c56e"
    },
    {
        "id": "SoftN",
        "repo": "f2i-com/softn.com",
        "commit": "69282b59fed155e7b9d30f077ad20dfa4fdbb3f5",
        "blob": "fb4b2120a2e40dcd90794fae2fac12de526dba23",
        "line": 170,
        "start": 58,
        "end": 185,
        "sha256": "837b77a121b27c97f978d1cfbdc4d2f815df27b5c4639de825ead97197416ad2",
        "span_sha256": "55bb8d850d8ea189d54929df245137bdce950391415f33191a1fcc8e91714fdd"
    },
    {
        "id": "OAIY",
        "repo": "f2i-com/oaiy.com",
        "commit": "141d0ea63e8f9eff8a734f4f5e55c6e7885df9bc",
        "blob": "965c932c32609f27b3bbf19a3bc27e07b4430655",
        "line": 100,
        "start": 0,
        "end": 87,
        "sha256": "335e18764bf949a28bf580cbe1a3eaed91ca0be9577f925c9a51da2d9552d043",
        "span_sha256": "98816f764bd82f9b58ec58e9291302fcfdf1e9bd246f2aea218ab800255c81fb"
    }
]
PLAN = [
    dict(basis=["SoftN","ZIPP"], proposal="Prototype a read-only timeline in a SoftN app. "
         "Run a small JavaScript trace checker in the app and test a known two-read fixture."),
    dict(basis=["OAIY"], proposal="Give a separate local client a manually approved, fictional trace. "
         "Ask an OAIY model to phrase the result as a sentence."),
    dict(basis=["SoftN","OAIY"], proposal="Paste the draft into the lab for review. "
         "Reject it if it changes the person, city or source. Never let a draft update evidence.")
]


def sha(data):
    return sha256(data).hexdigest()


def ingest(public):
    saved = {} if public else {s["id"]:s["excerpt"] for s in
                               json.loads(OUTPUT.read_text(encoding="utf8"))["sources"]}
    records = []
    for item in SOURCES:
        key = item["id"]
        path = item["repo"] + "/" + item["commit"] + "/README.md"
        if public:
            import requests
            response = requests.get("https://raw.githubusercontent.com/"+path,timeout=(10,30))
            response.raise_for_status()
            raw = response.content
            if sha(raw) != item["sha256"]:
                raise ValueError(f"{key} README changed")
            line = raw.decode("utf8").splitlines()[item["line"]-1]
            span = line[item["start"]:item["end"]]
        else:
            span = saved[key]
        if sha(span.encode("utf8")) != item["span_sha256"] or len(span.split()) > 20:
            raise ValueError(f"{key} span mismatch")
        url = f"https://github.com/{item['repo']}/blob/{item['commit']}/README.md#L{item['line']}"
        records.append(dict(**item, excerpt=span, url=url))
    return records


def retrieve(question, records):
    words = set(re.findall(r"\w+", question.lower()))
    return [r["id"] for r in records if r["id"].lower() in words]


def demonstration(records):
    hits = retrieve(QUESTION, records)
    if hits != ["ZIPP", "SoftN", "OAIY"]:
        raise ValueError("Missing source")
    if retrieve("Where does the person Lance trusts live?", records):
        raise ValueError("Unexpected technical lookup")
    if any(not set(row["basis"]).issubset(hits) for row in PLAN):
        raise ValueError("Proposal without its source")
    return dict(kind="Offline document lookup with a manually written proposal", learned=False,
                question=QUESTION, retrieved=hits, sources=records, proposal=PLAN,
                learned_scope="No technical actions in the six-field schema. No model score.",
                limitations="The proposed three-way integration has not been tested.")


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--public",action="store_true",help="Read only the three pinned public READMEs")
    public = parser.parse_args().public
    result = demonstration(ingest(public))
    if public:
        OUTPUT.parent.mkdir(exist_ok=True,parents=True)
        OUTPUT.write_text(json.dumps(result,indent=2,ensure_ascii=False)+"\n",encoding="utf8",newline="\n")
    elif result != json.loads(OUTPUT.read_text(encoding="utf8")):
        raise ValueError("Offline replay changed")
    print(result["kind"], result["retrieved"])
