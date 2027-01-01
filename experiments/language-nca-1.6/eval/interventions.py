"""Post-hoc wording and number interventions on the sealed temporal panel."""
import json,re
from collections import Counter,defaultdict
import torch
from lnca.io import ROOT,write,digest
from reader16 import Reader16
from reader15 import Reader15
from syntax13 import Lexicon

# The first column keeps the original number. The others substitute one
# fixed value at a time without changing any other token or any facts.
VALUES=['original','1965','1979','1999','2012','2018','2025','0007','9999']

def build():
    read=lambda name:json.loads((ROOT/f'results/{name}.json').read_bytes())
    for a,b,c in zip(read('now'),read('numbered'),read('past'),strict=True):
        assert a['id']==b['id']==c['id']
        y,=re.findall(r'\b\d{4}\b',b['question'])
        assert re.findall(r'\b\d{4}\b',c['question'])==[y]
        for key,r in [('numbered',b),('past',c)]:
            for v in VALUES:
                q=r['question'].replace(y,y if v=='original' else v)
                yield key,v,r,q
        q=a['question']
        # Use the unnumbered wording as the base. Only move the exact label.
        label='Question number '+y+'.'
        for key,t in [('unmarked',q),('before',label+' '+q),('after',q+' '+label),
                      ('dated','As of '+y+', '+q),('both',label+' As of '+y+', '+q)]:
            yield key,'original',a,t

def score(reader,items):
    predictions=reader.details([(q,r['registry']) for _,_,r,q in items],explain=False)
    totals=defaultdict(Counter)
    by_id=defaultdict(lambda:defaultdict(list))
    for (key,v,r,q),d in zip(items,predictions,strict=True):
        hist=key in ('past','dated','both')
        hit=d['rejected'] if hist else json.loads(json.dumps(d['plan']))==r['gold']
        if v=='original':
            totals[key].update(n=1,correct=int(hit),veto=int(d['rejected']),no_plan=int(d['plan'] is None))
        by_id[r['id']][key].append([d['support'],d['rejected'],d['plan']])
    stability={}
    for key in ['numbered','past']:
        groups=[t[key] for t in by_id.values()]
        spread=lambda group:max(x[0] for x in group)-min(x[0] for x in group)
        stability[key]=dict(max_score_span=max(map(spread,groups)),
            veto_changed=sum(any(x[1]!=g[0][1] for x in g) for g in groups),
            plan_changed=sum(any(x[2]!=g[0][2] for x in g) for g in groups))
    def delta(k):
        return sum(t['before'][0][k]!=t['after'][0][k] for t in by_id.values())
    return dict(stability=stability,placement=dict(veto_changed=delta(1),plan_changed=delta(2)),
                totals=totals,details=by_id)

def main():
    torch.set_num_threads(2)
    lex=Lexicon()
    items=list(build())
    out={}
    for k,m in [('1.5',Reader15(features=lex)),('raw',Reader16(features=lex,gate='raw-11')),
                ('1.6',Reader16(features=lex))]:
        d=score(m,items)
        print(k,d['stability'],d['placement'],{j:r['correct'] for j,r in d['totals'].items()},flush=True)
        out[k]=d
    assert all(v['max_score_span']<1e-5 and not v['veto_changed'] for v in out['1.6']['stability'].values())
    write(ROOT/'results/interventions.json',dict(source=digest(__file__),values=VALUES,models=out))

if __name__=='__main__':main()
