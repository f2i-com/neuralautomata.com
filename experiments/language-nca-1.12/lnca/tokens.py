"""Reserved ids are injected by the caller, never parsed from user-supplied delimiters."""
import re
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
FIELDS = ('trusts','city','helps','follows','colour','job')
PERSON = tuple(f'P{i}' for i in range(12))
SOURCE = tuple(f'S{i}' for i in range(4))
VALUES = ('Perth','Hobart','Sydney','Darwin','red','blue','green','gold','doctor','artist','teacher','pilot')
WORDS = ['PAD','BOS','EOS','SAY','ACT','WRITE','READ','RETRACT','CLARIFY','STOP','OBS','REPLY',
         'Unknown','Conflict','THEN','ASK','LOOK','EVIDENCE','PAST','TENTATIVE','NO','YES',
         'HELLO','THANKS','RAW','USER','ANSWER','COPY','MOVE','CORRECT','LINK','REPORT',
         *SOURCE,*PERSON,*FIELDS,*VALUES]
WORDS += ['reserved'+str(i) for i in range(len(WORDS),128)]
SPECIAL = ['<'+s+'>' for s in WORDS]
I = {s:i for i,s in enumerate(WORDS)}
assert len(I)==len(SPECIAL)==128
PERSON_IDS = [I[k] for k in PERSON]
GROUPS = {f:PERSON if f in ('trusts','helps','follows') else
          VALUES[{'city':0,'colour':4,'job':8}[f]:{'city':0,'colour':4,'job':8}[f]+4] for f in FIELDS}
VOCAB = 4096
def tokenizer(path=None):
    from tokenizers import Tokenizer
    t=Tokenizer.from_file(str(path or ROOT/'data/cache/tokenizer.json'))
    t.encode_special_tokens=True
    assert all(t.token_to_id(v)==i for i,v in enumerate(SPECIAL)) and t.get_vocab_size()==VOCAB
    return t

class Codec:
    def __init__(self,t=None):
        self.t=t
        self.cache={}
    def word(self,w):
        if w not in self.cache:
            ids=self.t.encode(' '+w,add_special_tokens=False).ids if self.t else [128+b for b in (' '+w).encode()]
            assert all(128<=x<VOCAB for x in ids)
            self.cache[w]=ids
        return self.cache[w]
    def text(self,text,names=None):
        reg={k.casefold():v for k,v in (names or {}).items()}
        reg.update({v.casefold():v for v in VALUES})
        ids=[]
        for w in re.findall(r"[^\W_]+|[^\w\s]",text.casefold()):
            ids.extend([I[reg[w]]] if w in reg else self.word(w))
        return ids
    def string(self,ids,names=None):
        result=''; chunk=[]
        for i in [*ids,I['STOP']]:
            if i>=128:
                chunk.append(i)
                continue
            if chunk:
                result+=self.t.decode(chunk) if self.t else bytes([b-128 for b in chunk if b<384]).decode(errors='replace')
                chunk=[]
            if i==I['STOP']: break
            result+=' '+(names or {}).get(WORDS[i],WORDS[i])
        return re.sub(r' ([.,!?])',r'\1',result.strip())
