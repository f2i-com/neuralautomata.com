"""Compare both browser plans with PyTorch on the same inputs, including rejected plans."""
import json, gzip, subprocess
from lnca.io import ROOT,write
from freeze import verify

def run():
    selected=verify()['selection']
    out=ROOT/'results'
    blind=json.loads((out/'blind.json').read_bytes())
    paired=[json.loads(line) for line in gzip.open(out/'paired.jsonl.gz')]
    rows=blind+paired
    js="""
    global.window=global;
    for(const file of ['weights','engine','cells','middle'])require('./viewer/'+file+'.js');
    const questions=JSON.parse(require('fs').readFileSync(0,'utf8'));
    const output=questions.map(([q,r])=>{
        const {plan,oldPlan}=Lab11.decodeQuestion(q,r);
        return [plan,oldPlan].map(p=>p.person?[r[p.person],p.fields]:null);
    });
    const middle=['helps','trusts','follows'].map(middle=>{
        const x=Middle11.run({middle});
        return {question:x.question,plan:x.plan,prior:x.oldPlan,grid:x.grid.answer,old:x.old.answer,
                exact:x.exact.answer,forced:x.shortcut.answer};
    });
    process.stdout.write(JSON.stringify({output,middle}));
    """
    data=json.dumps([[r['question'],r['registry']] for r in rows],ensure_ascii=False).encode()
    raw=subprocess.run(['node','-e',js],input=data,stdout=subprocess.PIPE,cwd=ROOT,check=True)
    result=json.loads(raw.stdout)
    errors=[]
    for row,(new,old) in zip(rows,result['output'],strict=True):
        for k,p in ((selected,new),('pilot',old)):
            expected=row['predictions'][k]
            if p!=expected:errors.append(dict(id=row['id'],model=k,python=expected,browser=p))
    for x,want in zip(result['middle'],['Perth','Hobart','Sydney'],strict=True):
        assert x['grid']==x['exact']==want
        assert x['old']==x['forced']=='Darwin'
    print('Plan comparisons',len(rows)*2,'mismatches',len(errors),errors[:3])
    write(out/'browser-parity.json',dict(comparisons=2*len(rows),mismatches=errors,middle=result['middle']))

if __name__=='__main__':run()
