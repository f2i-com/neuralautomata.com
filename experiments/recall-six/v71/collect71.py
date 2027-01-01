"""Recover additional complete conversations and grounded reading examples locally."""
from guard import *
sys.path.insert(0,str(ROOT.parent/'v69'))
import collect,corpus
def parse(text,answer):
    if '[USER]' not in text:return
    user=text.partition('[USER]')[2]
    messages=[s.strip() for s in re.split(r'\[(?:USER|ASST)\]',user)]
    answer=answer.removesuffix('[EOS]').strip()
    if len(messages)%2!=1 or not answer or not all(messages):return
    return list(zip(messages[:-1:2],messages[1:-1:2]))[-12:],messages[-1],answer

def items(root,sources):
    for p in sorted(root.glob('*.jsonl')):
        if p.stem.startswith(('raw','test','valid','conv_eval','general_qa_eval')):continue
        sources[p.name]=digest(p)
        for r in stream(p):
            if r.get('split')!='train' or r.get('category')!='chat':continue
            z=parse(r.get('prompt',''),r.get('reply_raw') or r.get('target',''))
            if z:yield 'extra.'+p.stem,z
    v=json.loads((root/'tokenizer_v4.json').read_text(encoding='utf8'))['vocab']
    sources['tokenizer_v4.json']=digest(root/'tokenizer_v4.json')
    for tag in ('conv','rc'):
        name=root/'pretrain_shards'/(tag+'_pairs')
        for ext in ['.bin','.idx.npy']:sources[name.name+ext]=digest(name.with_suffix(ext))
        ix=np.load(name.with_suffix('.idx.npy'),allow_pickle=False)
        data=np.memmap(name.with_suffix('.bin'),dtype='<u2',mode='r')
        assert ix[-1].sum()==len(data)
        for i,k,n in ix:
            if data[i+k+n-1]!=2:continue
            x=data[i:i+k].tolist()
            ans=''.join(map(v.__getitem__,data[i+k:i+k+n-1].tolist())).strip()
            if 4 not in x:continue
            if tag=='conv':
                z=parse(''.join(map(v.__getitem__,x[x.index(4):])),ans)
                if z:yield 'extra.conv',z
            elif 6 in x and x.index(6)<x.index(4):
                evidence=''.join(map(v.__getitem__,x[x.index(6)+1:x.index(4)])).strip()
                q=''.join(map(v.__getitem__,x[x.index(4)+1:])).strip()
                if not q.endswith('?') or not 30<=len(evidence)<=490 or ans not in evidence:continue
                yield 'extra.read',([],f'Earlier: {evidence}\n{q}',ans)
def main(base,out):
    g=Guard(base,out)
    for x,y,name in stream(base/'recall70-work/data/train.jsonl'):
        if name.startswith('prose.'):break
        g.used.add(sha(x))
    counts=collections.Counter();tokens=collections.Counter();seen=collections.Counter();a=collections.Counter()
    sources={}
    with (out/'extra.jsonl').open('x',encoding='utf8',newline='\n') as f:
        for i,(label,(history,q,ans)) in enumerate(items(base/'diffusion-chat/data',sources)):
            if i%100000==0:print(i,sum(counts.values()),sum(tokens.values()),flush=True)
            if not 2<=len(q)<=560 or not 5<=len(ans)<=385 or ans[-1] not in '.?!…' or ans.count('?')>1:continue
            if '[EOS]' in q or not re.search('[a-zA-Z]',q):continue
            text=' '.join([s for row in history[-6:] for s in row]+[q,ans])
            if len(text)>3800 or re.search(r'[\[\]<>]|(\b\w+\b[!., ]+)\1{3,}',text,re.I):continue
            if len(re.findall('[a-zA-Z]',ans))<.53*len(ans):continue
            key=normalized(q.split('\n')[-1]);target=normalized(ans)
            if not key or not target or key in g.words or seen[key]>=2 or a[target]>=3:continue
            if corpus.banned(text) or collect.EXTRA.search(text):continue
            z=encode((history,q,ans))
            if not z or min(z[0])<1 or not g.accept(*z,local=True):continue
            x,y=z
            if any(s in g.block for s in grams(raw(x+y))):continue
            counts[label]+=1;tokens[label]+=len(x)+len(y)
            a[target]+=1;seen[key]+=1
            f.write(json.dumps((x,y,label),separators=(',',':'))+'\n')
    dump(out/'extra.json',dict(counts=counts,tokens=tokens,files=sources,sha256=digest(out/'extra.jsonl'),script=digest(ROOT/'collect71.py')))
    print('complete',sum(counts.values()),sum(tokens.values()))
if __name__=='__main__':main(*map(Path,sys.argv[1:]))
