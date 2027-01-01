"""Regenerate budgets, gate parameters and diagnostic tables without a GPU."""
import csv
from collections import defaultdict
import json
from pathlib import Path
from statistics import mean

ROOT=Path(__file__).resolve().parent
ACTS=['A says','B says','A retracts','B retracts','Maybe','Asks','Jokes','Chat']


def write(name,rows):
    with (ROOT/name).open('w',newline='',encoding='utf8') as f:
        w=csv.DictWriter(f,fieldnames=rows[0].keys())
        w.writeheader()
        w.writerows(rows)


def main():
    budgets=[]; gates=[]; by_group=defaultdict(list)
    for stage in ['pilot','screen','guided','runs']:
        for path in sorted((ROOT/stage).glob('*/seed-*.json')):
            m=json.loads(path.read_text())
            options=m['options']
            kind=m['model']
            if stage=='pilot':
                kind={'main':'free','soft':'softfree'}[kind]
            row=dict(stage=stage,model=kind,seed=m['seed'],params=m['params'],steps=options['steps'],
                     batch=options['batch'],episodes=options['steps']*options['batch'],
                     turns=m['turns'],aux=options.get('aux',0),seconds=m['seconds'],
                     peak_bytes=m['peak'],device=m['hardware'],dev=m['dev'],unknown=m['unknown'],
                     conflict=m['conflict'],train_digest=m['train_digest'],checkpoint=path.with_suffix('.pt').relative_to(ROOT).as_posix())
            assert (ROOT/row['checkpoint']).exists()
            budgets.append(row)
            by_group[stage,kind].append(row)
            for act,(wa,wb,ea,eb) in zip(ACTS,m['gates']):
                gates.append(dict(stage=stage,model=kind,seed=m['seed'],act=act,wA=wa,wB=wb,eA=ea,eB=eb))
    for (group,kind),rows in by_group.items():
        print(group,kind,len(rows),sum(r['turns'] for r in rows),round(mean(r['dev'] for r in rows)*100,3))
    for seed in range(1,6):
        jobs=[r for r in budgets if r['stage']=='runs' and r['seed']==seed]
        assert len(jobs)==8 and len(set(r['train_digest'] for r in jobs))==1
    assert len(budgets)==56
    print('Total jobs, presentations, turns, seconds',len(budgets),sum(r['episodes'] for r in budgets),
          sum(r['turns'] for r in budgets),round(sum(r['seconds'] for r in budgets),2))
    write('budgets.csv',budgets)
    write('gates.csv',gates)

    with (ROOT/'challenge.csv').open() as f:
        scores=list(csv.DictReader(f))
    with (ROOT/'dialogue.csv').open() as f:
        dialogues=list(csv.DictReader(f))
    summary=[]
    for kind in dict.fromkeys(row['model'] for row in scores):
        group=[row for row in scores if row['model']==kind]
        d=[row for row in dialogues if row['model']==kind]
        result=dict(model=kind,dev=mean(r['dev'] for r in by_group['runs',kind]))
        for test in dict.fromkeys(r['test'] for r in group):
            values=[float(r['accuracy']) for r in group if r['test']==test]
            assert len(values)==5
            result[test]=mean(values)
        assert len(d)==5
        result['switching']=mean(float(r['accuracy']) for r in d)
        result['perfect_sessions']=sum(int(r['perfect_sessions']) for r in d)
        summary.append(result)
        print(kind,*[round(result[k]*100,2) for k in ['dev','gap_0','gap_8','gap_32','gap_128','gap_256',
                       'gap_512','maybe_512','live_128','reader_lost','switching']],result['perfect_sessions'])
    write('summary.csv',summary)


if __name__=='__main__':main()
