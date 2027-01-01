"""Collect bounded passages of speech and narrative from local PG-19 train shards only."""
from pathlib import Path
import os, re, sys, hashlib, json, multiprocessing as mp, struct, time
import numpy as np
from tokenizers import Tokenizer
os.environ['TOKENIZERS_PARALLELISM']='false'
ROOT=Path(__file__).resolve().parent
def sha(path):
    with path.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def init(patterns):
    global ban,tok
    tok=Tokenizer.from_file(str(ROOT.parents[1]/'recall-chat/tokenizer.json'))
    tok.encode_special_tokens=True
    ban=[re.compile(p,f) for p,f in patterns]
NO=re.compile(r'[\[\]{}@#$%*|=<>_\\]|www\.|\.com\b|\d{3}|(?:\S\s+){6}|\b(?:gutenberg|chapter|copyright|license|editor|footnote|archive|[ivxlc]{3,}|thee|thou|hast|hath|thy|doth|thine|slav\w*|savage\w*|negro\w*|racial|sword|blood|empire|lord|pistol|shot|shoot|wound|battle|army|soldier|church|bible|sin|heaven|hell|god|devil|pray|soul|handbook)\b',re.I)
SPEECH=re.compile(r"[?\"“”]|\b(?:I'm|don't|you're|wasn't|I've|we'll|you're|can't|didn't|it's|couldn't|isn't|won't|there's|what's|that's|said|asked|replied|answered)\b",re.I)
def job(args):
    import pyarrow.parquet as pq
    shard,name,expected,dest=args
    assert sha(name)==expected and name.name.startswith('train-')
    start=time.monotonic()
    counted=length=doc=0
    with (dest/f'{shard:02}.part').open('xb') as out:
        for batch in pq.ParquetFile(name).iter_batches(8,columns=['text'],use_threads=False):
            texts=[];keys=[]
            for text in batch.column(0).to_pylist():
                doc+=1
                if len(text)<5000:continue
                # Draw bounded, non-overlapping pieces of one book. Exclude
                # header/end matter and prefer language with direct speech.
                text=re.sub(r'\s+',' ',text[1500:-1200]).replace('’',"'")
                pos=0
                while pos<len(text)-265:
                    cut=text.find(' ',pos+592)
                    if cut<0:cut=len(text)
                    s=text[pos:cut];pos=cut+1
                    if len(s)>650 or len(SPEECH.findall(s))<3 or NO.search(s):continue
                    if not 53<s.count(' ')<153 or len(re.findall('[a-zA-Z]',s))<.64*len(s):continue
                    if len(set(s.lower().split()))<40 or any(p.search(s) for p in ban):continue
                    texts.append(s);keys.append(shard*100000+doc)
            for i in range(0,len(texts),512):
                for key,e in zip(keys[i:i+512],tok.encode_batch(texts[i:i+512],add_special_tokens=False)):
                    x=e.ids
                    if len(x)<80 or min(x)<5 or max(x)>=4096:continue
                    splits=(len(x)+191)//192
                    for j in range(splits):
                        span=x[j*len(x)//splits:(j+1)*len(x)//splits]
                        out.write(struct.pack('<IB',key,len(span))+np.asarray(span,dtype='<u2').tobytes())
                        counted+=1;length+=len(span)
    info=dict(shard=shard,books=doc,rows=counted,tokens=length)
    print(shard,counted,length,round(time.monotonic()-start),flush=True)
    return info
def main(base,out):
    sys.path.insert(0,str(ROOT.parent/'v69'))
    import collect,corpus
    patterns=[(p.pattern,int(p.flags)) for p in (corpus.old.BAN,corpus.old.RESERVED,corpus.RESERVE,corpus.EXCLUDE,collect.EXTRA)]
    pinned=json.loads((base/'shards.json').read_text())
    shards=sorted((base/'raw').glob('train-*.parquet'))[:12]
    assert len(shards)==12
    out.mkdir(parents=True,exist_ok=False)
    with mp.get_context('spawn').Pool(12,init,(patterns,)) as pool:
        counts=pool.map(job,[(i,p,pinned[p.name],out) for i,p in enumerate(shards)])
    info=dict(files={p.name:pinned[p.name] for p in shards},parts=counts,tokens=sum(r['tokens'] for r in counts),script=sha(Path(__file__)))
    (out/'complete.json').write_text(json.dumps(info,indent=2)+'\n')
    print('Candidate tokens',info['tokens'])
if __name__=='__main__':main(*map(Path,sys.argv[1:]))
