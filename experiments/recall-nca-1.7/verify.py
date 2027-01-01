"""Check the actual offline inference code against the Python state machine."""
import hashlib, json, subprocess, unittest
import numpy as np
from evaluate import ROOT, Session, prior, REL, freeze, trials, write
from viewer.pack import OUTPUT, render
from export import build

HASHES={'panel':'b3ba4fd358607fb6fd1b0863df0d2950e09dd654c0fcd9d3843b2f8543f8c451',
        'replication':'5761c0cfb27297a32b369a9984899cd8d1cb3036f9b648f4896aca024a1eb1e1'}
def fixtures():
    for p in ('base/heldout','base/finalpanel','panel','replication'):
        for line in (ROOT/p/'dialogues.txt').read_text(encoding='utf8').splitlines():
            if line.startswith('#'):messages=[]
            elif line.startswith('? '):
                q=line.split(' | ')[1]
                yield '\n'.join(messages),q
                # Earlier live questions are included in dialogue for discourse only.
                messages.append(q)
            elif line.strip():messages.append(line)
    for _,t,a,b,r in trials():
        for q in ['Who does '+a+' '+REL[r][:-1]+'?','Who does '+b+' '+REL[r][:-1]+'?','Who '+REL[r]+' '+b+'?']:
            yield t,q
    yield 'Jo: Davi is the one Maël follows.','Who does Maël follow?'
    yield 'Jo: Davi is the one Maël follows.','Who follows Davi?'
    yield 'Jo: Davi is the one Maël follows.','Who does Davi follow?'
    yield 'Luz: Who helps Luka?\nAna: Valéria.\nEd: What about Ivo?\nJem: Óscar.', 'Who does Óscar help?'
    yield 'Jim: Davi is the one Maël follows and helps.','Who helps Davi?'
    yield 'Joe: Maël was following Davi, but now follows Sera.','Who does Maël follow?'
    yield 'Davi moved to Rome.','Who does Davi follow?'
    yield 'Davi trusts Alix.','Who trusts Xander?'
    yield 'Davi might live in Perth.','Who trusts Xander?'
    yield 'Ken: Rosa trusts Max.\nKen: I take back my claim that Rosa trusts Max.', 'Who does Rosa trust?'

JS=r"""
global.window=global;require('./viewer/engine.js');
const data=JSON.parse(require('fs').readFileSync(0,'utf8'));
const rows=data.map(([text,q])=>{
  const r=Recall17.run(text,q);
  const project=l=>[l.act,l.source,l.person,l.relation,l.value,l.direction,!!l.error];
  return [r.lines.map(project),r.error?"Rejected":r.answer,r.scores.map(x=>[x.value,x.prob])];
});
process.stdout.write(JSON.stringify(rows));
"""
def crosscheck():
    inputs=list(fixtures())
    raw=subprocess.run(['node','-e',JS],input=json.dumps(inputs).encode(),stdout=subprocess.PIPE,cwd=ROOT,check=True)
    outputs=json.loads(raw.stdout)
    assert len(inputs)==len(outputs)
    maxerr=0;parts=0;rejected=0
    blank=Session()
    for (text,q),(lines,answer,scores) in zip(inputs,outputs):
        g=blank.copy()
        decoded=g.feed(text)
        project=lambda l:[l[k] for k in ('act','source','person','relation','value','direction')]+[bool(l['error'])]
        expected=list(map(project,decoded))
        assert lines==expected,(text,q,[(a,b) for a,b in zip(lines,expected) if a!=b],len(lines),len(expected))
        parts+=len(lines)
        info=g.parse(q)
        try:result,prob=g.ask(q)
        except ValueError:
            assert answer=='Rejected',(q,answer)
            rejected+=1
            continue
        assert result==answer,(text,q,answer,result)
        names=g.people if info['inverse'] else g.labels
        assert set(names)==set(dict(scores)),(q,names,scores)
        err=max([abs(float(p)-dict(scores)[name]) for name,p in zip(names,prob)]+[0.])
        maxerr=max(err,maxerr)
        assert err<=1e-5,(text,q,err)
    summary=dict(fixtures=len(inputs),parsed=parts,rejected=rejected,max_absolute_error=maxerr)
    print('Python / JavaScript',summary)
    return summary

def main():
    assert json.loads((ROOT/'frozen.json').read_text())==freeze()
    for panel,digest in HASHES.items():
        assert hashlib.sha256((ROOT/panel/'dialogues.txt').read_bytes()).hexdigest()==digest
    assert build()==(ROOT/'viewer/engine.js').read_bytes()
    assert OUTPUT.read_bytes()==render()
    result=unittest.TextTestRunner().run(unittest.defaultTestLoader.loadTestsFromName('test_recall'))
    assert result.wasSuccessful()
    summary=crosscheck()
    target=ROOT/'results/parity.json'
    if target.exists():assert json.loads(target.read_text())['fixtures']==summary['fixtures']
    else:target.write_text(json.dumps(summary,indent=2)+'\n')
    f=ROOT/'SHA256SUMS'
    if f.exists():
        rows=f.read_text().splitlines()
        for line in rows:
            digest,name=line.split('  ',1)
            assert hashlib.sha256((ROOT/name).read_bytes()).hexdigest()==digest,name
        print('Verified checksums',len(rows))

if __name__=='__main__':main()
