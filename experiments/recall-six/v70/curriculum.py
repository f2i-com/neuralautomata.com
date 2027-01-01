"""Assemble exactly 250M non-padding tokens into restartable training batches."""
from guard import *
import shutil,struct
TOTAL=250_000_000
def build(base,out):
    dest=out/'data'
    dest.mkdir(exist_ok=False,parents=True)
    source={}
    for name in ('dialogue','sustained','filtered'):
        info=json.loads((out/(name+'.json')).read_text())
        src=out/(name+('.bin' if name=='filtered' else '.jsonl'))
        assert digest(src)==info['sha256']
        source[name]=info['sha256']
    assert digest(ROOT/'lessons70.py')==json.loads((out/'sustained.json').read_text())['lessons']
    assert digest(out/'eval/reserved.jsonl')==HOLD
    prior=base/'recall69-work/data'
    for name in ('dev','policy'):
        shutil.copyfile(prior/(name+'.jsonl'),dest/(name+'.jsonl'))
        source[name]=digest(dest/(name+'.jsonl'))
    # A token row consists of a context and a causal target. The binary view
    # stores the same token sequence for fast batching without JSON in RAM.
    index=np.empty((TOTAL//52,4),np.uint32)
    rng=random.Random(SEED+9)
    stats=collections.defaultdict(collections.Counter)
    total=0;n=0
    with (dest/'train.jsonl').open('wb',buffering=2**20) as log,(dest/'tokens.u16').open('wb',buffering=2**20) as binfile:
        def put(s,nx,name,multi,category):
            nonlocal total,n
            length=len(s)//2
            assert nx>0 and nx<length<=256
            stage=1 if category=='prose' else rng.choices([0,1,2],weights=[12,51,37] if category=='sustained' else [6,65,29])[0]
            key=['prose','old','chat','other','sustained'][0 if category=='prose' else 1 if name=='old' else 2 if name.startswith('local.') else 4 if category=='sustained' else 3]
            index[n]=[total,length,nx,stage*5+['prose','old','chat','other','sustained'].index(key)]
            binfile.write(s)
            vals=np.frombuffer(s,dtype='<u2').tolist()
            log.write((json.dumps((vals[:nx],vals[nx:],name),separators=(',',':'))+'\n').encode())
            stats[name].update(rows=1,tokens=length,supervised=length-nx,multi=multi)
            total+=length;n+=1
        for sourcefile in ['sustained','dialogue']:
            for x,y,name in stream(out/(sourcefile+'.jsonl')):
                put(raw(x+y),len(x),name,int(x.count(1)>1),sourcefile)
            print(sourcefile,n,total,flush=True)
        dialogue=total
        with (out/'filtered.bin').open('rb',buffering=2**20) as f:
            while total<TOTAL:
                hdr=f.read(6)
                if not hdr:raise ValueError('insufficient eligible passages')
                code,length,doc=struct.unpack('<BBI',hdr)
                content=f.read(length*2)
                assert len(content)==2*length
                rem=TOTAL-total
                if length<rem and rem-length<68:continue
                put(content[:2*rem],12,'prose.'+['cosmo','fineweb'][code],0,'prose')
                if n%250000==0:print(n,total,flush=True)
    assert total==TOTAL
    index=index[:n]
    np.save(dest/'index.npy',index)
    source['tokens']=digest(dest/'tokens.u16')
    source['index']=digest(dest/'index.npy')
    for file in ('guard.py','sustain.py','lessons70.py','passages.py','dedup.py'):source[file]=digest(ROOT/file)
    stage={}
    for i,label in enumerate(['sustained','mixed','conversation']):
        ix=index[index[:,3]//5==i]
        stage[label]=dict(rows=len(ix),tokens=int(ix[:,1].sum()),targets=int((ix[:,1]-ix[:,2]).sum()))
    summary=sum(stats.values(),collections.Counter())
    assert summary['tokens']==total and summary['supervised']==sum(r['targets'] for r in stage.values())
    report=dict(seed=SEED,stages=stage,source=source,dialogueTokens=dialogue,smoke=False,reserved=HOLD,
        generator=digest(ROOT/'curriculum.py'),train=dict(groups=stats,sha256=digest(dest/'train.jsonl'),**summary),
        dev=json.loads((prior/'data.json').read_text())['dev'])
    assert source['dev']==report['dev']['sha256']
    dump(dest/'data.json',report)
    print(summary,stage)
if __name__=='__main__':build(Path(sys.argv[1]),Path(sys.argv[2]))
