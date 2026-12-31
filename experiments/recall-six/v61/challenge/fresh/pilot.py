"""Side study. CPU or CUDA using packed weights. Free generation only."""
import argparse,sys,re,json,hashlib
from pathlib import Path
from collections import Counter
from probes import fixtures
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
sys.path.insert(0,str(ROOT/'eval'))
from backend import Packed,digest
import torch
def words(s):
    return re.findall("[a-z]+",s.lower())
def grade(c,raw):
    # A literal location/value, subject-predicate answer or short definite answer.
    # Merely parroting any question, evidence block or other subject always fails.
    if 'claim' in c:
        canonical=lambda s:' '.join(s.strip().lower().rstrip('.!').split())
        target=canonical(c['target'])
        allowed={target,canonical(c['claim'])}
        return dict(exact=canonical(raw) in allowed,mentions=target in words(raw))
    cue=set(c['keywords'])
    tokens=words(raw)
    response=set(tokens)
    first=words(c['first'])
    second=words(c['second'])
    # Must ask an open question with a topical word and a new content verb or noun.
    generic=set('a an the am are will would can could should have has had it its in of or so to as how what where when you your do does did about for i we my our s re is was that this which there and t me why who if at really sounds great nice good cool well oh hey hello wow thanks awesome tell more'.split())
    added=response-set(first+second)-generic
    mentions=bool(response&cue)
    copy=any(' '.join(src) in ' '.join(tokens) for src in [first,second] if len(src)>=3)
    asks=bool('?' in raw and response.intersection({'when','what','how','which','who','where','why'}))
    return dict(mentions=mentions,topicQuestion=mentions and asks and not copy and bool(added) and len(tokens)>=4,
                repeatsPrompt=copy,introducesContent=bool(added))
def key(s):return hashlib.sha256(s.encode('utf8')).hexdigest()
def dump(p,x):p.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
@torch.inference_mode()
def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--writer',type=Path,default=ROOT)
    ap.add_argument('--out',type=Path,required=True)
    ap.add_argument('--device',default='cuda:1')
    a=ap.parse_args()
    chats,facts=fixtures()
    assert len(set(c['second'] for c in chats))==30
    for c in facts:
        assert c['target'] not in words(c['query'])
        assert grade(c,c['claim'])['exact'] and not grade(c,c['query'])['exact']
        assert not grade(c,' '.join(c['evidence']))['exact']
    for c in chats:
        assert not grade(c,c['second'])['topicQuestion']
    protocol=dict(version=1,fixtures=digest(HERE/'probes.py'),score=digest(Path(__file__)),
        backend=digest(ROOT/'eval/backend.py'),runtime=digest(ROOT.parent/'batch.py'),
        device=a.device,torch=str(torch.__version__),rows=90,seed=0,decoder='greedy',batch=30,
        primary=['Topic-linked open question on second turn, 30 conversations',
                 'Exact value or subject claim from three supplied statements, 30 items in 10 blocks'],
        secondary=['Topical token presence','Value token presence','Greeting cue','Exact by position','All three per evidence block'])
    a.out.mkdir(parents=True,exist_ok=True)
    parent=a.out.parent
    if (parent/'protocol.json').exists():
        assert json.loads((parent/'protocol.json').read_text())==protocol
    else:dump(parent/'protocol.json',protocol)
    assert not (a.out/'results.json').exists()
    weights=a.writer/'recall.bin'
    sha=json.loads((a.writer/'writer.json').read_text())['sha256']
    torch.set_num_threads(4)
    torch.backends.cuda.matmul.allow_tf32=False
    m=Packed(a.device,weights,sha)
    def enc(s):return m.tok.encode(s).ids
    rawrows=[]
    def run(batch):
        assert all(0<len(x['ids'])<=160 for x in batch)
        result=list(m.run(batch))
        for req,res in zip(batch,result):
            assert req['id']==res['id']
            assert res['status']=='ok' and res['text'].strip()
            rawrows.append(dict(input=req,response=res))
        return [r['text'] for r in result]
    def ask(s):return [1,*enc(s),2]
    first=run([dict(id=c['id']+'-first',ids=ask(c['first'])) for c in chats])
    second=run([dict(id=c['id']+'-second',ids=ask(c['first'])+enc(r)+[3]+ask(c['second'])) for c,r in zip(chats,first)])
    factual=run([dict(id=c['id'],ids=ask(' '.join(c['evidence'])+'\n'+c['query'])) for c in facts])
    chatrows=[dict(**c,firstReply=f,secondReply=s,**grade(c,s)) for c,f,s in zip(chats,first,second)]
    factrows=[dict(**c,reply=r,**grade(c,r)) for c,r in zip(facts,factual)]
    def count(rows,k):return sum(r[k] for r in rows)
    stats=dict(model=sha,protocol=digest(parent/'protocol.json'),completed=len(rawrows),
               greetingCue=sum(bool(set(words(t))&set('hey hello hi hiya howdy morning gday welcome'.split())) for t in first[:10]),
               topicQuestion=count(chatrows,'topicQuestion'),mentions=count(chatrows,'mentions'),
               byGroup={g:count([r for r in chatrows if r['group']==g],'topicQuestion') for g in ['greeting','shift','continuation']},
               exact=count(factrows,'exact'),valueToken=count(factrows,'mentions'),
               byPosition=[count([r for r in factrows if r['position']==k],'exact') for k in [1,2,3]],
               allThree=sum(all(r['exact'] for r in factrows if r['block']==k) for k in range(10)))
    dump(a.out/'conversations.json',chatrows)
    dump(a.out/'evidence.json',factrows)
    dump(a.out/'traces.json',rawrows)
    dump(a.out/'results.json',stats)
    print(json.dumps(stats))
if __name__=='__main__':main()
