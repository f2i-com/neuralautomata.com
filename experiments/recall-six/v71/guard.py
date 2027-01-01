"""Common pre-training exclusions for the unsupervised and dialogue feeds."""
from pathlib import Path
import itertools,sys,json,random,re,collections,hashlib
import numpy as np
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT.parent/'v66'))
from corpus import digest,normalized,tokenizer,encode,stream,sha,dump,old
SEED=710963
HOLD='c528a24954a91ef0bf472c3af15e12c5ade258d5f9e38c1c927e97dc28ee9dd0'
def raw(ids):
    return np.asarray(ids,dtype='<u2').tobytes()
def grams(s):
    return (s[j:j+26] for j in range(0,len(s)-25,2))
class Guard:
    def __init__(self,base,out):
        self.dev=base/'recall69-work/data/dev.jsonl'
        self.tokenizer=tokenizer()
        self.used=set()
        self.block=set()
        self.answers=set()
        self.words=set()
        test=out/'eval/reserved.jsonl'
        assert digest(test)==HOLD
        self.sources=[test]
        for d in ['recall68-work','recall69-work','recall70-work']:
            folder=base/d
            self.sources+=[folder/k for k in ('eval/reserved.jsonl','topics/challenge.jsonl','copy/challenge.jsonl')]
            for name in ('candidate','app'):self.sources+=sorted((folder/'eval/release').glob('*/'+name+'.jsonl'))
        self.sources.extend([base/'recall70-work/spans/challenge.jsonl',base/'recall70-work/tips/cases.jsonl'])
        for file in self.sources:
            for item in stream(file):
                if item.get('question'):
                    self.deny(item['question'])
                    self.block.update(grams(raw(self.tokenizer.encode(item['question']).ids)))
                for q,_ in item.get('history',[]):self.deny(q)
                if item.get('ids'):self.used.add(sha(item['ids']))
        def protect(x,y):
            self.used.add(sha(x));self.answers.add(sha(y))
            self.block.update(grams(raw(y)))
            self.block.update(grams(raw(x)))
        for name in ('conv_eval','valid','test','general_qa_eval'):
            for r in stream(base/'diffusion-chat/data'/(name+'.jsonl')):
                if not r.get('target'):continue
                item=old.decode(r)
                if item:
                    self.deny(item[1])
                    if name=='conv_eval':
                        z=encode(item)
                        if z:protect(*z)
        for path in (self.dev,base/'recall65-work/data/dev.jsonl'):
            for x,y,g in stream(path):
                self.used.add(sha(x))
                if g.startswith(('chat.','local.','prose.')):
                    protect(x,y)
                    if not g.startswith('prose.'):self.words.update(self.users(x))
        for f in (base/'recall69-work/language').glob('v69-*.jsonl'):
            self.used.update(bytes.fromhex(r['request']) for r in stream(f))
    def deny(self,q):
        self.words.add(normalized(q))
    def users(self,x):
        return [normalized(self.tokenizer.decode(x[j+1:x.index(2,j+1)]).split('\n')[-1]) for j,k in enumerate(x) if k==1]
    def accept(self,x,y,local=False):
        k=sha(x)
        if k in self.used or any(s in self.words for s in self.users(x)):return False
        if local and (sha(y) in self.answers or any(s in self.block for s in grams(raw(y)))):return False
        self.used.add(k);return True

def previous(base,out):
    g=Guard(base,out)
    src=base/'recall70-work/data/train.jsonl'
    assert digest(src)=='393eaff1aef9e25072156d49b21333bd9a5722c5d377ce498ddb20540b444c28'
    groups=collections.Counter();tokens=0
    rng=random.Random(SEED)
    with (out/'rehearsal.jsonl').open('x',encoding='utf8',newline='\n') as file:
        for x,y,label in stream(src):
            if label.startswith('prose.'):break
            if label.startswith('v70.') and rng.random()>.45:continue
            if not g.accept(x,y,local=label.startswith('local.')):continue
            file.write(json.dumps((x,y,label),separators=(',',':'))+'\n')
            groups[label]+=1;tokens+=len(x)+len(y)
    dump(out/'rehearsal.json',dict(tokens=tokens,groups=groups,sha256=digest(out/'rehearsal.jsonl'),source=digest(src),script=digest(ROOT/'guard.py'),hold=HOLD))
    print('Rehearsal',sum(groups.values()),tokens,flush=True)
if __name__=='__main__':previous(*map(Path,sys.argv[1:]))
