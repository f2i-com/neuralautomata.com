"""Generate 10–30-turn reference conversations. Train on visible causal suffixes."""
from guard import *
from lessons71 import dialogue,ALL
from functools import lru_cache
def run(base,out):
    g=Guard(base,out)
    norm=lru_cache(125000)(normalized)
    paths=[out/'rehearsal.jsonl',out/'extra.jsonl']
    for p in paths:
        for x,y,_ in stream(p):g.used.add(sha(x))
    counts=collections.Counter();lens=collections.Counter();cues=collections.Counter()
    context=collections.Counter();rejected=collections.Counter()
    tokens=rows=0
    r=random.Random(SEED+83)
    # Iterate all lengths equally. Keep only new model inputs and complete answers.
    # Previous turns contain the natural transcript, never earlier prompts or cues.
    with (out/'long.jsonl').open('x',encoding='utf8',newline='\n') as outdata:
        for i in range(37800):
            n=10+i%21
            for _ in range(2000):
                sequence=dialogue(r,n)
                if not any(norm(q) in g.words for q,_,_,_ in sequence):break
            else:raise RuntimeError('No holdout-safe conversation')
            lens[n]+=1
            history=[]
            for j,(q,answer,label,cue) in enumerate(sequence):
                effective=(cue+'\n' if cue else '')+q
                z=encode((history,effective,answer))
                history.append((q,answer))
                if z is None or min(z[0])<1:rejected['length']+=1;continue
                x,y=z
                key=sha(x)
                if key in g.used:rejected['duplicate']+=1;continue
                if sha(y) in g.answers or any(s in g.block for s in grams(raw(y))):rejected['heldAnswer']+=1;continue
                g.used.add(key);counts[label]+=1
                context[x.count(1)-1]+=1
                kind=cue.split('\n')[-1].split(':')[0] if cue else 'none'
                cues[kind]+=1
                outdata.write(json.dumps((x,y,'v71.'+label),separators=(',',':'))+'\n')
                rows+=1;tokens+=len(x)+len(y)
            if i%5000==0:print(i,rows,tokens,flush=True)
    dump(out/'long.json',dict(lengths=lens,episodes=sum(lens.values()),rows=rows,tokens=tokens,scenes=len(ALL),
         visiblePriorExchanges=context,groups=counts,cues=cues,skipped=rejected,sha256=digest(out/'long.jsonl'),
         script=digest(ROOT/'sustain.py'),lessons=digest(ROOT/'lessons71.py'),hold=HOLD))
    print('Dialogues',sum(lens.values()),'targets',rows,'tokens',tokens)
if __name__=='__main__':run(*map(Path,sys.argv[1:]))
