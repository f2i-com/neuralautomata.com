"""Assemble exactly 400M non-padding tokens into restartable training batches."""
from guard import *
import shutil,struct
TOTAL=400_000_000
def build(base,out):
    dest=out/'data'
    dest.mkdir(exist_ok=False,parents=True)
    source={}
    for name in ('rehearsal','extra','long','tail','books'):
        info=json.loads((out/(name+('-report.json' if name in ('tail','books') else '.json'))).read_text())
        src=out/(name+('.bin' if name in ('tail','books') else '.jsonl'))
        assert digest(src)==info['sha256']
        source[name]=info['sha256']
    assert digest(ROOT/'lessons71.py')==json.loads((out/'long.json').read_text())['lessons']
    assert digest(out/'eval/reserved.jsonl')==HOLD
    prior=base/'recall70-work/data'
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
            stage=1 if category=='prose' else rng.choices([0,1,2],weights=[7,77,16] if category=='long' else [5,62,33])[0]
            key=['prose','old','chat','other','sustained'][0 if category=='prose' else 1 if name=='old' else 2 if name.startswith(('local.','extra.')) else 4 if category=='long' else 3]
            index[n]=[total,length,nx,stage*5+['prose','old','chat','other','sustained'].index(key)]
            binfile.write(s)
            vals=np.frombuffer(s,dtype='<u2').tolist()
            log.write((json.dumps((vals[:nx],vals[nx:],name),separators=(',',':'))+'\n').encode())
            stats[name].update(rows=1,tokens=length,supervised=length-nx,multi=multi)
            total+=length;n+=1
        for sourcefile in ['long','extra','rehearsal']:
            for x,y,name in stream(out/(sourcefile+'.jsonl')):
                put(raw(x+y),len(x),name,int(x.count(1)>1),sourcefile)
            print(sourcefile,n,total,flush=True)
        dialogue=total
        for name in ('tail','books'):
            content=(out/(name+'.bin')).read_bytes()
            pos=0;starts=[]
            while pos<len(content):
                starts.append(pos)
                pos+=6+2*content[pos+1]
            assert pos==len(content)
            if name=='books':random.Random(SEED+77).shuffle(starts)
            for pos in starts:
                code,length,doc=struct.unpack_from('<BBI',content,pos)
                rem=TOTAL-total
                if length<rem and rem-length<68:continue
                block=content[pos+6:pos+6+2*min(rem,length)]
                assert min(rem,length)>=68
                put(block,12,'prose.'+['cosmo','fineweb','pg19'][code],0,'prose')
                if n%250000==0:print(name,n,total,flush=True)
                if total==TOTAL:break
            if name=='tail':assert total<TOTAL
            del content,starts
    assert total==TOTAL
    index=index[:n]
    np.save(dest/'index.npy',index)
    source['tokens']=digest(dest/'tokens.u16')
    source['index']=digest(dest/'index.npy')
    for file in ('guard.py','sustain.py','lessons71.py','books.py','dedup.py','collect71.py','../v70/lessons70.py','../v69/collect.py'):source[file]=digest(ROOT/file)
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
