"""Common pre-training exclusions for the unsupervised and dialogue feeds."""
from pathlib import Path
import itertools,sys,json,random,re,collections,hashlib
import numpy as np
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT.parent/'v66'))
from corpus import digest,normalized,tokenizer,encode,stream,sha,dump,old
SEED=700137
HOLD='aaa8d6bbe1c829675a93cd01c25306cbe690d220b07210ffb9d0be26547fce53'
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
        for d in ['recall68-work','recall69-work']:
            folder=base/d
            self.sources+=[folder/k for k in ('eval/reserved.jsonl','topics/challenge.jsonl','copy/challenge.jsonl')]
            for name in ('candidate','app'):self.sources+=sorted((folder/'eval/release').glob('*/'+name+'.jsonl'))
        self.sources.append(base/'recall69-work/spans/challenge.jsonl')
        for file in self.sources:
            for item in stream(file):
                if item.get('question'):self.deny(item['question'])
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

def earlier(base,out):
    guard=Guard(base,out)
    print('Holdouts',len(guard.used),len(guard.words),len(guard.block),flush=True)
    counts=collections.Counter()
    pools=[(base/'recall69-work/pool/chat.jsonl',True)]+[(base/('recall%d-work/data/train.jsonl'%n),False) for n in (69,68,67,66)]
    with (out/'dialogue.jsonl').open('x',encoding='utf8',newline='\n') as f:
        for path,local in pools:
            for x,y,g in stream(path):
                if not local and g.startswith(('local.','prose.')):continue
                if len(x)+len(y)>256 or not guard.accept(x,y,local):continue
                counts[g]+=1
                f.write(json.dumps((x,y,g),separators=(',',':'))+'\n')
            print(path.parent.parent.name,sum(counts.values()),flush=True)
    dump(out/'dialogue.json',dict(groups=counts,sha256=digest(out/'dialogue.jsonl'),sources={str(p.relative_to(base)).replace(chr(92),'/'):digest(p) for p,_ in pools},generator=digest(ROOT/'guard.py'),held=HOLD))
if __name__=='__main__':earlier(Path(sys.argv[1]),Path(sys.argv[2]))
