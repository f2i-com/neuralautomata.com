"""Audit the archived measurements without requiring PyTorch or retraining."""
import argparse
import csv
import json
from protocol import HERE, SEED, WORLDS, UNKNOWN, generate, peek, stream, summarize, cells


def read_archive():
    summary=json.loads((HERE/'results.json').read_text())
    with (HERE/'traces.csv').open(newline='') as f:
        rows=[{key:int(s) if key in ('world','person') else s if key=='phase'
               else list(map(int,s.split())) for key,s in row.items()} for row in csv.DictReader(f)]
    return rows,summary


def verify(replay):
    rows,summary=read_archive()
    k=summary['state']['rollingRecordLimit']
    assert summary['worldSeed']==SEED and summary['worlds']==WORLDS
    assert len(rows)==WORLDS*60==summary['queries']
    for row,(i,phase,q,log,current,saved,latest,table) in zip(rows,stream(generate(),k),strict=True):
        assert i==row['world'] and phase==row['phase'] and q==[row['person'],row['path']]
        assert saved==log[-k:] and len(current)<=k and len(latest)<=30
        assert row['target']==peek(table,q)==row['table']
        assert row['windowTable']==peek({(p,f):v for p,f,v in saved},q)
        # Observed properties of this run. These can change after retraining.
        assert row['compact']==row['recall']==row['grid']==row['table']
        assert row['saved']==row['windowTable']
        assert row['temporary']==peek({(p,f):v for p,f,v in current},q)
    for key,metrics in summary['results'].items():
        assert summarize(rows,key)==metrics
    stats=summary['grid']
    assert summary['results']['grid']==summary['results']['table']
    assert stats['sleeps']==WORLDS*6 and stats['reloads']==WORLDS*2
    assert stats['reads']==sum(len(row['grid']) for row in rows)
    assert stats['missing']==sum(row['grid'][-1]==UNKNOWN for row in rows)
    assert 0<=stats['first']<=stats['reads']-stats['missing']
    if replay:
        g=cells(generate(),'grid')
        assert g['outputs']==[r['grid'] for r in rows] and g['stats']==stats
        assert g['prototypeScalars']==summary['state']['grid']['prototypeScalars']
    print('Verified',len(rows),'archived rows including the grid, both exact controls and reported counts.')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--replay-grid',action='store_true',help='Also rerun the Node grid and compare every trace')
    verify(parser.parse_args().replay_grid)
