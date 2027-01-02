"""Prepare frozen JSONL worlds. No learner, scorer, tokenizer or results are consulted."""
import argparse,hashlib,json,math,re,zlib
from collections import Counter,defaultdict
from pathlib import Path
from .worlds import world,PANELS,EXCLUDED,CITIES,TIMES,COLOURS,REASONS
ROOT=Path(__file__).resolve().parents[1]
def compact(x):return json.dumps(x,ensure_ascii=False,separators=(',',':'))
def sha(path):
    with Path(path).open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()

class Archive:
    """Exact cross-split audit using a necessary prefix filter for shingle similarity."""
    def __init__(self,threshold):
        self.t=threshold
        self.exact={};self.templates={};self.graphs={}
        self.by_word=defaultdict(list)
        self.sigs=[];self.rejected=Counter();self.planned=Counter()
    def signatures(self,p):
        words=re.findall(r"\w+|[.!?]",p['text'].casefold())
        norm=' '.join(words)
        entities={x['name'].casefold():x['type'] for x in p['entities']}
        for f in p['facts']:
            if f['value'] in CITIES:entities[f['value'].casefold()]='city'
            if f['value'] in COLOURS:entities[f['value'].casefold()]='colour'
        template=' '.join(entities.get(w,'num' if w.isnumeric() else w) for w in words)
        for terms,tag in [(TIMES,'time'),(REASONS,'motive')]:
            for t in terms:
                key=t.casefold()
                if key in template:template=template.replace(key,tag)
        graph=tuple(sorted((f['subject'],f['relation'],f.get('object',f['value']),f['status']) for f in p['facts']))
        sig=frozenset(zlib.crc32(' '.join(words[i:i+4]).encode()) for i in range(len(words)-3))
        return norm,template,graph,sig
    def check(self,w,split):
        rows=[self.signatures(p) for p in w['passages']]
        for norm,template,graph,sig in rows:
            if norm in self.exact:return 'exact'
            if graph in self.graphs and self.graphs[graph]!=split:return 'event_graph'
            if template in self.templates and self.templates[template]!=split and w['panel']!='familiar':
                return 'reserved_template'
            if split!='train':
                # Two sets meeting threshold t have at least ceil(t*size)
                # elements in common from either perspective, so their sorted
                # prefixes of size n-ceil(t*n)+1 must share a member.
                prefix=sorted(sig)[:len(sig)-math.ceil(self.t*len(sig))+1]
                for j in {j for k in prefix for j in self.by_word.get(k,())}:
                    other_split,other=self.sigs[j]
                    if split==other_split or min(len(sig),len(other))<self.t*max(len(sig),len(other)):continue
                    overlap=len(sig & other)
                    if overlap>=self.t*(len(sig)+len(other)-overlap):return 'near'
        for norm,template,graph,sig in rows:
            self.exact[norm]=split
            self.graphs.setdefault(graph,split)
            if self.templates.get(template,split)!=split:self.planned[split]+=1
            self.templates.setdefault(template,split)
            j=len(self.sigs)
            self.sigs.append((split,sig))
            for k in sorted(sig)[:len(sig)-math.ceil(self.t*len(sig))+1]:self.by_word[k].append(j)
        return None

def inspect(w):
    a,b=w['passages']
    assert a['text']!=b['text']
    assert [q['question'] for q in a['turns']]==[q['question'] for q in b['turns']]
    for p in w['passages']:
        text=p['text']
        assert not EXCLUDED.intersection(text.replace('.','').split())
        byid={e['id']:e for e in p['entities']}
        facts={f['id']:f for f in p['facts']}
        for f in facts.values():
            sent=p['sentences'][f['source']['sentence']-1]
            i,j=f['source']['span']
            assert sent['text']==text[i:j]
            assert f['subjectName']==byid[f['subject']]['name']
            for key in ['subjectSpan','objectSpan']:
                lo,hi=f[key]
                assert i<=lo<hi<=j
            v=text[slice(*f['objectSpan'])]
            assert v==f['value'] or f['relation']=='moved_with' and v=='her'
        for q in p['turns']:
            assert bool(q['value'])==(q['action']=='ANSWER')
            assert bool(q['evidence'])==(q['action']=='ANSWER')
            assert all(facts[k]['status']=='asserted' for k in q['evidence'])
            if q['evidence']:assert facts[q['evidence'][-1]]['value']==q['value']
            if q['action']=='CLARIFY':assert q['reply'] in q['candidates']

def build(config,folder,audit=True):
    cfg=json.loads(Path(config).read_text(encoding='utf8'))
    folder=Path(folder);folder.mkdir(parents=True,exist_ok=True)
    assert tuple(cfg['panels'])==PANELS
    seen=Archive(cfg['near_threshold'])
    metadata={'schema':cfg['schema'],'seed':cfg['seed'],'splits':{},'sources':{
        'config':sha(config),'worlds.py':sha(Path(__file__).with_name('worlds.py')),
        'prepare.py':sha(__file__)}}
    quarantine=[]
    for split in ['train','dev','test']:
        dest=folder/(split+'.jsonl')
        counts=Counter();actions=Counter();lengths=Counter();changes=Counter()
        n=cfg['counts'][split]
        assert split=='train' or not n%4
        with dest.with_suffix('.tmp').open('wb') as stream:
            for i in range(n):
                for attempt in range(100):
                    w=world(split,i,cfg['seed'],attempt)
                    if audit:inspect(w)
                    reason=seen.check(w,split)
                    if not reason:break
                    seen.rejected[reason]+=1
                    quarantine.append([w['id'],attempt,reason])
                else:raise ValueError(('regeneration exhausted',split,i,reason))
                counts[w['panel']]+=1;changes[w['intervention']]+=1
                for p in w['passages']:
                    actions.update(t['action'] for t in p['turns'])
                    nchunks=len(p['sentences'])
                    lengths['2-8' if nchunks<=8 else '9-20' if nchunks<=20 else '21+']+=1
                stream.write((compact(w)+'\n').encode())
        temp=dest.with_suffix('.tmp')
        if dest.exists() and sha(temp)!=sha(dest):
            raise RuntimeError('Frozen split differs. Generate into a separate --output directory.')
        temp.replace(dest)
        metadata['splits'][split]=dict(worlds=n,panels=counts,passages=n*2,
                    lengths=lengths,actions=actions,interventions=changes,sha256=sha(dest),bytes=dest.stat().st_size)
        print(split,counts,metadata['splits'][split]['sha256'],flush=True)
    metadata['audit']=dict(annotated=audit,exact_passages=len(seen.exact),near_threshold=cfg['near_threshold'],
           quarantined=seen.rejected,planned_familiar_templates=seen.planned,
           regenerated=quarantine,excluded_regression_names=sorted(EXCLUDED))
    path=folder/'manifest.json'
    temp=path.with_suffix('.tmp')
    temp.write_bytes((json.dumps(metadata,ensure_ascii=False,indent=2)+'\n').encode())
    if path.exists() and sha(path)!=sha(temp):raise RuntimeError('Manifest changed. Choose new --output.')
    temp.replace(path)
    print('Manifest',sha(path),flush=True)
    return metadata

if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--config',type=Path,default=ROOT/'configs/study.yaml')
    ap.add_argument('--output',type=Path,default=ROOT/'runs/data')
    ap.add_argument('--audit',action='store_true')
    args=ap.parse_args()
    build(args.config,args.output,args.audit)
