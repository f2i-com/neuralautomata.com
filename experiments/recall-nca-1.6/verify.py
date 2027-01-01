"""Compare 1.6 Python with the packaged JavaScript, including missed questions."""
import json
import subprocess
import numpy as np
from dialogue import ROOT,Session,Reader
from export import build
from evaluate import cases
from viewer.pack import render,OUTPUT

JS="""
global.window=global;
require('./viewer/engine.js');
const prompts=JSON.parse(require('fs').readFileSync(0,'utf8'));
const out=prompts.map(([text,q])=>{
 const result=Recall16.run(text,q);
 return {error:result.error,answer:result.answer,probs:Object.fromEntries(result.scores.map(s=>[s.value,s.prob])),
         lines:result.lines.concat([result.question]).map(line=>[line.act,line.source,line.person,line.relation,line.value,!!line.error])};
});
process.stdout.write(JSON.stringify(out));
"""


def prompts():
    for file,annotated in [('frozen/fresh/dialogues.txt',False),('frozen/fieldtest/conversations.txt',True),
                           ('heldout/dialogues.txt',False),('finalpanel/dialogues.txt',False)]:
        for _,_,op,sentence,_ in cases(ROOT/file,annotated):
            if op=='start':lines=[]
            else:
                if op=='?':yield lines.copy(),sentence
                lines.append(sentence)
    yield ['Noor: Zoë lives in Perth.', 'Dino: Liv likes blue.', 'Noor: Make that Darwin.'],'Where does Zoë live?'
    yield ['Jin: Émile likes green.', 'Jin: I meant gold, not red.',
           'Jin: I take back my claim that Émile likes green.'],'What is his favourite colour?'
    yield ['Dara: Inez trusts Teo.', 'Dara: She helps him.'],'Who does Inez help?'
    yield ['Hana: I live in Sydney.', 'Hana: Actually, make that Perth.'],'Where does Hana live?'
    yield [],'Where does she live?'


def tags(r):
    return [r[k] for k in ('act','source','person','relation','value')]+[bool(r['error'])]


def compare():
    assert build()==(ROOT/'viewer/engine.js').read_bytes()
    assert render()==OUTPUT.read_bytes()
    batch=list(prompts())
    raw=json.dumps([['\n'.join(rows),q] for rows,q in batch]).encode()
    output=json.loads(subprocess.check_output(['node','-e',JS],input=raw,cwd=ROOT))
    net=Reader()
    peak=0.;responses=0;parses=0;ties=0
    for (lines,q),browser in zip(batch,output,strict=True):
        g=Session(net)
        decoded=[tags(g.tell(line)) for line in lines]
        decoded.append(tags(g.parse(q)))
        for a,b,text in zip(decoded,browser['lines'],lines+[q],strict=True):
            assert a==b,(a,b,text)
            parses+=1
        g.wait(6)
        try:y,p=g.ask(q)
        except ValueError:
            assert browser['error'],(lines,q,browser)
            continue
        assert not browser['error'] and y==browser['answer'],(y,browser,q)
        scores=np.array([browser['probs'][name] for name in g.labels])
        assert np.isfinite(scores).all()
        peak=max(peak,float(abs(p-scores).max()))
        ties+=int(np.diff(np.sort(p)[-2:])[0]<1e-9)
        responses+=1
    assert peak<1e-5
    print('prompts',len(batch),'parses',parses,'scored',responses,'near ties',ties,'max error',peak)


if __name__=='__main__':compare()
