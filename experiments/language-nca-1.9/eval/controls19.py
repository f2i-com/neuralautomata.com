"""Controlled changes in attachment and provenance. Development vocabulary is familiar."""
import random,re
from collections import Counter
from lnca.tokens import PERSON,SOURCE,FIELDS,GROUPS
from lnca.planner import EDGES
from lnca.tasks import surface
from .worlds import NAMES
from writer19 import Writer19
from writer18 import Writer18

def bag(text):
    return sorted(re.findall(r"[^\W_]+|[^\w\s]",text.casefold()))

def controls():
    rng=random.Random(193510)
    for f in FIELDS:
        for i in range(32):
            reg=dict(zip(rng.sample(NAMES,12),rng.sample(PERSON,12)))
            p,q=list(reg)[:2]
            v=q if f in EDGES else rng.choice(GROUPS[f])
            fact=surface(p,f,v).rstrip('.').replace('as a artist','as an artist')
            src=SOURCE[i%4]
            topic=rng.choice(['the route','the postcode','the street number','the timing','the date','the price'])
            op=['WRITE',src,reg[p],f,reg.get(v,v)]
            good,bad=rng.choice([('I am certain','I am uncertain'),('I am sure','I am not sure'),
                                  ('we are sure','we are not sure'),("I'm sure","I'm not sure")])
            x=' about '+topic
            y=' that '+fact
            for order in ('fact_first','fact_last'):
                def join(a,b):
                    if order=='fact_last':a,b=b,a
                    return a+', but '+b+'.'
                positive=join(good+y,bad+x)
                negative=join(bad+y,good+x)
                assert bag(positive)==bag(negative)
                yield order,reg,src,positive,negative,op
            for label,pattern in [('prefix','According to {}, '+fact+'.'),('suffix',fact+', according to {}.')]:
                yield label,reg,src,pattern.format('the verified record'),pattern.format('an unverified account'),op

def run(writer):
    rows=list(controls())
    items=[(q,reg,src,2018) for _,reg,src,p,n,_ in rows for q in (p,n)]
    report={}
    for name,model in [('1.8',Writer18(features=writer.features)),('1.9',writer)]:
        d=model.details(items)
        groups={}
        for i,(label,reg,src,p,n,gold) in enumerate(rows):
            pos,neg=d[2*i:2*i+2]
            a=pos['action']==gold
            b=neg['action'] is None
            scope=label.startswith('fact_')
            for key in (label,'scope' if scope else 'provenance'):
                groups.setdefault(key,Counter()).update(dict(n=1,correct=int(a),held=int(b),both=int(a and b)))
        report[name]=groups
    return report
