"""Select on the validation split and the development dialogue panel only."""
from lnca.jobs import ledger,read
from lnca.train import ROOT,report
from lnca.export import export
from lnca.portable import parity
import torch
def summarize():
    rows=[]
    for j in ledger():
        k=j['id']
        if j['state']!='completed':continue
        path=ROOT/'results/memory'/k/'validation.json'
        lp=ROOT/'results/language'/k/'validation-phase1.json'
        cp=ROOT/'results/conversation'/(k+'.json')
        if not path.exists() or not lp.exists():continue
        v=read(path)
        a=read(lp)['summary']
        dialogue=None
        if cp.exists():
            hits,n=read(cp)['scores']['replies']['exact']['grounded']
            dialogue=hits/n
        rows.append(dict(name=k,split='validation',size=j['size'],parameters=j['parameters'],arm=j['arm'],
                         seed=j['seed'],tokens=sum(j['budget']),exact=v['exact']['pair'],grid=v['grid']['pair'],
                         trace=v['exact']['trace'],unknown=v['exact']['erased'],grammar=a['grammar'],
                         perplexity=a['perplexity'],grounded=dialogue))
    return rows
def select():
    torch.set_num_threads(2)
    rows=summarize()
    best=max(r['exact'] for r in rows)
    small=[r for r in rows if r['size']=='1M']
    eligible=[r for r in small if (r['grounded'] or 0)>=.85 and r['unknown']>=.80 and r['exact']>=best-.02]
    chosen=max(eligible or small,key=lambda r:(r['exact'],r['trace'],-r['perplexity']))
    print(chosen,'met all floors',bool(eligible))
    export(ROOT/'runs'/chosen['name'],rows)
    result=dict(selected=chosen['name'],qualified=bool(eligible),runs=rows,parity=parity())
    report(ROOT/'results/index.json',result)
    return result

if __name__=='__main__':select()
