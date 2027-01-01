"""Integrity and numerical checks for the two inference paths."""
import json,unittest,subprocess
import numpy as np
from evaluate import check,script,PANELS,Session,ROOT,RESULT,digest
from export import build
from viewer.pack import render,OUTPUT
from grammar import ID,data,L
from pointer import Pointer
from stress import render as describe

def fixtures():
    for path in PANELS:
        for kind,x in script(path):
            if kind=='start':messages=[]
            if kind=='report':messages.append(x[1])
            if kind=='ask':
                yield '\n'.join(messages),x[1]
                messages.append(x[1])
    people='Mireille Tuğba Jeong Rúnar Téo Édith Luis'.split()
    for count in range(2,7):
        edges=[(people[i],['follows','trusts','helps'][i%3],people[i+1]) for i in range(count)]
        for t in describe(edges).values():
            for a,v,b in edges:
                yield t,f'Who does {a} {v[:-1]}?'
                yield t,f'Who {v} {b}?'
    for t,q in [('Davi is the one Maël follows.','Who does Maël follow?'),
                ('Eoin is followed by Cécile, with Akio following her.','Who does Akio follow?'),
                ('Léa and Niko live in Perth and Darwin, respectively.','Where does Niko live?'),
                ('If Sal moves to Sydney, she might follow Yan.','Who does Sal follow?'),
                ('Mina trusts Mara.','Who helps Bruno?'),
                ('Baran lives in Hobart, where he works as a baker.',"What's Baran's job?")]:
        yield 'Mila: '+t,q

JS=r"""
global.window=global;
require('./viewer/engine.js');
const data=JSON.parse(require('fs').readFileSync(0,'utf8'));
const rows=data.map(([text,q])=>{
  const r=Recall18.run(text,q);
  const project=l=>[l.act,l.source,l.person,l.relation,l.value,l.split,!!l.error,l.pointer];
  return [r.lines.map(project),r.error?"Rejected":r.answer,r.scores.map(x=>[x.value,x.prob])];
});
process.stdout.write(JSON.stringify(rows));
"""
def parity():
    tests=list(fixtures())
    response=subprocess.run(['node','-e',JS],input=json.dumps(tests).encode(),stdout=subprocess.PIPE,cwd=ROOT,check=True)
    results=json.loads(response.stdout)
    assert len(results)==len(tests)
    maxerr=0;pointererr=0;clauses=0;rejected=0;projected=0
    base=Session()
    for (text,q),(lines,ans,scores) in zip(tests,results):
        g=base.copy()
        parsed=g.feed(text)
        assert len(parsed)==len(lines),(q,text,parsed,lines)
        for l,row in zip(parsed,lines):
            expected=[l[k] for k in ('act','source','person','relation','value','split')]+[bool(l['error'])]
            assert expected==row[:-1],(q,text,expected,row)
            assert (l['pointer'] is None)==(row[-1] is None)
            if l['pointer'] is not None:
                projected+=1
                pointererr=max(pointererr,abs(l['pointer']-row[-1]))
            clauses+=1
        info=g.parse(q)
        try:answer,probs=g.ask(q)
        except ValueError:
            assert ans=='Rejected',(q,ans)
            rejected+=1;continue
        assert answer==ans,(q,text,answer,ans)
        names=g.people if info['inverse'] else g.labels
        assert set(names)==set(dict(scores)),(q,names,scores)
        maxerr=max([maxerr]+[abs(float(p)-dict(scores)[name]) for name,p in zip(names,probs)])
    assert maxerr<1e-5 and pointererr<1e-5
    summary=dict(prompts=len(tests),clauses=clauses,projected=projected,rejected=rejected,
                 max_answer_error=maxerr,max_pointer_error=pointererr)
    print(summary)
    return summary

def torch_check():
    """Independent comparison to the training network on the archived validation split."""
    import torch
    from train import Pointer as Torch
    from grammar import VOC,PIVOTS
    torch.set_num_threads(2)
    x,y=data(18011,2048)
    errors=[]
    for seed in range(1,6):
        n=Torch();p=Pointer(seed)
        n.load_state_dict({k:torch.as_tensor(w,dtype=torch.float32) for k,w in p.w.items()})
        with torch.no_grad():
            z=n(torch.as_tensor(x))
            guess=z.argmax(-1).numpy()
            probs=z.softmax(-1).numpy()
        mistakes=((guess!=y)&(y!=-100)).sum()
        spec=json.loads((ROOT/f'runs/pointer-{seed}.json').read_text())['stats']
        assert spec['mistakes']==mistakes,(seed,spec,mistakes)
        for i in range(100):
            values=[VOC[k] for k in x[i] if k]
            positions=[j for j,k in enumerate(values) if k in PIVOTS]
            for j,rows in zip(positions,p.predict(values,positions)):
                for head,(choice,score) in enumerate(rows):
                    if y[i,j,head]==-100:continue
                    assert guess[i,j,head]==choice
                    errors.append(abs(score-float(probs[i,j,head,choice])))
    assert max(errors)<1e-5
    print('PyTorch / NumPy',len(errors),'labelled pointers. Max probability error',max(errors))

def main():
    check()
    assert build()==(ROOT/'viewer/engine.js').read_bytes()
    assert OUTPUT.read_bytes()==render()
    result=unittest.TextTestRunner().run(unittest.defaultTestLoader.loadTestsFromName('test_recall'))
    assert result.wasSuccessful()
    summary=parity()
    f=ROOT/'SHA256SUMS'
    if f.exists():
        rows=f.read_text().splitlines()
        for line in rows:
            checksum,name=line.split('  ',1)
            assert digest(ROOT/name)==checksum,name
        print('Verified checksums',len(rows))
if __name__=='__main__':main()
