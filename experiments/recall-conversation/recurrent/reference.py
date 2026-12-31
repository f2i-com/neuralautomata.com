"""Free-running PyTorch parity probes on the exact exported weights."""
import json
from pathlib import Path
import random
import unicodedata
import torch

from train import ROOT, Recurrent, ID, VOCAB, RELS, LIMIT, HELD, pack

SEED=704639
NAMES=['Zuri','Noah','Enzo','Layla','Marta','Élise','Kiran','Ash','Kai','Liv','Tao','Izzy','Pia','Joel']
VALUES=[
    ['Perth','Oslo','Cork','Tokyo','London','Bergen','Bristol','Cairo','Porto','Berlin','Hanoi','Seattle','Milan','Malmo'],
    ['baker','writer','pilot','florist','farmer','musician','tailor','doctor','surveyor','painter','dancer','nurse','waiter','teacher'],
    ['cello','drums','viola','flute','banjo','piano','clarinet','harp','tuba','bass','oboe','violin','sitar','trumpet'],
    ['Dot','Max','Bo','Rue','Stella','Kiwi','Rio','Ted','Atlas','Luna','Pepper','Fred','Poppy','Bolt'],
    ['drawing','pottery','football','music','origami','climbing','chess','swimming','reading','running','hiking','weaving','tennis','sculpting'],
    NAMES
]


def restore():
    lines=(ROOT/'weights.mjs').read_text(encoding='utf8').splitlines()
    cfg=json.loads(lines[1].removeprefix('export const config=').removesuffix(';'))
    assert cfg['vocab']==VOCAB and cfg['forms']==HELD
    model=Recurrent()
    state=model.state_dict()
    tensors=json.loads('{'+','.join(line.rstrip(',') for line in lines[3:-1])+'}')
    for key,w in state.items():
        state[key]=torch.tensor(tensors[key]).reshape(w.shape)
    model.load_state_dict(state)
    return model.eval()


def trials():
    rng=random.Random(SEED)
    for size in (1,3,6,9,12,15):
        for mode in ('read','supplied','missing','wrong-key','corrected','stale'):
            for repetition in range(2):
                keys=rng.sample([(s,r) for s in range(5+repetition*8) for r in range(6)],size+2)
                story=[[*key,rng.randrange(14)] for key in keys[:size]]
                a,b=story[0][0:2]
                seen=story[0][2]
                record=None
                target=seen
                if mode=='missing':
                    a,b=keys[-1]
                    target=None
                elif mode=='wrong-key':
                    record=[*keys[-1],rng.randrange(14)]
                elif mode=='supplied':
                    record=story[0]
                elif mode in ('corrected','stale'):
                    target=(seen+3)%14
                    story.append([a,b,target])
                    if mode=='stale':
                        record=story[0]
                for style in range(3):
                    yield dict(story=story,query=[a,b],record=record,expected=target,mode=mode,style=style)


def encode_case(row):
    subjects=[]; values=[]
    def lexicon(label,slot,book):
        spelling=unicodedata.normalize('NFC',label).strip().lower()
        if spelling not in book:
            book.append(spelling)
        return slot+str(book.index(spelling))
    def delex(entry):
        s,r,v=entry
        return lexicon(NAMES[s],'@s',subjects),RELS[r],lexicon(VALUES[r][v],'@v',values)
    story=[delex(f) for f in row['story'][-12:]]
    rec=delex(row['record']) if row['record'] else None
    person,field=row['query']
    q=(lexicon(NAMES[person],'@s',subjects),RELS[field])
    prompt=[HELD['statement'][row['style']]]*(len(story)+int(rec is not None))
    prompt.append(HELD['question'][row['style']])
    return pack(story,q,rec,prompt)


@torch.no_grad()
def generate(net,row):
    tokens,ends=encode_case(row)
    x=torch.tensor([[ID[w] for w in tokens]])
    _,h,context,attention=net.prefix(x,torch.tensor([ends]))
    ids=[]; scores=[]
    for _ in range(LIMIT):
        logits=net.out(torch.tanh(net.step(h[-1])+context))
        p=logits.softmax(dim=-1)[0]
        best=int(p.argmax())
        ids.append(best)
        scores.append(round(float(p[best]),8))
        if best==ID['<end>']:
            break
        _,h=net.gru(net.emb(torch.tensor([[best]])),h)
    return dict(**row,ids=ids,scores=scores,attention=[round(float(x),8) for x in attention[0]])


if __name__=='__main__':
    torch.set_num_threads(2)
    net=restore()
    rows=[generate(net,t) for t in trials()]
    result={'seed':SEED,'names':NAMES,'values':VALUES,'rows':rows}
    with (ROOT/'reference.json').open('w',encoding='utf8',newline='\n') as output:
        output.write(json.dumps(result,ensure_ascii=False,separators=(',',':'))+'\n')
    print(len(rows),'native sequences')
