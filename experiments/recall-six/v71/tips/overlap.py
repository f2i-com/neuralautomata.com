"""Count full writer-input overlaps and any complete issue or question phrase.
This repeats the prior advice study. This scan does not
exclude rows or modify the challenge. No private training text is saved.
"""
from pathlib import Path
from collections import Counter
import json, re, sys, time
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'v64/eval'))
from overlap import rows, normal, compute, exact, digest, tokenizer

def run(base,out):
    frozen=json.loads((out/'freeze.json').read_text())
    assert digest(out/'inputs.jsonl')==frozen['prompts']
    assert digest(out/'cases.jsonl')==frozen['challenge']
    tok=tokenizer()
    prepared=list(rows(out/'inputs.jsonl'))
    probes=[item['ids'] for item in prepared]
    assert len(probes)==288
    literal={compute(tok,x)[0][1] for x in probes}
    complete={exact(x) for x in probes}
    shortest=min(map(len,probes))
    cases=list(rows(out/'cases.jsonl'))
    questions={normal(r['question'])[0] for r in cases}
    statements={normal(r['gold']['issue'])[0] for r in cases}
    assert len(statements)==48 and len(questions)==24 and not statements&questions
    pattern=re.compile(r'\b(?:'+'|'.join(map(re.escape,sorted(statements|questions)))+r')\b')
    # Keep role markers during decoding. Discarding them can concatenate
    # two turns into one word where the first turn has no punctuation.
    def phrases(ids):
        text=normal(tok.decode(ids,skip_special_tokens=False))[0]
        return set(pattern.findall(text))
    by={(r['group'],r['side'],r['gap']):r for r in cases}
    for p in prepared:
        case=by[p['group'],p['side'],p['gap']]
        found=phrases(p['ids'])
        assert normal(case['question'])[0] in found
        assert (normal(case['gold']['issue'])[0] in found)==(p['visible'] or p['sent'])
    summary=dict(challenge=frozen['challenge'],prompts=frozen['prompts'],script=digest(Path(__file__)),
                 distinctExact=len(complete),distinctNormalized=len(literal),questions=len(questions),
                 statements=len(statements),training={})
    start=time.monotonic()
    for v in range(65,72):
        train=out.parent/'data/train.jsonl' if v==71 else base/f'recall{v}-work/data/train.jsonl'
        matches=Counter()
        full=set();normalized=set()
        n=0
        for x,y,group in rows(train):
            n+=1
            if len(x)>=shortest:
                key=exact(x)
                if key in complete:full.add(key)
            if not group.startswith('prose.'):
                key=compute(tok,x)[0][1]
                if key in literal:normalized.add(key)
            for match in phrases(x+y):matches[match]+=1
        result=dict(sha256=digest(train),rows=n,exactInputs=len(full),normalizedDialogueInputs=len(normalized),
                    statementsFound=len(statements&matches.keys()),questionsFound=len(questions&matches.keys()),
                    withStatement=[r['group']+'.'+str(r['side']) for r in cases if r['gap']=='near' and normal(r['gold']['issue'])[0] in matches],
                    withQuestion=[r['group'] for r in cases if r['gap']=='near' and r['side']==0 and normal(r['question'])[0] in matches])
        summary['training'][v]=result
        print(v,n,len(full),len(normalized),result['statementsFound'],result['questionsFound'],round(time.monotonic()-start,1),flush=True)
    (out/'overlap.json').write_text(json.dumps(summary,indent=2)+'\n',encoding='utf8',newline='\n')
if __name__=='__main__':run(Path(sys.argv[1]),Path(sys.argv[2]))
