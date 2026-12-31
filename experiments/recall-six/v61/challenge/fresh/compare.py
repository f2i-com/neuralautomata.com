"""Read-only consistency and paired count checks for the side study."""
from pathlib import Path
import argparse,json
from pilot import grade,digest,ROOT,words
from probes import fixtures
from tokenizers import Tokenizer
parser=argparse.ArgumentParser()
parser.add_argument('base',type=Path)
parser.add_argument('candidate',type=Path,nargs='?')
args=parser.parse_args()
tok=Tokenizer.from_file(str(ROOT.parents[1]/'recall-chat'/'tokenizer.json'))
tok.encode_special_tokens=True
def enc(t):return tok.encode(t).ids
def ask(t):return [1,*enc(t),2]
def inspect(folder):
    def read(name):return json.loads((folder/(name+'.json')).read_text(encoding='utf8'))
    info=read('results')
    assert info['protocol']==digest(folder.parent/'protocol.json')
    manifest=read('../protocol')
    for file,key in [('probes.py','fixtures'),('pilot.py','score')]:
        assert digest(Path(__file__).resolve().parent/file)==manifest[key]
    chats,facts=fixtures()
    generated=read('traces')
    assert len(generated)==info['completed']==90
    response={x['input']['id']:x for x in generated}
    assert len(response)==90
    def check(key,ids,expected):
        row=response[key]
        assert row['input']['ids']==ids and row['response']['id']==key
        assert row['response']['status']=='ok' and row['response']['text']==expected
        assert 0<len(ids)<=160 and 0<len(row['response']['tokens'])<=96
        assert tok.decode(row['response']['tokens'])==expected
    def verify(c,row,key):
        assert all(row[k]==v for k,v in c.items())
        assert all(row[k]==v for k,v in grade(c,row[key]).items())
    qs=[];exact=[];last=[];copies=[]
    for c,row in zip(chats,read('conversations'),strict=True):
        verify(c,row,'secondReply')
        start=ask(c['first'])
        check(c['id']+'-first',start,row['firstReply'])
        check(c['id']+'-second',start+enc(row['firstReply'])+[3]+ask(c['second']),row['secondReply'])
        qs.append(row['topicQuestion'])
        copies.append(row['repeatsPrompt'])
    for c,row in zip(facts,read('evidence'),strict=True):
        verify(c,row,'reply')
        check(c['id'],ask(' '.join(c['evidence'])+'\n'+c['query']),row['reply'])
        exact.append(row['exact'])
        last.append(row['reply'].strip().lower().rstrip('.!')==c['evidence'][-1].lower().rstrip('.!'))
        assert c['target'].lower() not in words(c['query'])
        assert sum(c['target'].lower() in words(x) for x in c['evidence'])==1
    assert sum(qs)==info['topicQuestion']
    assert sum(exact)==info['exact']
    assert not any(copy and ok for copy,ok in zip(copies,qs))
    print(folder.name,'90 valid prompts and outputs. First-person or second-turn copies:',sum(copies),
          'Literal final statement answers:',sum(last))
    return {'followup':qs,'evidence':exact,'blocks':[all(exact[i:i+3]) for i in range(0,30,3)]},info
a,base=inspect(args.base)
if args.candidate:
    b,candidate=inspect(args.candidate)
    assert base['model']!=candidate['model']
    assert base['protocol']==candidate['protocol']
    for k in a:
        pairs=list(zip(a[k],b[k]))
        print(k,dict(both=pairs.count((True,True)),neither=pairs.count((False,False)),baseOnly=pairs.count((True,False)),candidateOnly=pairs.count((False,True))))
