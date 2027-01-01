"""Separate unused passages, bound the books sample and protect the chat tests."""
from guard import *
import struct,time
def excluded(base,g):
    parent=base/'recall70-work/data'
    spec=json.loads((parent/'data.json').read_text())['source']
    assert digest(parent/'index.npy')==spec['index'] and digest(parent/'tokens.u16')==spec['tokens']
    tokens=np.memmap(parent/'tokens.u16',dtype='<u2',mode='r')
    index=np.load(parent/'index.npy',allow_pickle=False)
    seen={tokens[int(i):int(i)+12].tobytes() for i in index[index[:,3]==5,0]}
    assert len(seen)==1517596
    for version in range(65,70):
        for x,y,label in stream(base/f'recall{version}-work/data/train.jsonl'):
            if len(x+y)>=12:seen.add(raw((x+y)[:12]))
    return seen

def prepare(base,out,tag):
    g=Guard(base,out)
    seen=excluded(base,g)
    stats=collections.Counter();reject=collections.Counter()
    source={}
    if tag=='tail':
        p=base/'recall70-work/filtered.bin'
        assert digest(p)=='526cd843bd0959f7c97d752c9acf0369f322ce6f4c2c6e4fe8a748f4f9e6f35e'
        files=[p]
    else:
        assert tag=='books'
        p=out/'books'
        assert json.loads((p/'complete.json').read_text())['script']==digest(ROOT/'books.py')
        files=sorted(p.glob('*.part'))
        assert len(files)==12
        random.Random(SEED+7).shuffle(files)
        # No book passage can reuse an eligible new FineWeb or Cosmo prefix.
        with (out/'tail.bin').open('rb') as f:
            data=f.read()
        pos=0
        while pos<len(data):
            n=data[pos+1]
            seen.add(data[pos+6:pos+30]);pos+=6+2*n
        del data
    with (out/(tag+'.bin')).open('xb') as f:
        for i,file in enumerate(files):
            data=file.read_bytes()
            source[file.name]=hashlib.sha256(data).hexdigest()
            pos=0
            while pos<len(data):
                if tag=='tail':
                    code,n,doc=struct.unpack_from('<BBI',data,pos);pos+=6
                else:
                    doc,n=struct.unpack_from('<IB',data,pos);pos+=5
                    code=2
                part=data[pos:pos+2*n];pos+=2*n
                assert len(part)==2*n
                prefix=part[:24]
                if prefix in seen:reject['priorOrDuplicate']+=1;continue
                if hashlib.sha256(prefix).digest() in g.used or hashlib.sha256(part[24:]).digest() in g.answers or any(s in g.block for s in grams(part)):
                    reject['held']+=1;continue
                seen.add(prefix)
                f.write(struct.pack('<BBI',code,n,doc)+part)
                stats[('cosmo','fineweb','pg19')[code]]+=n
            print(tag,i,stats,reject,flush=True)
    dump(out/(tag+'-report.json'),dict(tokens=stats,rejected=reject,source=source,sha256=digest(out/(tag+'.bin')),script=digest(ROOT/'dedup.py')))
if __name__=='__main__':prepare(Path(sys.argv[1]),Path(sys.argv[2]),sys.argv[3])
