"""Make a deterministic, document-preserving passage pool without held spans."""
from guard import *
from pathlib import Path
import time,struct
def build(base,out):
    g=Guard(base,out)
    # Skip any exact 13-token span seen in a protected held input or answer.
    for file in g.sources:
        for item in stream(file):
            if item.get('question'):
                g.block.update(grams(raw(g.tokenizer.encode(item['question']).ids)))
    pool=out/'passages'
    stats=collections.Counter()
    files=sorted(pool.glob('*.part'))
    assert len(files)==json.loads((pool/'complete.json').read_text())['parts']
    random.Random(SEED+1).shuffle(files)
    seen=set()
    start=time.monotonic()
    counts=collections.Counter()
    with (out/'filtered.bin').open('xb') as f:
        for idx,path in enumerate(files):
            data=path.read_bytes()
            pos=0
            src=path.stem.split('-')[0]
            code=int(src=='fineweb')
            while pos<len(data):
                doc,n=struct.unpack_from('<IB',data,pos)
                s=data[pos+5:pos+5+2*n];pos+=5+2*n
                assert len(s)==2*n
                prefix=hashlib.sha256(s[:24]).digest()
                if prefix in g.used or prefix in seen or hashlib.sha256(s[24:]).digest() in g.answers:
                    counts['duplicateOrHeld']+=1;continue
                if any(s[j:j+26] in g.block for j in range(0,len(s)-25,2)):
                    counts['overlap']+=1;continue
                seen.add(prefix)
                f.write(struct.pack('<BBI',code,n,doc)+s)
                stats[src]+=n
            if idx%50==0:print(idx,len(files),stats,counts,round(time.monotonic()-start,2),flush=True)
    dump(out/'filtered.json',dict(pool=stats,rejected=counts,sha256=digest(out/'filtered.bin'),generator=digest(ROOT/'dedup.py')))
    print('Eligible',stats,counts)
if __name__=='__main__':build(Path(sys.argv[1]),Path(sys.argv[2]))
