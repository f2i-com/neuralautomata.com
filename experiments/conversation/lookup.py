"""A non-neural reference for the 20 canonical conditions only.

Use exactly the same prefix as the models. This lookup is deliberately kept
out of both players. It gives a ceiling for this structured task.
"""
import argparse
from pathlib import Path
from conversation import UNKNOWN, REF
from evaluate_topics import cases, GROUPS, PROBES, write


def answer(tokens):
    facts={}
    person=topic=value=None
    for token in tokens:
        if 12<=token<20:
            person=token
        elif token==REF:
            assert person is not None
        elif 80<=token<88:
            topic=token
        elif 20<=token<32 or 88<=token<140:
            value=token
        elif token==2:
            assert None not in (person,topic,value)
            facts[person,topic]=value
            value=None
    assert tokens[-1]==3
    return facts.get((person,topic),UNKNOWN)


def test():
    tests=cases()
    rows=[]
    for group in GROUPS:
        for probe in PROBES:
            name=group+'_'+probe
            prompts=tests[name][0].tolist()
            hits=sum(answer(z[:-3])==z[-3] for z in prompts)
            rows.append(dict(case=name,n=len(prompts),correct=hits,accuracy=hits/len(prompts)))
    print(sum(r['correct'] for r in rows),'correct of',sum(r['n'] for r in rows))
    return rows


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--out',type=Path,default=Path(__file__).parent)
    args=p.parse_args()
    args.out.mkdir(parents=True,exist_ok=True)
    write(args.out,'lookup.csv',test())
