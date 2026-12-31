"""Audit the archived measurements without requiring PyTorch or retraining."""
import argparse
import csv
import json
from pathlib import Path
from protocol import HERE, SEED, WORLDS, UNKNOWN, generate, peek, stream, summarize, cells


def read_archive(folder=HERE):
    summary=json.loads((folder/'results.json').read_text())
    with (folder/'traces.csv').open(newline='') as f:
        rows=[{key:int(s) if key in ('world','person') else s if key=='phase'
               else list(map(int,s.split())) for key,s in row.items()} for row in csv.DictReader(f)]
    return rows,summary


def compare(rows,summary,folder):
    """Compare every step, including unknowns and incorrect predictions."""
    if folder.resolve()==HERE:
        raise ValueError('Supply the benchmark folder from a separate run')
    fresh,other=read_archive(folder)
    if len(fresh)!=len(rows) or other['worldSeed']!=summary['worldSeed']:
        raise ValueError('Use the same worlds and query count in both runs')
    keys=('world','phase','person','path','target')
    for i,(a,b) in enumerate(zip(rows,fresh,strict=True)):
        if any(a[k]!=b[k] for k in keys):
            raise ValueError(f'Mismatched question or expected path at row {i+1}')
    training=other['training']
    if training!=json.loads((folder/'training.json').read_text()):
        raise ValueError('Training curve and evaluation report are from different runs')
    for k in ('seed','steps','batch','parameters'):
        if training[k]!=summary['training'][k]:
            raise ValueError('Different training setting for '+k)
    errors=[]
    count=0
    for key in summary['results']:
        diff=sum(a[key]!=b[key] for a,b in zip(rows,fresh,strict=True))
        count+=sum(len(row[key]) for row in fresh)
        if diff or other['results'][key]!=summarize(fresh,key):
            errors.append(key)
        t=other['timing'][key]
        print(key, 'changed traces',diff,'of',len(rows),'median',t['medianMs'],'ms, p95',t['p95Ms'],'ms')
    if errors:
        raise ValueError('Changed predictions or inconsistent metrics for '+', '.join(errors))
    for k in ('worlds','queries','weights','state','grid','results'):
        if summary[k]!=other[k]:
            raise ValueError('Changed summary for '+k)
    print('Matched',len(rows)*len(summary['results']),'reader paths and',count,'values or stops.')
    print('Trace files byte-identical:',(HERE/'traces.csv').read_bytes()==(folder/'traces.csv').read_bytes())
    print('Development checkpoints with different scores:',
          [a['step'] for a,b in zip(summary['training']['development'],training['development'],strict=True) if a!=b])


def verify(replay,repeat=None):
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
    if repeat is not None:
        compare(rows,summary,repeat)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--replay-grid',action='store_true',help='Also rerun the Node grid and compare every trace')
    parser.add_argument('--compare',type=Path,metavar='DIR',help='Check every prediction against a second benchmark folder')
    args=parser.parse_args()
    verify(args.replay_grid,args.compare)
