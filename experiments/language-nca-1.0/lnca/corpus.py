"""Pinned WikiText-103 input pipeline. No network access on import or during inference."""
from __future__ import annotations

from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from difflib import SequenceMatcher
from hashlib import sha256
from pathlib import Path
import json
import os
import random
import re
import shutil
import time

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
CACHE = DATA / "cache"
CORPUS = "wikitext-103-raw-v1"
REVISION = "b08601e04326c79dfdd32d625aee71d232d685c3"
URL = f"https://huggingface.co/datasets/Salesforce/wikitext/resolve/{REVISION}/{CORPUS}/"
DIGESTS = {
    "train-00000-of-00002.parquet": "74da360f23826045b3e6ac6375411fdb15f003030aa74f2596ed08b857cb9212",
    "train-00001-of-00002.parquet": "ba090ac30dbf5461e8dcbdd1a1b8e6f3cf9c2c756d64f0c1220450acd514f720",
    "validation-00000-of-00001.parquet": "204929b7ff9d6184953f867dedb860e40aa69c078fc1e54b3baaa8fb28511c4c",
    "test-00000-of-00001.parquet": "5f1bea067869d04849c0f975a2b29c4ff47d867f484f5010ea5e861eab246d91",
}
SPLITS = ("test", "validation", "train")
VERSION = "wiki-v1"
TOKENIZER_TRAIN_DOCS = 256


def digest(path):
    h = sha256()
    with Path(path).open("rb") as f:
        for part in iter(lambda: f.read(2**20), b""):
            h.update(part)
    return h.hexdigest()


def atomic(path, data):
    path = Path(path)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n",
                   encoding="utf8", newline="\n")
    tmp.replace(path)


def check_file(path, expected):
    if not Path(path).is_file() or digest(path) != expected:
        raise ValueError(f"Missing or corrupt data file {path}")


def materialize(local=None):
    """Validate local/cache files or download immutable revisions with SHA-256 checks."""
    folder = CACHE / CORPUS
    folder.mkdir(exist_ok=True, parents=True)
    if local is not None:
        source = Path(local)
        if (source / CORPUS).is_dir():
            source = source / CORPUS
        for item, expected in DIGESTS.items():
            check_file(source / item, expected)

    def fetch(item):
        expected = DIGESTS[item]
        dst = folder / item
        if dst.exists():
            check_file(dst, expected)
            return
        temp = dst.with_suffix(".part")
        if local is not None:
            shutil.copyfile(source / item, temp)
        else:
            import requests
            for attempt in range(4):
                try:
                    with requests.get(URL + item, stream=True, timeout=(15, 120)) as r:
                        r.raise_for_status()
                        with temp.open("wb") as f:
                            for piece in r.iter_content(2**20):
                                f.write(piece)
                    check_file(temp, expected)
                    break
                except (requests.RequestException, ValueError):
                    if attempt == 3:
                        raise
                    time.sleep(2**attempt)
        check_file(temp, expected)
        temp.replace(dst)
        print("Verified", item, flush=True)

    with ThreadPoolExecutor(max_workers=3) as executor:
        list(executor.map(fetch, DIGESTS))
    return folder


def rows(split):
    import pyarrow.parquet as pq
    for name in sorted(DIGESTS):
        if name.startswith(split + "-"):
            f = pq.ParquetFile(CACHE / CORPUS / name)
            for batch in f.iter_batches(batch_size=4096, columns=["text"]):
                yield from batch.column(0).to_pylist()


# WikiText headings have one equals sign at each edge. Subheaders may use "= =".
TITLE = re.compile(r"^=\s*[^=\s](?:.*?[^=\s])?\s*=$")


def reconstruct(lines, rejected):
    """Yield (first row, end row, original rows) with half-open, split-local offsets."""
    start, article, broken = 0, [], False
    for i, raw in enumerate(lines):
        if not isinstance(raw, str):
            rejected.append({"row": i, "reason": "null or non-string row"})
            broken = True
            continue
        stripped = raw.strip()
        if stripped.startswith("=") and TITLE.fullmatch(stripped):
            if article and not broken:
                yield start, i, article
            elif article:
                rejected.append({"row": start, "reason": "article has invalid row"})
            article, start, broken = [], i, False
        elif not article:
            if stripped:
                rejected.append({"row": i, "reason": "nonblank row before title"})
            continue
        article.append(raw)
    if article and not broken:
        yield start, start + len(article), article
    elif article:
        rejected.append({"row": start, "reason": "article has invalid row"})


def anchors(w):
    n = len(w)
    return (tuple(w[:3]), tuple(w[n//2 - 1:n//2 + 2]), tuple(w[-3:]))


class Overlap:
    """Find literal or high-similarity paragraph leakage against held-out splits."""
    def __init__(self):
        self.exact = {}
        self.by_anchor = defaultdict(list)

    def insert(self, key, article):
        for i, line in enumerate(article):
            w = line.casefold().split()
            if len(w) < 12:
                continue
            self.exact[" ".join(w)] = (key, i)
            for a in set(anchors(w)):
                self.by_anchor[a].append((key, i, w))

    def first_match(self, article):
        for i, line in enumerate(article):
            if len(line) < 23:
                continue
            w = line.casefold().split()
            if len(w) < 12:
                continue
            target = self.exact.get(" ".join(w))
            if target:
                return dict(row=i, other=target[0], other_row=target[1], kind="exact", ratio=1.)
            for a in anchors(w):
                for key, row, ref in self.by_anchor.get(a, ()):
                    if abs(len(ref) - len(w)) > .1 * (len(ref) + len(w)):
                        continue
                    m = SequenceMatcher(None, ref, w, autojunk=False)
                    if m.quick_ratio() >= .90 and (ratio := m.ratio()) >= .90:
                        return dict(row=i, other=key, other_row=row, kind="near", ratio=round(ratio, 5))
        return None


def index_documents():
    index = {}
    overlap = Overlap()
    conflicts, malformed, weak = [], {}, []
    for split in SPLITS:
        held = []
        docs, malformed[split] = [], []
        dst = CACHE / f"{split}.utf8"
        tmp = dst.with_suffix(".tmp")
        words = 0
        with tmp.open("wb") as out:
            for first, end, article in reconstruct(rows(split), malformed[split]):
                key = f"{split}:{first}"
                match = overlap.first_match(article)
                if match:
                    conflicts.append(dict(article=key, excluded=split == "train", **match))
                    if split == "train":
                        continue
                if split != "train":
                    held.append((key, article))
                text = "".join(article)
                raw = text.encode("utf8")
                nwords = len(text.split())
                docs.append([key, out.tell(), len(raw), first, end, nwords, sha256(raw).hexdigest()])
                out.write(raw)
                words += nwords
                if split == "train" and len(weak) < 512:
                    weak.extend(weak_claims(key, text))
        tmp.replace(dst)
        for key, article in held:
            overlap.insert(key, article)
        index[split] = docs
        print(split, len(docs), "articles,", words, "whitespace words", flush=True)
    atomic(CACHE / "weak.json", weak[:512])
    atomic(DATA / "quarantine.json", dict(malformed=malformed, overlap=conflicts))
    atomic(CACHE / "documents.json", index)
    return index


def documents():
    return json.loads((CACHE / "documents.json").read_text(encoding="utf8"))


def article_text(file, d):
    file.seek(d[1])
    raw = file.read(d[2])
    if sha256(raw).hexdigest() != d[6]:
        raise ValueError(f"Source digest mismatch for {d[0]}")
    return raw.decode("utf8")


def _ordered(split, index, seed, epoch):
    docs = index[split].copy()
    if split == "train":
        random.Random(f"order-v1/{seed}/{epoch}").shuffle(docs)
    return docs


def byte_bpe(texts):
    from tokenizers import Tokenizer, models, pre_tokenizers, decoders, trainers
    from .tokens import SPECIAL
    if len(SPECIAL) != 128:
        raise ValueError(f"Expected 128 reserved tokens, got {len(SPECIAL)}")
    tok = Tokenizer(models.BPE())
    tok.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=False, use_regex=True)
    tok.decoder = decoders.ByteLevel()
    trainer = trainers.BpeTrainer(vocab_size=4096, special_tokens=list(SPECIAL),
                                  initial_alphabet=pre_tokenizers.ByteLevel.alphabet(),
                                  show_progress=False)
    tok.train_from_iterator(texts, trainer)
    tok.encode_special_tokens = True
    if tok.get_vocab_size() != 4096:
        raise ValueError("Tokenizer training data too small")
    for i, t in enumerate(SPECIAL):
        if tok.token_to_id(t) != i:
            raise ValueError("Token IDs disagree with the event schema")
    validate_tokenizer(tok)
    return tok


def validate_tokenizer(tok):
    from .tokens import SPECIAL
    for prompt in ["Mélanie trusts Xō. 🐦", "00.031 · 漢字, 2:15 pm.\n Love!",
                   "literal " + " ".join(SPECIAL)]:
        ids = tok.encode(prompt, add_special_tokens=False).ids
        if min(ids) < len(SPECIAL) or tok.decode(ids, skip_special_tokens=False) != prompt:
            raise ValueError("A literal string produced a control token or failed a round trip")


def fit(index):
    docs = _ordered("train", index, 11, 0)[:TOKENIZER_TRAIN_DOCS]
    with (CACHE / "train.utf8").open("rb") as f:
        tok = byte_bpe(article_text(f, d) for d in docs)
    path = CACHE / "tokenizer.json"
    tmp = path.with_suffix(".tmp")
    tok.save(str(tmp))
    tmp.replace(path)
    print("Tokenizer ready", len(docs), "training articles", digest(path), flush=True)
    return tok


def tokenizer():
    from tokenizers import Tokenizer
    tok = Tokenizer.from_file(str(CACHE / "tokenizer.json"))
    tok.encode_special_tokens = True
    return tok


# Weak supervision is never used as a held-out label. Offsets count Unicode code points.
WEAK = re.compile(r"\b([A-Z][a-z]{2,}(?: [A-Z][a-z]{2,})?) "
                  r"(lives in|lived in|was born in|followed|helped|trusted) "
                  r"([A-Z][a-z]{2,}(?: [A-Z][a-z]{2,})?)\b")


def weak_claims(key, text):
    for m in WEAK.finditer(text):
        yield dict(article=key, start=m.start(), end=m.end(), subject=m[1],
                   predicate=m[2], object=m[3], confidence="low", method="lexical-v1")


def iter_docs(split, arm, seed, epoch=0):
    """Yield individual documents. Never join attention across these boundaries."""
    if split not in SPLITS or arm not in ("raw", "swapped", "syntax"):
        raise ValueError("Unknown split or text arm")
    docs = _ordered(split, documents(), seed, epoch)
    tag = split if arm == "raw" else f"{split}-{arm}-{int(seed)}-{int(epoch)}-{VERSION}"
    if (CACHE / f"{tag}.shards.json").is_file():
        yield from cached_ids(tag, docs)
        return
    tok = tokenizer()
    with (CACHE / f"{split}.utf8").open("rb") as f:
        for d in docs:
            text = article_text(f, d)
            if arm != "raw":
                text = transform(text, arm, d[0], seed, epoch)[0]
            ids = np.array(tok.encode(text, add_special_tokens=False).ids, dtype=np.uint16)
            if np.min(ids) < 128:
                raise ValueError("Reserved token in raw text")
            yield d[0], ids


PLACES = ("Perth Hobart Sydney Darwin Brisbane Melbourne Adelaide Canberra "
          "London Athens Paris Berlin Madrid Boston Rome Liverpool Cardiff Manchester "
          "Tokyo Seoul Leeds Glasgow Chicago Toronto Dallas Seattle Bristol"
          ).split()
FIRST = ("Tessa Alice Lance Dana Leila Vera Mia Orla Rafi William Charles James George Peter John "
         "Mary Tom Henry David Mark Jack Andrew Jane Richard Robert Michael Daniel Philip Chris Paul "
         "Edward Brian Harry Ann Anthony Daniel Alexander Thomas Helen Sarah Anna Arthur Elizabeth "
         "Frank Catherine Michael Christina Linda Susan Laura Anne Marie Stephen Larry Gary Simon").split()
GROUPS = [("Tessa Alice Dana Leila Vera Mia Orla Mary Jane Ann Helen Sarah Anna Elizabeth Catherine "
           "Christina Linda Susan Laura Anne Marie").split(),
          sorted(set(FIRST) - set(("Tessa Alice Dana Leila Vera Mia Orla Mary Jane Ann Helen Sarah Anna "
                                  "Elizabeth Catherine Christina Linda Susan Laura Anne Marie").split())),
          PLACES, "IBM NASA CBS CNN NBC BBC CBS ABC ITV ESPN HBO MTV WWE NBC".split()]
ENTITY_RE = re.compile(r"\b(?:" + "|".join(sorted(set(sum(GROUPS, [])))) + r")\b|"
                       r"(?<![.\d])\b(?:1[5-9]\d{2}|20\d{2})\b(?!\.\d)|"
                       r"(?<![.\d])\b(?:[2-9]|[1-9]\d{1,2})\b(?= (?:km|miles|years|days|minutes|"
                       r"litres|kg|metres|hours|points|seasons|games|matches)\b)")
ROOTS = [
    ("film song game book story track show play project report".split(), ("", "s")),
    ("year day week month season minute hour night".split(), ("", "s")),
    ("king prince player soldier author singer leader member teacher".split(), ("", "s")),
    ("small long short strong weak young old high low".split(), ("", "er", "est")),
    ("visit trust attack join start help follow support call".split(), ("", "s", "ed", "ing")),
    ("quickly slowly clearly formally usually previously often".split(), ("",)),
]
SYNTAX = re.compile(r"\b(?:" + "|".join(
    root + suffix for roots, endings in ROOTS for root in roots for suffix in endings) + r")\b", re.I)


def _permute(rng, words):
    unique = sorted(set(words))
    rng.shuffle(unique)
    return dict(zip(unique, unique[1:] + unique[:1]))


def transform(text, arm, key, seed, epoch=0):
    """Return a surface view and a reversible, private character-span map of its edits."""
    if arm == "raw":
        return text, []
    if arm not in ("syntax", "swapped"):
        raise ValueError("Bad arm")
    rng = random.Random(f"{VERSION}/{key}/{seed}/{epoch}")
    words = {}
    for group in GROUPS:
        words.update(_permute(rng, group))
    years = rng.choice([-16, -12, -8, -4, 4, 8, 12, 16])
    offset = rng.randint(1, 10)
    edits = []

    def apply(m):
        word = m[0]
        if word.isdigit():
            value = str(int(word) + (years if len(word) == 4 else offset))
        else:
            value = words[word]
        edits.append((m.start(), m.end(), value))
        return value

    output = ENTITY_RE.sub(apply, text)
    if arm == "syntax":
        lexical = {}
        for roots, endings in ROOTS:
            for a, b in _permute(rng, roots).items():
                for ending in endings:
                    lexical[a + ending] = b + ending

        def lexical_edit(m):
            value = lexical[m[0].lower()]
            if m[0].isupper():
                value = value.upper()
            elif m[0][0].isupper():
                value = value.capitalize()
            edits.append((m.start(), m.end(), value))
            return value

        # These lexical and entity vocabularies are disjoint. Use original
        # positions for both passes, even if an earlier city changed length.
        for match in SYNTAX.finditer(text):
            lexical_edit(match)
        edits.sort()
        pieces, last = [], 0
        for start, stop, replacement in edits:
            if start < last:
                raise ValueError("Overlapping transformations")
            pieces.extend((text[last:start], replacement))
            last = stop
        output = "".join(pieces) + text[last:]
    return output, edits


def cached_ids(split, docs):
    path = CACHE / f"{split}.shards.json"
    manifest = json.loads(path.read_text(encoding="utf8"))
    check_file(CACHE / "tokenizer.json", manifest["tokenizer"])
    check_file(CACHE / "documents.json", manifest["documents"])
    shards = {}
    for doc in docs:
        key = doc[0]
        shard, start, n = manifest["offsets"][key]
        if shard not in shards:
            stem = CACHE / shard
            for ext in (".ids", ".mask"):
                check_file(stem.with_suffix(ext), manifest["hashes"][shard + ext])
            shards[shard] = np.memmap(stem.with_suffix(".ids"), dtype="<u2", mode="r")
        arr = shards[shard][start:start+n]
        if not n or len(arr) != n or arr.min() < 128 or arr.max() >= 4096:
            raise ValueError("Invalid document payload")
        yield key, arr.copy()


def shard(split, index, tok):
    offsets, hashes, total = {}, {}, 0
    docs = index[split]
    with (CACHE / f"{split}.utf8").open("rb") as f:
        for i in range(0, len(docs), 512):
            name = f"{split}-{i//512:04}"
            ids = CACHE / (name + ".ids")
            mask = CACHE / (name + ".mask")
            with ids.open("wb") as io, mask.open("wb") as mo:
                chunk = docs[i:i+512]
                for j in range(0, len(chunk), 64):
                    batch = chunk[j:j+64]
                    texts = [article_text(f, d) for d in batch]
                    enc = tok.encode_batch_fast(texts, add_special_tokens=False)
                    for d, e in zip(batch, enc, strict=True):
                        a = np.array(e.ids, dtype="<u2")
                        if not len(a) or a.min() < 128 or a.max() >= 4096:
                            raise ValueError(f"Reserved token in {d[0]}")
                        offsets[d[0]] = [name, io.tell() // 2, len(a)]
                        io.write(a.tobytes())
                        mo.write(b"\0" + b"\1" * (len(a)-1))
                        total += len(a)
            hashes[ids.name], hashes[mask.name] = digest(ids), digest(mask)
            if i and i % 4096 == 0:
                print(split, i + len(chunk), "of", len(docs), "documents sharded", flush=True)
    obj = dict(version=VERSION, tokenizer=digest(CACHE / "tokenizer.json"),
               documents=digest(CACHE / "documents.json"), hashes=hashes,
               offsets=offsets, tokens=total, targets=total-len(docs))
    atomic(CACHE / f"{split}.shards.json", obj)
    print(split, total, "BPE tokens", flush=True)
    return obj


def provenance(index, full=True):
    import pyarrow
    import tokenizers
    train_fit = _ordered("train", index, 11, 0)[:TOKENIZER_TRAIN_DOCS]
    rejected = json.loads((DATA / "quarantine.json").read_text(encoding="utf8"))
    model = CACHE / "tokenizer.json"
    names = ["tokenizer.json", "documents.json", "weak.json"]
    stats = {}
    for split, docs in index.items():
        names.append(split + ".utf8")
        stats[split] = dict(documents=len(docs), words=sum(x[5] for x in docs),
                            bytes=sum(x[2] for x in docs),
                            malformed=len(rejected["malformed"][split]),
                            excluded=sum(x["excluded"] and x["article"].startswith(split + ":")
                                         for x in rejected["overlap"]))
        if full:
            file = split + ".shards.json"
            names.append(file)
            info = json.loads((CACHE / file).read_text(encoding="utf8"))
            stats[split].update(tokens=info["tokens"], targets=info["targets"],
                                repeated_tokens=0, shards=len(info["hashes"])//2)
    result = dict(version=VERSION, dataset="Salesforce/wikitext", config=CORPUS,
                  revision=REVISION, card=URL.rsplit("/", 2)[0] + "/README.md",
                  card_sha256="d5aabf145d341366745ac703b5844c442c143943b6c77929481395c822b1c28c",
                  metadata_licenses=["cc-by-sa-3.0", "gfdl"], prose_license="CC BY-SA 4.0",
                  attribution="Wikipedia contributors. WikiText by Merity, Xiong, Bradbury and Socher (2016).",
                  files=[dict(url=URL+name, sha256=h, split=name.split("-")[0])
                         for name, h in DIGESTS.items()],
                  pyarrow=pyarrow.__version__, tokenizers=tokenizers.__version__,
                  tokenizer=dict(sha256=digest(model), size=model.stat().st_size,
                                 vocab=4096, reserved=128, algorithm="ByteLevel BPE",
                                 training_documents=[d[0] for d in train_fit]),
                  full=full, splits=stats, quarantine_sha256=digest(DATA / "quarantine.json"),
                  cache={name:digest(CACHE / name) for name in names})
    if full:
        atomic(DATA / "provenance.json", result)
    return result


def verify(full=True):
    """Require pinned sources and a complete verified local cache. No network access."""
    report = json.loads((DATA / "provenance.json").read_text(encoding="utf8"))
    if report["revision"] != REVISION or report["version"] != VERSION:
        raise ValueError("Wrong corpus or pipeline revision")
    check_file(DATA / "quarantine.json", report["quarantine_sha256"])
    for name, checksum in report["cache"].items():
        check_file(CACHE / name, checksum)
    validate_tokenizer(tokenizer())
    if full:
        for name, checksum in DIGESTS.items():
            check_file(CACHE / CORPUS / name, checksum)
        for split in SPLITS:
            expected = report["splits"][split]
            actual = sum(len(ids) for _, ids in iter_docs(split, "raw", 11))
            if expected["tokens"] != actual:
                raise ValueError(f"Token count mismatch in {split}")
    return report


def prepare(local=None, full=True):
    """Build all source indices and one tokenizer before optional full raw sharding."""
    materialize(local)
    docs_file = CACHE / "documents.json"
    index = documents() if docs_file.is_file() else index_documents()
    tok = tokenizer() if (CACHE / "tokenizer.json").exists() else fit(index)
    validate_tokenizer(tok)
    if full:
        for split in SPLITS:
            path = CACHE / f"{split}.shards.json"
            if not path.exists():
                shard(split, index, tok)
        if not (DATA / "provenance.json").exists():
            provenance(index, full=True)
        return verify()
    return provenance(index, full=False)


def trace_span(key, start, stop, arm="raw", seed=11, epoch=0):
    """Private audit. Resolve an article's token slice to original code points and source rows."""
    split = key.split(":")[0]
    doc = next(d for d in documents()[split] if d[0] == key)
    with (CACHE / (split + ".utf8")).open("rb") as f:
        source = article_text(f, doc)
    text, edits = transform(source, arm, key, seed, epoch)
    enc = tokenizer().encode(text, add_special_tokens=False)
    if not 0 <= start < stop <= len(enc.ids):
        raise IndexError("Token slice outside article")
    left, right = enc.offsets[start][0], enc.offsets[stop-1][1]
    mapping = []
    pos = 0
    for a, b, value in edits:
        mapping.extend((i, i+1) for i in range(pos, a))
        mapping.extend([(a, b)] * len(value))
        pos = b
    mapping.extend((i, i+1) for i in range(pos, len(source)))
    a, b = mapping[left][0], mapping[right-1][1]
    return dict(article=key, source_rows=[doc[3], doc[4]], characters=[a, b],
                original=source[a:b], transformed=text[left:right])



def _arm_chunk(args):
    arm, seed, epoch, tag, i, docs = args
    tok = tokenizer()
    name = f"{tag}-{i:04}"
    ids, mask = CACHE/(name+".ids"), CACHE/(name+".mask")
    offsets = {}
    edits_total = affected = 0
    with (CACHE/"train.utf8").open("rb") as f, ids.open("wb") as io, mask.open("wb") as mo:
        for j in range(0,len(docs),64):
            batch = docs[j:j+64]
            texts = []
            for doc in batch:
                text, edits = transform(article_text(f, doc),arm,doc[0],seed,epoch)
                texts.append(text)
                affected += int(bool(edits))
                edits_total += len(edits)
            for doc, enc in zip(batch,tok.encode_batch_fast(texts,add_special_tokens=False),strict=True):
                a = np.asarray(enc.ids, dtype="<u2")
                if not len(a) or a.min() < 128 or a.max() >= 4096:
                    raise ValueError("Bad transformed surface")
                offsets[doc[0]] = [name,io.tell()//2,len(a)]
                io.write(a.tobytes())
                mo.write(b"\0"+b"\1"*(len(a)-1))
    return offsets, {ids.name:digest(ids), mask.name:digest(mask)}, edits_total, affected


def cache_view(arm="swapped", seed=11, epoch=0, workers=4):
    """Optional epoch-specific transformed shards. The online transform is the reference."""
    from concurrent.futures import ProcessPoolExecutor
    if arm not in ("swapped","syntax"):
        raise ValueError("Expected swapped or syntax")
    tag = f"train-{arm}-{int(seed)}-{int(epoch)}-{VERSION}"
    index = documents()["train"]
    out = CACHE / f"{tag}.shards.json"
    if not out.is_file():
        tasks = [(arm,seed,epoch,tag,i//512,index[i:i+512]) for i in range(0,len(index),512)]
        offsets, hashes, edits, affected = {}, {}, 0, 0
        with ProcessPoolExecutor(max_workers=workers) as pool:
            for a,b,n,m in pool.map(_arm_chunk,tasks):
                offsets.update(a)
                hashes.update(b)
                edits += n
                affected += m
                if len(offsets)%4096 == 0:
                    print("Cached",len(offsets),"articles",flush=True)
        n = sum(d[2] for d in offsets.values())
        atomic(out,dict(version=VERSION, tokenizer=digest(CACHE/"tokenizer.json"),
                        documents=digest(CACHE/"documents.json"), hashes=hashes, offsets=offsets,
                        tokens=n,targets=n-len(offsets),edits=edits,affected=affected))
    raw = json.loads(out.read_text(encoding="utf8"))
    tok = tokenizer()
    n = 0
    with (CACHE/"train.utf8").open("rb") as f:
        for i, (doc,(key,ids)) in enumerate(zip(index,cached_ids(tag,index),strict=True)):
            if doc[0] != key:
                raise ValueError("Article order mismatch")
            if i % 251 == 0:
                text, _ = transform(article_text(f,doc),arm,key,seed,epoch)
                if ids.tolist() != tok.encode(text,add_special_tokens=False).ids:
                    raise ValueError("Transformed shard mismatch")
            n += len(ids)
    if n != raw["tokens"]:
        raise ValueError("Incorrect token count")
    stats = {k:v for k,v in raw.items() if k not in ("hashes","offsets")}
    stats.update(sha256=digest(out),arm=arm,seed=seed,epoch=epoch,article_count=len(index))
    atomic(DATA / f"{tag}.json",stats)
    return stats


if __name__ == "__main__":
    import argparse
    cli = argparse.ArgumentParser()
    cli.add_argument("--cache-view",required=True,choices=["swapped","syntax"])
    cli.add_argument("--seed",type=int,default=11)
    cli.add_argument("--epoch",type=int,default=0)
    cli.add_argument("--workers",type=int,default=4)
    args = cli.parse_args()
    os.environ["RAYON_NUM_THREADS"]="1"
    print(cache_view(args.cache_view,args.seed,args.epoch,args.workers))
