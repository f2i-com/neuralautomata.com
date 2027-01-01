"""Check the frozen assets and compare the Python and browser inference paths."""
import json
import math
import subprocess
import unittest

from evaluate import PANELS, ROOT, check, digest, script
from dialogue import Reader, Session
from export import build
from viewer.pack import OUTPUT, render
from chain_evaluate import cases

TOLERANCE = 1e-5
FIELDS = ("act", "source", "person", "relation", "value", "split", "turn",
          "inherited", "fromTurn","anchor","recipient","targetField","destinationField","status","evidence","linkTurn","pairNames")
EXAMPLES = [
    ("Cato: Jules likes blue and so does Saskia, at least for the uniforms.",
     "What colour does Saskia like?"),
    ("Ana: Léa lives in Darwin.\nTom: So does Niko.", "Where does Niko live?"),
    ("Ana: Léa lives in Darwin.\nTom: So does Niko.\nTom: Actually, Niko lives in Perth.",
     "Where does Niko live?"),
    ("Ken: Vera works as a baker and helps Rosa, and so does Inez.", "Who helps Rosa?"),
    ("Ken: Vera works as a baker and helps Rosa, and so does Inez.",
     "What does Inez do for work?"),
    ("Niko: Marta is a teacher and so am I.", "What does Niko do for work?"),
    ("Elio: Lin and Rosa both live in Darwin and work as nurses.",
     "What does Rosa do for work?"),
    ("Ana: Omar is helped by Jules and so is Saskia.", "Who helps Saskia?"),
    ("Cato: Jules likes blue and so does Saskia.\nCato: Jules likes green.",
     "What colour does Saskia like?"),
    ("Cato: Jules might live in Perth.\nMaya: So does Saskia.", "Where does Saskia live?"),
    ("Cato: Jules doesn't like blue.\nMaya: So does Saskia.", "What colour does Saskia like?"),
    ("Cato: Jules likes blue.\nMaya: Nice!\nTom: So does Saskia.",
     "What colour does Saskia like?"),
    ("Cato: Jules likes blue.\nMaya: Nice!\nMaya: Thanks!\nTom: So does Saskia.",
     "What colour does Saskia like?"),
    ("Mila: Davi is the one Maël follows.", "Who does Maël follow?"),
    ("Mila: Eoin is followed by Cécile, with Akio following her.", "Who does Akio follow?"),
    ("Mila: Baran lives in Hobart, where he works as a baker.", "What's Baran's job?"),
    ("Cato: Jules likes blue.", "I take that back."),
]


def fixtures(panels=None):
    """Replay earlier questions only where they belong to the historical dialogue."""
    for path in PANELS if panels is None else panels:
        messages = []
        for kind, record in script(path):
            if kind == "start":
                messages = []
            elif kind == "report":
                messages.append(record[1])
            elif kind == "ask":
                question = record[1]
                yield "\n".join(messages), question
                # Scoring probes in the new panels must never supply context.
                if path.startswith("previous/previous/previous/"):
                    messages.append(question)
            else:
                raise ValueError(f"Unexpected script event {kind!r} in {path}")
    yield from EXAMPLES
    start="Gwen: Mara trusts Ivo and follows Zita.\n"
    compare="Sanjay: Orla follows the same person as Mara."
    lookup="Who does Orla follow?"
    for text,question in [
        (start+compare,lookup),
        (compare,lookup),
        (start+"Tim: Mara follows Ivo.\n"+compare,lookup),
        (start+"Tim: Mara follows Ivo.\nTim: I take that back.\n"+compare,lookup),
        (start+"Tim: Mara follows Zita.\n"+compare,lookup),
        (start+compare+"\nGwen: Mara follows Ivo.",lookup),
        (start+compare+"\nJules: Téo trusts whoever Orla follows.","Who does Téo trust?"),
        (start+"Tim: Orla follows the person followed by Mara.",lookup),
        (start+"Tia: I heard Orla follows the same person as Mara.",lookup),
        (start+"Tom: Orla and Téo follow the same person as Mara.","Who follows Zita?"),
        (start+"Tim: Orla follows the same person as Mara, so does Harry.","Who does Harry follow?"),
        (start+"Tim: Who does Orla follow?\nKen: Same job as Mara.",lookup),
        (start+"Tim: Who does Orla follow?\nKen: The same person as Mara.",lookup),
        (start+"Mia: I follow the same person as Mara.","Who does Mia follow?"),
        ("Ken: Jules likes blue and lives in Perth.\nMai: Same city for Saskia.","Where does Saskia live?"),
        ("Anu: Zoë lives in Darwin.\nKit: Xena lives in the same city as Zoë.","Where does Xena live?"),
    ]:
        yield text,question
    link="Nell: Rafi and Edda follow the same person."
    fact="Uma: Rafi follows Anouk."
    alt="Tom: Rafi follows Zita."
    for turns in [
        [link],[link,fact],[fact,link],[link,"Uma: Edda follows Anouk."],
        [link,"Nell: I take that back.",fact],[link, "Nell: I withdraw my claim that Edda and Rafi follow the same person.",fact],
        [link, "Kai: Edda and Zoë follow the same person.",fact],
        [fact,alt,link],[fact,alt,link,"Tom: I take that back."],[fact,alt,link,"Tom: I retract my claim that Rafi follows Zita."],
        [fact,"Tom: Edda follows Zita.",link],[fact,"Tom: Edda follows Anouk.",link],
        ["Nell: No evidence Rafi and Edda follow the same person.",fact],
        [link,"Uma: I heard Rafi follows Anouk."],[link,"Uma: I have Rafi down as following Anouk."],
        [link,"Uma: I read in the paper that Rafi follows Anouk."],
        ["Uma: Rafi follows Anouk and Rafi and Edda follow the same person."],
        ["Nell: Rafi and Edda follow the same person and live in the same city.",fact],
        [link,"Uma: Maybe Rafi follows Anouk."],[fact,"Tom: Edda and Rafi might follow the same person."],
        [link,"Nell: Edda and Rafi follow the same person.",fact],
        [link,"Kai: Edda and Zoë follow the same person.","Leo: Zoë and Rafi follow the same person.",fact],
    ]:
        yield '\n'.join(turns),'Who does Edda follow?'
    for folder in ['chainblind','replication']:
        for x in cases(folder):
            yield '\n'.join(x['facts']),x['question']
    for target in ['Vera','Otis']:
        text=f"Mia: Lance trusts Alice.\nMia: Alice trusts {target}.\nJin: Orla trusts whoever Alice trusts."
        for query in ['Who does the person Lance trusts trust?', 'Who does Orla trust?',
                      'Lance -> trusts -> trusts?', 'Who does the person trusted by Lance trust?',
                      'Who does the person Lance trusts help?', 'Lance -> lives -> trusts?',
                      'Lance → trusts → trusts → trusts → trusts → trusts → trusts → trusts?']:
            yield text,query
    yield 'Mia: Lance trusts Alice.\nNell: Lance trusts Vera.','Who does the person Lance trusts trust?'
    yield 'Mia: Lance trusts Alice.\nNell: Alice trusts Lance.','Lance → trusts → trusts → trusts → trusts → trusts → trusts?'


JS = r"""
global.window = global;
require("./viewer/engine.js");
const {tests, fields} = JSON.parse(require("fs").readFileSync(0, "utf8"));
const rows = tests.map(([text, question]) => {
  const r = Recall111.run(text, question);
  const lines = r.lines.map(l => [
    fields.map(key => l[key]), Boolean(l.error), l.pointer, l.scopeScore
  ]);
  return [lines, r.error ? null : r.answer, r.scores.map(s => [s.value, s.prob]), r.pendingLinks,r.hops||[],r.path||null];
});
process.stdout.write(JSON.stringify(rows));
"""


def difference(expected, actual, key, context):
    if expected is None:
        assert actual is None, (key, expected, actual, context)
        return 0.0
    assert actual is not None, (key, expected, actual, context)
    error = abs(float(expected) - actual)
    assert math.isfinite(error) and error < TOLERANCE, (key, expected, actual, context)
    return error


def parity(panels=None):
    tests = list(fixtures(panels))
    payload = json.dumps({"tests": tests, "fields": FIELDS}).encode("utf8")
    response = subprocess.run(["node", "-e", JS], input=payload, stdout=subprocess.PIPE,
                              cwd=ROOT, check=True)
    results = json.loads(response.stdout)
    assert len(results) == len(tests)
    base = Session(Reader(1))
    max_answer = max_pointer = max_scope = 0.0
    clauses = projected = scoped = inherited = rejected = 0
    hop_count=0
    max_hop=0.
    for (text, question), (lines, answer, scores, pending, hops, path) in zip(tests, results):
        context = (text, question)
        g = base.copy()
        parsed = g.feed(text)
        links=[{k:v for k,v in q.items() if k!='undo'} for q in g.pending_links]
        assert links==pending,(context,links,pending)
        assert len(parsed) == len(lines), (context, len(parsed), len(lines))
        for i, (line, (values, failed, pointer, scope)) in enumerate(zip(parsed, lines)):
            expected = [line.get(k) for k in FIELDS]
            assert expected == values, (context, i, expected, values)
            assert bool(line["error"]) == failed, (context, i, line["error"], failed)
            max_pointer = max(max_pointer, difference(line["pointer"], pointer, "pointer", context))
            max_scope = max(max_scope, difference(line["scopeScore"], scope, "scopeScore", context))
            projected += pointer is not None
            scoped += scope is not None
            inherited += bool(line["inherited"])
            clauses += 1

        info = g.parse(question)
        if info["error"] or info["act"] != "ask":
            assert answer is None and not scores, (context, answer, scores)
            rejected += 1
            continue
        expected, probs = g.ask(question)
        assert expected == answer, (context, expected, answer)
        assert info.get('path')==path,(context,info,path)
        assert len(g.last_hops)==len(hops),(context,g.last_hops,hops)
        for a,b in zip(g.last_hops,hops):
            hop_count+=1
            for k in ['person','relation','answer','raw','action','decision','reason']:
                assert a[k]==b[k],(context,a,b)
            for k in ['score','controlScore']:
                max_hop=max(max_hop,difference(a[k],b[k],k,context))
        labels = g.people if info["inverse"] else g.labels
        observed = dict(scores)
        assert len(labels) == len(probs) == len(scores) == len(observed), context
        assert set(labels) == set(observed), (context, labels, scores)
        for name, prob in zip(labels, probs):
            max_answer = max(max_answer, difference(prob, observed[name], name, context))

    summary = dict(prompts=len(tests), clauses=clauses, projected=projected, scoped=scoped,
                   inherited=inherited, rejected=rejected, hops=hop_count, max_hop_error=max_hop,max_answer_error=max_answer,
                   max_pointer_error=max_pointer, max_scope_error=max_scope)
    print(summary, flush=True)
    return summary


def main():
    check()
    assert build() == (ROOT / "viewer/engine.js").read_bytes(), "Rebuild the browser engine"
    assert render() == OUTPUT.read_bytes(), "Rebuild the offline lab"
    suite = unittest.defaultTestLoader.loadTestsFromNames(["test_recall","test_paths"])
    assert suite.countTestCases(), "No unit tests discovered"
    result = unittest.TextTestRunner().run(suite)
    assert result.wasSuccessful()
    summary=parity()
    manifest = ROOT / "SHA256SUMS"
    if manifest.is_file():
        rows = manifest.read_text(encoding="utf8").splitlines()
        for line in rows:
            checksum, name = line.split("  ", 1)
            assert digest(ROOT / name) == checksum, name
        print("Verified checksums", len(rows))


if __name__ == "__main__":
    main()
