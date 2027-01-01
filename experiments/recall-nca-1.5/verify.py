"""Run the trained browser model and CPU implementation on identical fresh inputs."""
import json
import subprocess
import numpy as np
from recall import ROOT,Session,Network,find
from language import examples,ACT,REL,NAMES,SPEAKERS
from export import build
from viewer.pack import render,OUTPUT

JS="""
global.window=global;
require('./viewer/engine.js');
const [tests,sentences]=JSON.parse(require('fs').readFileSync(0,'utf8'));
const resp=tests.map(t=>{
 const r=Recall15.run(...t);
 return [r.error,r.answer,r.scores,r.people,r.sources,r.grid,r.donorGrid,r.ticks,
  r.lines.map(x=>[x.act,x.person,x.relation,x.source,x.value,!!x.error])];
});
process.stdout.write(JSON.stringify([resp,sentences.map(s=>Recall15.parse(s))]));
"""


def cases():
    text='Noor: Will likes red.\nAna: Bill likes blue.\nYasmin: Will works as a pilot.'
    for mode in ['edit','erase','clamp']:
        for cells in [[0],list(range(1,16)),[15],[10,11,14,15],list(range(16))]:
            for alpha in ([.25,.5,.75,1] if mode=='edit' else [1]):
                for lag in (0,4,16,64):
                    yield [text,'What colour does Will like?',dict(mode=mode,cells=cells,source='Noor',
                        value='green',strength=alpha,wait=lag)]
    for sentence in ['Ana: Zoë trusts Søren.','Ana: Maybe Zoë trusts Søren.',
                     'Ana: Zoë trusts Søren.\nAna: I retract my claim about who Zoë trusts.']:
        text="Jin: Zoë trusts Émile.\nNoor: Zoë trusts Émile.\n"+sentence
        for question in ('Who does Zoë trust?','Who does Émile follow?','Where does Ada live?'):
            yield [text,question,{}]
    yield ["Ayako: Jean-Luc lives in Hobart.\nXia: I live in Perth.",'Where does Xia live?',{}]
    yield ["Kai: Zoë lives in Sydney.\nLee: She's a teacher.","What's her job?",{}]
    yield ["Gabi: Renée likes gold.\nAna: If Renée likes blue.","What color does Renée like?",{}]
    yield [text,'Who does Zoë trust?',dict(evict='Émile',reuse='Éva')]
    for n in (3,6,8):
        yield ['\n'.join([f"{s}: O’Neil helps Maël." for s in SPEAKERS[2][:n]]),'Who does O’Neil help?',{}]
    yield ['\n'.join([f"Jin: {n} likes blue." for n in NAMES[2]+['Inês']]),'What colour does Inês like?',{}]


def compare():
    assert build()==(ROOT/'viewer/engine.js').read_bytes()
    assert render()==OUTPUT.read_bytes()
    net=Network()
    inputs=list(cases())
    phrases=[x[0] for x in examples(72004,512,2)]
    data=json.dumps([inputs,phrases]).encode()
    resp,parses=json.loads(subprocess.check_output(['node','-e',JS],cwd=ROOT,input=data))
    assert len(parses)==len(phrases) and len(resp)==len(inputs)
    for text,actual in zip(phrases,parses):
        assert net.parse(text)==actual,(text,net.parse(text),actual)
    peak=norm=0.;ties=0
    for (text,query,opts),(err,answer,scores,names,sources,grid,donor,ticks,roles) in zip(inputs,resp):
        assert not err,(text,query,err)
        g=Session(net)
        for s,y in zip(text.splitlines(),roles,strict=True):
            obj=g.tell(s)
            assert [obj[k] for k in ['act','person','relation','source','value']]+[bool(obj['error'])]==y
        g.wait(6)
        if opts.get('evict'):
            g.reuse(opts['evict'],opts['reuse'])
            # This history has already been completely drained by the lab.
            ticks+=6
        if opts.get('mode')=='edit':
            g.edit('Will','likes','Noor','green',opts['cells'],opts['strength'])
        if opts.get('mode') in ('erase','clamp'):g.damage(opts['cells'],opts['mode']=='clamp')
        g.wait(opts.get('wait',0))
        assert names==g.people and sources==g.sources
        q=net.parse(query,g.people)
        p,r=find(g.people,q['person']),REL.index(q['relation'])
        norm=max(norm,float(np.abs((g.bank[:,p,r].max(axis=(-1,-2)) if p>=0 else np.zeros(16))-grid).max()))
        if opts.get('source'):
            norm=max(norm,float(np.abs(g.bank[:,p,r,0,2]-donor).max()))
        y,prob=g.ask(query)
        assert ticks==g.ticks
        expected=dict(zip(g.labels,prob))
        assert len(scores)==len(expected)
        diff=max(abs(expected[x['value']]-x['prob']) for x in scores)
        peak=max(peak,diff)
        if abs(scores[0]['prob']-scores[1]['prob'])<1e-9:ties+=1
        assert y==answer,(text,opts,y,answer,diff)
    result=dict(cases=len(inputs),parsed=len(parses),max_probability_error=peak,grid_error=norm,ties=ties)
    print(result)
    assert peak<1e-5 and norm<1e-5
    return result


if __name__=='__main__':compare()
