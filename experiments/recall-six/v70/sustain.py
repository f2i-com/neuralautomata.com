"""Author short and long histories first. Count only encoded examples."""
from guard import *
def generate(base,out):
    from lessons70 import lesson,COUNTS
    g=Guard(base,out)
    for x,y,name in stream(out/'dialogue.jsonl'):
        g.used.add(sha(x))
    r=random.Random(SEED+3)
    counts=collections.Counter();details=0;turns=collections.Counter()
    with (out/'sustained.jsonl').open('x',encoding='utf8',newline='\n') as f:
        for kind,limit in COUNTS.items():
            for _ in range(12*limit):
                h,q,answer=lesson(r,kind)
                if normalized(q.split('\n')[-1]) in g.words:continue
                z=encode((h,q,answer))
                if not z or 0 in z[0] or z[0].count(1)<2:continue
                if not g.accept(*z):continue
                if 'Earlier: ' in q:details+=1
                turns[z[0].count(1)]+=1
                f.write(json.dumps((*z,'v70.'+kind),separators=(',',':'))+'\n')
                counts[kind]+=1
                if counts[kind]>=limit:break
            print(kind,counts[kind],limit,'with detail cues',details,flush=True)
    assert sum(counts.values())>=.8*sum(COUNTS.values())
    dump(out/'sustained.json',dict(groups=counts,turns=turns,details=details,generator=digest(ROOT/'sustain.py'),
        lessons=digest(ROOT/'lessons70.py'),sha256=digest(out/'sustained.jsonl')))
if __name__=='__main__':generate(Path(sys.argv[1]),Path(sys.argv[2]))
