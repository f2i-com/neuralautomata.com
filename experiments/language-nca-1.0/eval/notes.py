"""Post-freeze fictional project notes. Keep privileged term definitions outside the learned path."""
from collections import defaultdict
import random,hashlib,tempfile,subprocess,sys,json,torch
from pathlib import Path
from lnca.store import Store
from lnca.portable import portable
from lnca.train import ROOT,digest,report
from lnca.tokens import PERSON
from lnca.runtime import parse_action,parse_query
from .score import model_digest

def execute(db):
    r,info=portable()
    with Store(path=db) as s:
        trace=s.trace('P3',['trusts','city'])
        return dict(hash=model_digest(r.m),digest=s.digest(),trace=trace,deleted=s.read('P8','city'),
                    ephemeral=s.read('P9','city'),term=s.read('P6','definition'))
def run():
    torch.set_num_threads(2)
    r,info=portable()
    def freeze():
        return dict(weights=model_digest(r.m),**{key:digest(ROOT/key) for key in
            ['viewer/weights.js','lnca/runtime.py','lnca/store.py','lnca/tokens.py','lnca/grid.py','eval/notes.py']})
    original=freeze()
    rng=random.Random(819271321)
    def label():return 'Z'+''.join(rng.choice('aeltroynih') for i in range(8))
    worlds=[]
    for i in range(32):
        names=[label() for _ in range(3)]
        reg=dict(zip(names,rng.sample(PERSON,3)))
        a,b,c=names
        old,new,wrong=rng.sample(['Perth','Sydney','Darwin','Hobart'],3)
        notes=[('S0',f'{a} trusts {b}.'),('S0',f'{b} lives in {old}.'),
               ('S0',f'Correction, {b} lives in {new}.'),('S1',f'{b} lives in {wrong}.')]
        q=[('S0',f'Where does the person {a} trusts live?',reg),('S1',f'Where does {c} live?',reg)]
        ops=r.interpret([(speaker,text,reg) for speaker,text in notes])
        s=Store()
        checks=[]
        def ask(k):
            state=s.digest()
            plan=parse_query(r.interpret([q[k]])[0])
            path=s.trace(*plan) if plan else []
            assert state==s.digest()
            return dict(plan=plan,trace=path,hash=state)
        for j,(op,(src,text)) in enumerate(zip(ops,notes)):
            e=parse_action(src,op)
            if e and e[0]=='WRITE':s.write(*e[1:])
            if j>0:checks.append(ask(0))
        checks.append(ask(1))
        targets=[old,new,'Conflict','Unknown']
        correct=[bool(z['trace'] and z['trace'][-1]['value']==t) for z,t in zip(checks,targets)]
        worlds.append(dict(i=i,notes=notes,ops=ops,registry=reg,questions=[t[1] for t in q],targets=targets,
                           reads=checks,ok=correct))
    assert original==freeze()
    with tempfile.TemporaryDirectory() as tmp:
        db=Path(tmp)/'ledger.sqlite'
        with Store(db) as base:
            base.write('S0','P3','trusts','P7')
            base.write('S0','P7','city','Hobart')
            base.write('S0','P6','definition','a record checked by two reviewers')
            base.write('S0','P8','city','Darwin')
            base.retract('S0','P8','city')
            branch=base.copy()
            branch.write('S1','P9','city','Perth')
            assert branch.read('P9','city')=='Perth'
            mark=base.digest()
        fresh=json.loads(subprocess.check_output([sys.executable,'-B','-X','utf8','-m','eval.notes',str(db)],cwd=ROOT))
        assert fresh['digest']==mark and fresh['hash']==original['weights']
        assert fresh['trace'][-1]['value']=='Hobart' and fresh['deleted']==fresh['ephemeral']=='Unknown'
    assert freeze()==original
    summary=dict(confirmed=[sum(r['ok'][j] for r in worlds) for j in range(4)],n=len(worlds))
    report(ROOT/'results/notes.json',dict(frozen=original,learned=summary,privileged_restart=fresh,rows=worlds))
    print(summary,'Privileged SQLite restart OK')
if __name__=='__main__':
    if len(sys.argv)>1:print(json.dumps(execute(sys.argv[1])))
    else:run()
