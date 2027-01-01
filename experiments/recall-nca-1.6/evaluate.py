"""Replay earlier English and separate held-out dialogues using identical, live questions."""
import argparse,csv,hashlib,json
from pathlib import Path
from dialogue import ROOT,Reader,Session,old,normalize

OUT=ROOT/'results'


def write(name,rows):
    OUT.mkdir(exist_ok=True)
    with (OUT/name).open('w',encoding='utf8',newline='') as f:
        writer=csv.DictWriter(f,fieldnames=rows[0].keys())
        writer.writeheader()
        writer.writerows(rows)


def cases(file,annotated=False):
    for row in file.read_text(encoding='utf8').splitlines():
        if not row.strip():continue
        if row.startswith('#'):
            _,category,case=row.split(maxsplit=2)
            reports={}
            yield category,case,'start','',''
            continue
        if annotated:
            label,sentence=row.split(' | ',1)
            op,*args=label.split()
            goal=''
            if op=='?':
                p,r=args
                active={v for (src,q,b),v in reports.items() if (q,b)==(p,r)}
                goal='Unknown' if not active else next(iter(active)) if len(active)==1 else 'Conflict'
            if op=='+':reports[tuple(args[:3])]=args[3]
            if op=='-':reports.pop(tuple(args),None)
        elif row.startswith('? '):
            goal,sentence=row[2:].split(' | ',1);op='?'
        else:
            goal,sentence,op='',row,'statement'
        yield category,case,op,sentence,goal


def compare(file,annotated=False,session_class=Session):
    records=[]
    for seed in range(1,6):
        new=Reader(seed)
        prior=old.Network(seed)
        for version in ('1.5','1.6 no context','1.6'):
            for category,case,op,sentence,truth in cases(file,annotated):
                if op=='start':
                    g=old.Session(prior) if version=='1.5' else session_class(new,context=version=='1.6')
                    line=0
                    continue
                line+=1
                answer=prob=correct=''
                if op=='?':
                    parse=prior.parse(sentence,g.people) if version=='1.5' else g.parse(sentence)
                    try:
                        answer,probabilities=g.ask(sentence)
                        prob=float(max(probabilities))
                    except ValueError as e:parse['error']=str(e)
                    correct=int(normalize(answer)==normalize(truth))
                else:parse=g.tell(sentence)
                records.append(dict(seed=seed,model=version,category=category,dialogue=case,line=line,
                               kind=op,sentence=sentence,expected=truth,answer=answer,correct=correct,score=prob,
                               error=parse['error'],act=parse['act'],person=parse['person'],relation=parse['relation'],
                               value=parse['value'],speaker=parse['source'],reason=parse.get('reason','')))
    return records


def summarize(rows):
    result=[]
    for model in ('1.5','1.6 no context','1.6'):
        for cat in dict.fromkeys(r['category'] for r in rows):
            for seed in [1,2,3,4,5,'all']:
                sub=[r for r in rows if r['model']==model and r['category']==cat and (seed=='all' or r['seed']==seed)]
                q=[r for r in sub if r['kind']=='?']
                sessions={(r['dialogue'],r['seed']) for r in q}
                missed={(r['dialogue'],r['seed']) for r in q if not r['correct']}
                result.append(dict(model=model,category=cat,seed=seed,correct=sum(r['correct'] for r in q),questions=len(q),
                         perfect=len(sessions)-len(missed),sessions=len(sessions),
                         rejected_questions=sum(bool(r['error']) for r in q),
                         rejected_other=sum(bool(r['error']) for r in sub if r['kind']!='?'),
                         noise_reports=sum(r['kind']=='~' and r['act'] in ('report','withdraw') and not r['error'] for r in sub)))
    return result


def run(files,name,session_class=Session):
    rows=[]
    for f,annotated in files:rows.extend(compare(f,annotated,session_class))
    scores=summarize(rows)
    write(name+'_turns.csv',rows)
    write(name+'.csv',scores)
    for r in scores:
        if r['seed']=='all':print(r['model'],r['category'],r['correct'],r['questions'],r['perfect'],r['sessions'],r['noise_reports'])


if __name__=='__main__':
    from first_pass import Session as First
    first=ROOT/'heldout/dialogues.txt'
    final=ROOT/'finalpanel/dialogues.txt'
    assert hashlib.sha256(first.read_bytes()).hexdigest()=='e7a9cf0ca8588cf4bfae53c8460ceb494b2ad76baf21c9e481ea2f855cf77a22'
    assert hashlib.sha256(final.read_bytes()).hexdigest()=='e1e5203cfd2ff585c8673729013a239fe4c41ba2d9c0a932c7c3a531e6589a01'
    run([(ROOT/'frozen/fieldtest/conversations.txt',True),(ROOT/'frozen/fresh/dialogues.txt',False)],'paired')
    run([(first,False)],'initial',First)
    run([(first,False)],'heldout')
    run([(final,False)],'final')
