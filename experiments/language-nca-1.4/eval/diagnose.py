"""What could perfect ordering fix if we held role choices fixed?"""
from collections import Counter
import json
from lnca.io import ROOT,write

def result(group):
    return json.loads((ROOT/'results'/f'{group}.json').read_bytes())

def classify(r):
    if r['gold'] is None:
        if r['rejected']:return 'support_veto'
        if not r['plans']['ungated']:return 'invalid_plan'
        return 'accepted'
    if r['strict']['1.4']:return 'pass'
    if r['strict']['ungated']:return 'veto_of_correct_plan'
    start,fields=r['gold']
    target=[t['emit'] for t in r['tags'] if t['role']=='target']
    links=[t['emit'] for t in r['tags'] if t['role'] in ('prefix','link')]
    names=[t['emit'] for t in r['tags'] if t['role']=='start']
    if names!=[start]:return 'start'
    if target!=fields[-1:]:return 'goal'
    if Counter(links)!=Counter(fields[:-1]):return 'link_inventory'
    return 'order'

def main():
    data={}
    for key in ['replica','fresh','negatives','unsupported']:
        rows=result(key)
        groups=[(key,rows)]
        if rows[0]['gold']:
            groups.append((key+'_reorder',[r for r in rows if r['category']=='reorder']))
        for k,items in groups:
            counts=Counter(classify(r) for r in items)
            data[k]=dict(counts=counts,ids={r['id']:classify(r) for r in items},
                changed_candidate=sum(r['plans']['ungated']!=r['plans']['1.3'] for r in items))
            print(k,counts,data[k]['changed_candidate'])
    write(ROOT/'results/diagnosis.json',data)

if __name__=='__main__':main()
