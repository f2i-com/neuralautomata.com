"""Version 2.0 interchange and discrete features."""
import json,hashlib,re,os
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
RUN=ROOT/'runs'
DATA=RUN/'data'
REL=['','lives_in','works_in','owns','colour','age','trusts','wants_to_visit','visited','origin','move_reason','move_time','moved_with','location','possible_move','worked_at']
ACT=['ANSWER','UNKNOWN','CLARIFY','UNSUPPORTED']
REF=['explicit','answer','topic','choice','pet','ambiguous']
HEADS=[len(REL),4,len(REF),2,len(REL)]
SIZE={'5m':(192,944),'10m':(288,1424),'25m':(480,2368),'50m':(704,3344)}
VOCAB=8192
SEEDS=(11,23,47)
def read(f):return json.loads(Path(f).read_bytes())
def write(f,v):
    f=Path(f);f.parent.mkdir(exist_ok=True,parents=True)
    tmp=f.with_suffix(f.suffix+'.tmp')
    tmp.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf8',newline='\n')
    tmp.replace(f)
def sha(p):
    with Path(p).open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def stream(split,limit=None):
    import itertools
    with (DATA/(split+'.jsonl')).open('rb') as f:
        for s in itertools.islice(f,limit):yield json.loads(s)
PAT=re.compile(r'[^\W_]+|[^\w\s]',re.UNICODE)
def words(t):return [m.group().lower() for m in PAT.finditer(t)]
def pieces(w,v):
    if w in v:return [v[w]]
    return [256+b for b in w.encode('utf8')]
def encode(t,v):return [i for w in words(t) for i in pieces(w,v)]
def relation(k):return REL.index(k) if k in REL else 0
def plan_input(action,rel):return [5,16+ACT.index(action),32+relation(rel)]
def query_input(q,v,previous=''):return [2]+encode(q,v)+[7]+encode(previous,v)[:24]
def row_key(name):
    h=0
    for c in name.lower():h=(31*h+ord(c))%65521
    return h%32
def features(subject,rel,value='',status='asserted',step=0):
    return [row_key(subject),32+relation(rel),48+(row_key(value)%8),56+min(step,3),60+({'asserted':0,'negated':1,'possible':2}.get(status,3))]
def ref_label(t):
    if t['action']=='CLARIFY':return 5
    if not t['context']:return 0
    w=words(t['question'])
    if 'cat' in w or 'pet' in w:return 4
    if len(w)==1:return 3
    if any(s in w for s in ['she','he','they','her','it','them']):return 1
    return 2
