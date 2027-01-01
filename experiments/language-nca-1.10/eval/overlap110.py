"""Audit full report and contiguous fact overlap without training or scoring a model."""
import hashlib
import json

from lnca.io import ROOT, digest, write
from lnca.planner import EDGES
from lnca.tokens import GROUPS, VALUES
from reports110 import NAMES, TOKEN, stream

SEEDS = (11, 23, 47)
VARIANTS = ('first', 'second', 'both', 'neither', 'blocked')
PANEL = ROOT / 'challenge110/panel.json'
ALIASES = {word.casefold(): '<person>' for word in NAMES}
ALIASES.update({word.casefold(): '<value>' for word in VALUES})
ALIASES['an'] = 'a'


def normalize(words):
    return tuple(ALIASES.get(w, w) for w in map(str.casefold, words) if w.isalnum())


def panel_templates(rows):
    """Bind the panel slots to known words so both sides pass through the same tokenizer."""
    reports, facts = {}, {}
    for row in rows:
        key = row['id']
        v = NAMES[1] if row['a'] in EDGES else GROUPS[row['a']][0]
        w = NAMES[3] if row['b'] in EDGES else GROUPS[row['b']][0]
        slots = dict(p=NAMES[0], q=NAMES[2], v=v, w=w, article_a='a', article_b='a')
        for name in (*VARIANTS, 'fact_a', 'fact_b'):
            target = reports if name in VARIANTS else facts
            target[key, name] = normalize(TOKEN.findall(row[name].format(**slots)))
    if len(reports) != len(rows) * len(VARIANTS):
        raise ValueError('Repeated panel ID')
    return reports, facts


def replay(seed, reports, facts):
    fit = json.loads((ROOT / f'results/fit-writer110-{seed}.json').read_bytes())
    count = fit['reports']
    if fit['seed'] != seed or count < 1:
        raise ValueError(f'Invalid fit metadata for seed {seed}')

    whole, pending = set(), set(facts)
    checksum = hashlib.sha256()
    claims = 0
    for words, labels in stream(seed, count):
        checksum.update((' '.join(words) + '\n').encode())
        claims += len(labels)
        tokens = normalize(words)
        if tokens in reports:
            whole.add(tokens)
        if pending:
            # Stop testing a fragment once it has a witness in this stream.
            pending = {f for f in pending if not contains(tokens, f)}

    # The final report can supply two claims when just one more example was needed.
    if not claims - len(labels) < fit['batch'] * fit['steps'] <= claims:
        raise ValueError(f'Replay missed the training boundary for seed {seed}')
    meta = dict(training_reports=count, stream_sha256=checksum.hexdigest())
    return meta, whole, facts - pending


def contains(tokens, fragment):
    n = len(fragment)
    return any(tokens[i:i+n] == fragment for i in range(len(tokens) - n + 1))


def summarize(ids, reports, facts, whole, seen):
    matches = [dict(id=key, variant=name) for (key, name), seq in reports.items() if seq in whole]
    missing = {name: [key for key in ids if facts[key, name] not in seen]
               for name in ('fact_a', 'fact_b')}
    return dict(full_report_overlap=len(matches), full_matches=matches,
                fact_fragments_seen=sum(seq in seen for seq in facts.values()),
                distinct_fact_templates_seen=len(seen),
                sets_with_both_facts_seen=len(ids) - len(set().union(*missing.values())),
                missing_fact_ids=missing)


def main():
    rows = json.loads(PANEL.read_bytes())
    ids = [row['id'] for row in rows]
    reports, facts = panel_templates(rows)
    templates, fragments = set(reports.values()), set(facts.values())
    per_seed, whole, seen = {}, set(), set()
    for seed in SEEDS:
        meta, found, covered = replay(seed, templates, fragments)
        per_seed[str(seed)] = {**meta, **summarize(ids, reports, facts, found, covered)}
        whole.update(found)
        seen.update(covered)
    union = summarize(ids, reports, facts, whole, seen)
    matched = {row['id'] for row in union['full_matches']}
    result = dict(panel_sha256=digest(PANEL), sets=len(ids), reports=len(reports),
                  distinct_report_templates=len(templates), fact_fragments=len(facts),
                  distinct_fact_templates=len(fragments), per_seed=per_seed, union=union,
                  clean_ids=[key for key in ids if key not in matched])
    write(ROOT / 'results/overlap110.json', result)
    print('Full report matches:', union['full_report_overlap'], '/', len(reports))
    print('Fact fragments seen:', union['fact_fragments_seen'], '/', len(facts))
    print('Clean sets:', len(result['clean_ids']), '/', len(ids))


if __name__ == '__main__':
    main()
