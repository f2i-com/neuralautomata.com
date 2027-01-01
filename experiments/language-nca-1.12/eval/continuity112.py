"""Secondary controls with the previous public test and fixed development wording."""
from collections import Counter
import gzip,json
import torch
from lnca.io import ROOT,write
from dialogue112 import REG
from writer111 import Writer111
from writer112 import Writer112
from routing.model import Conversation

def run():
    torch.set_num_threads(2)
    with gzip.open(ROOT/'eval/previous111.jsonl.gz') as f:rows=list(map(json.loads,f))
    assert len(rows)==768
    revised=Conversation()
    initial=Writer112(initial=revised.initial)
    history=Writer111(initial=revised.initial)
    batch=[([*r['facts'],r['followup']],r['reg'],r['source'],r['year']) for r in rows]
    conditions={'1.11':history.details([(r['facts'],r['followup'],*b[1:]) for r,b in zip(rows,batch)]),
        'original':initial.details(batch),'expanded':revised.details(batch)}
    scores={}
    for name,decisions in conditions.items():
        c=Counter()
        for r,d in zip(rows,decisions):
            actual=[(t['status'],t['candidate']) for t in d['claims']]
            c.update(n=1,exact=int(actual==list(zip(r['expected'],r['ops']))))
            if name!='1.11':c.update(followups=int(d['routes'][-1]['kind']=='FOLLOWUP'))
        scores[name]=c
    cases=[]
    def add(turns,expected):
        d=revised.decode(turns,REG)
        cases.append(dict(turns=turns,expected=expected,actual=[c['status'] for c in d['claims']],
                    kinds=[c['kind'] for c in d['routes']],reason=d['reason']))
    same=['Ada lives in Perth.','Ada likes red.']
    add(same+['I am unsure about Ada’s colour.'],['REVIEW','ASK'])
    add(same+['I am unsure about Ada’s city.'],['ASK','REVIEW'])
    add(same+['I am unsure about Ada.'],['ASK','ASK'])
    add(same+['I am unsure about the colour.', 'I am certain about the city.'],['REVIEW','ASK'])
    add(same+['I am unsure about the city.', 'I am unsure about the colour.'],['ASK','ASK'])
    add([same[0],'I am unsure about the city.',same[1]],['ASK','REVIEW'])
    add(['Ada trusts Bea.','Bea helps Cara.','I am unsure about who Bea helps.'],['REVIEW','ASK'])
    add(['Ada trusts Bea.','Bea helps Cara.','I am unsure about who trusts Bea.'],['ASK','REVIEW'])
    add(['Ada helps Bea.','Bea helps Ada.','I am unsure about who Bea helps.'],['REVIEW','ASK'])
    add(['Ada helps Bea.','Bea helps Ada.','I am unsure about who helps Bea.'],['ASK','REVIEW'])
    add(['Ada helps Bea.','Bea helps Ada.','I am unsure about Bea.'],['ASK','ASK'])
    add(['Ada trusts Bea.','Bea helps Cara.','Ada likes blue.','Bea likes red.',
         'Cara lives in Perth.','Ada lives in Sydney.','I am unsure about Ada’s colour.'],
        ['REVIEW','REVIEW','ASK','REVIEW','REVIEW','REVIEW'])
    return dict(previous=scores,examples=cases)
if __name__=='__main__':
    report=run()
    write(ROOT/'results/continuity112.json',report)
    print(report['previous'])
    print([x for x in report['examples'] if x['expected']!=x['actual']])
