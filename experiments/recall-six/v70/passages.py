"""Filter complete local source documents in parallel. Preserve sentences and document boundaries."""
from pathlib import Path
import os, sys, re, time, hashlib, json, random, multiprocessing as mp, argparse
import numpy as np
from tokenizers import Tokenizer
os.environ['TOKENIZERS_PARALLELISM']='false'
ROOT=Path(__file__).resolve().parent
SEED=700137
def sha(file):
    with file.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def init(root,out,patterns):
    global shards,vocab,ban,tokenizer,folder,offset
    folder=out
    vocab=json.loads((root/'tokenizer_v4.json').read_text(encoding='utf8'))['vocab']
    assert vocab[2]=='[EOS]'
    shards={s:np.memmap(root/'pretrain_shards'/('doc_'+s+'.bin'),mode='r',dtype='<u2') for s in ('cosmo','fineweb')}
    offset={s:np.load(out/(s+'.npy'),mmap_mode='r') for s in shards}
    ban=[re.compile(s,flags) for s,flags in patterns]
    tokenizer=Tokenizer.from_file(str(ROOT.parents[1]/'recall-chat/tokenizer.json'))
    tokenizer.encode_special_tokens=True
def chunks(job):
    src,lo,hi=job
    arr=shards[src];loc=offset[src]
    texts=[];docs=[]
    for j in range(lo,hi):
        ids=arr[int(loc[j]):int(loc[j+1])-1].tolist()
        raw=''.join(map(vocab.__getitem__,ids))
        raw=re.sub(r'\s+',' ',raw).strip()
        if len(raw)<200 or raw.count(' ')*13<len(raw):continue
        # Break at rejected sentences. Never stitch unrelated fragments together.
        group=[]
        for s in re.split(r'(?<=[.?!]) +',raw)+['']:
            if (11<=len(s)<=580 and s[-1] in '.?!' and s[0].isupper() and
                len(re.findall('[a-zA-Z]',s))>.62*len(s) and not any(p.search(s) for p in ban)):
                group.append(s)
                continue
            if group:
                block=' '.join(group)
                if len(block)>=190 and len(set(block.lower().split()))>=21:
                    texts.append(block);docs.append(j)
                group=[]
    # No stride, no repeated context and no loss across document boundaries.
    count=0;size=0
    dest=folder/(src+'-'+str(lo)+'.part')
    with dest.open('wb') as out:
        for i in range(0,len(texts),512):
            for doc,enc in zip(docs[i:i+512],tokenizer.encode_batch(texts[i:i+512],add_special_tokens=False)):
                x=enc.ids
                if not x or min(x)<5 or max(x)>=4096:continue
                if len(x)<68:continue
                n=(len(x)+191)//192
                for k in range(n):
                    row=x[k*len(x)//n:(k+1)*len(x)//n]
                    if len(row)<68:continue
                    out.write(doc.to_bytes(4,'little')+bytes([len(row)])+np.asarray(row,dtype='<u2').tobytes())
                    count+=1;size+=len(row)
    return src,lo,hi,count,size
def main(root,out,workers):
    # Load existing project filters once. Workers need only the regex patterns.
    sys.path.insert(0,str(ROOT.parent/'v69'))
    import collect,corpus
    patterns=[(p.pattern,int(p.flags)) for p in (corpus.old.BAN,corpus.old.RESERVED,corpus.RESERVE,corpus.EXCLUDE,collect.EXTRA)]
    t=time.monotonic()
    out.mkdir(exist_ok=False,parents=True)
    work=[];files={}
    for src in ['cosmo','fineweb']:
        path=root/'pretrain_shards'/('doc_'+src+'.bin')
        arr=np.memmap(path,dtype='<u2',mode='r')
        ends=np.flatnonzero(arr==2)+1
        assert int(ends[-1])==len(arr)
        np.save(out/(src+'.npy'),np.r_[0,ends])
        work+=[(src,i,min(i+1024,len(ends))) for i in range(0,len(ends),1024)]
        files[path.name]=sha(path)
    random.Random(SEED).shuffle(work)
    files['tokenizer_v4.json']=sha(root/'tokenizer_v4.json')
    stats={s:[0,0] for s in ('cosmo','fineweb')}
    with mp.get_context('spawn').Pool(workers,init,(root,out,patterns)) as pool:
        for idx,(src,lo,hi,n,size) in enumerate(pool.imap_unordered(chunks,work)):
            stats[src][0]+=n;stats[src][1]+=size
            if idx%30==0:print(idx+1,len(work),stats,round(time.monotonic()-t,1),flush=True)
    report=dict(script=sha(Path(__file__)),files=files,parts=len(work),stats=stats)
    (out/'complete.json').write_text(json.dumps(report,indent=2)+'\n')
    print(report)
if __name__=='__main__':
    p=argparse.ArgumentParser()
    for arg in ('root','out'):p.add_argument('--'+arg,type=Path,required=True)
    p.add_argument('--workers',type=int,default=12)
    main(**vars(p.parse_args()))
