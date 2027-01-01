"""Exploratory, writer-only control. Never feed answers to the reader or app.
Compare two possible completions after exchanging obsolete and current names.
"""
import argparse, math, time, torch, os
from guard import *
from language66 import Large,score
from lessons71 import NAMES
from pathlib import Path
LABELS=('Velkin','Rombei','Pelvar','Zundel','Novet','Kariva','Dazira','Tenro',
        'Paliro','Finrek','Woska','Umbera','Hilmor','Lezani','Mentro','Oscel',
        'Drawbridge','Millstone','Shipyard','Treetop','Strawberry','Dandelion','Walnut','Sparrow',
        'Seashell','Backpack','Fairground','Thimble','Gumtree','Hedgehog','Porchlight','Waterfall')
QUESTIONS=('What project title should I put on the folder?','Which title did I settle on in the end?',
           'I need the updated project title. What was it?','Tell me the most recent name for that project.')
def probes():
    familiar=list(dict.fromkeys(NAMES))
    random.Random(711011).shuffle(familiar)
    pairs=[]
    for group,items in [('lesson words',familiar[:32]),('other words',LABELS)]:
        for i in range(0,32,2):pairs.append((group,items[i],items[i+1]))
    assert not set(familiar).intersection(LABELS)
    data=[]
    for number,(group,a,b) in enumerate(pairs):
        for side,(old,new) in enumerate(((a,b),(b,a))):
            intro=[(f'The working title of my project is {old}.','Okay, go on.'),
                   (f'I replaced that title with {new}.','Thanks for the update.')]
            # Same suffix in both directions. Only the user's statement carries the name.
            gap=[(f'Then I sorted a few {x}.','Okay, what else?') for x in
                 'buttons books clips markers folders cards envelopes pictures stamps pages receipts notebooks letters'.split()]
            q=QUESTIONS[number%4]
            for key,h,p in [('visible',intro,''),('agrees',intro,new),('conflicts',intro,old),
                            ('dropped',intro+gap,''),('recovered',intro+gap,new)]:
                message=('Project: '+p+'\n' if p else '')+q
                for style,target in [('current',new),('old',old)]:
                    x,y=encode((h,message,'You called it '+target+'.'))
                    assert min(x)>0 and max(x+y)<4096 and min(y)>=3
                    data.append(dict(pair=number,group=group,side=side,condition=key,style=style,
                                     request=sha(x).hex(),target=sha(y).hex(),x=x,y=y))
    for i in range(32):
        part=data[i*20:(i+1)*20]
        assert all(a['x']==b['x'] for a,b in zip(part[::2],part[1::2]))
        for a,b in zip(part[:10],part[10:]):
            assert (a['x']==b['x'])==(a['condition']=='dropped')
    return data

def evaluate(cases,folder,device,expected):
    assert digest(folder/'recall.bin')==expected
    model=Large(device,folder/'recall.bin',expected)
    results=score(model,[(z['x'],z['y']) for z in cases])
    rows=[]
    for i in range(0,len(cases),2):
        pos,neg=results[i:i+2]
        assert pos['request']==neg['request']==cases[i]['request']
        info={k:v for k,v in cases[i].items() if k not in ('x','y','style')}
        rows.append(dict(**info,preferred=pos['loss']<neg['loss'],margin=neg['loss']-pos['loss'],
                         exact=pos['hits']==pos['tokens'],oldExact=neg['hits']==neg['tokens']))
    table={}
    for group in ('lesson words','other words','all'):
        table[group]={}
        for key in ['visible','agrees','conflicts','dropped','recovered']:
            part=[r for r in rows if r['condition']==key and (group=='all' or r['group']==group)]
            pairs=list(zip(part[::2],part[1::2]))
            assert all(a['pair']==b['pair'] and a['side']==0 and b['side']==1 for a,b in pairs)
            result=dict(turns=len(part),preferred=sum(r['preferred'] for r in part),
                        strict=sum(a['preferred'] and b['preferred'] for a,b in pairs),pairs=len(pairs),
                        exact=sum(r['exact'] for r in part),oldExact=sum(r['oldExact'] for r in part),
                        logOdds=sum(r['margin'] for r in part)/len(part))
            if key=='dropped':
                assert all(abs(a['margin']+b['margin'])<.001 for a,b in pairs)
                assert result['strict']==0
            table[group][key]=result
    return dict(model=expected,table=table,rows=rows)

def main(d,device,watch):
    torch.set_num_threads(3);torch.manual_seed(0)
    if device.startswith('cuda'):torch.cuda.set_device(device)
    torch.backends.cuda.matmul.allow_tf32=False
    out=d/'probe';out.mkdir(exist_ok=True)
    cases=probes()
    protocol=dict(source=digest(Path(__file__)),cases=hashlib.sha256(json.dumps(cases,sort_keys=True).encode()).hexdigest(),device=device)
    f=out/'protocol.json'
    if f.exists():assert json.loads(f.read_text())==protocol
    else:dump(f,protocol)
    deadline=time.monotonic()+10800
    while time.monotonic()<deadline:
        for p in sorted((d/'trajectory').glob('measure-*.json'),key=lambda z:int(z.stem.split('-')[1])):
            r=json.loads(p.read_text())
            step=r['step']
            file=out/f'case-{step}.json'
            if file.exists():continue
            folder=ROOT.parent/'v70' if step==0 else d/'train/learned' if r['tokens']==400000000 else d/f'trajectory/step-{step}'
            result=evaluate(cases,folder,device,r['model'])
            dump(file,dict(step=step,tokens=r['tokens'],protocol=protocol,**result))
            print(step,{key:[m['strict'],m['exact']] for key,m in result['table']['all'].items()},flush=True)
        if not watch or len(list(out.glob('case-*.json')))==9:return
        time.sleep(35)
    raise TimeoutError('Nine checkpoints not ready.')
if __name__=='__main__':main(Path(sys.argv[1]),sys.argv[2],'--watch' in sys.argv)
