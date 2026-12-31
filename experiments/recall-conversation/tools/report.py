"""Create an offline viewer for the recorded trials. No network or model required."""
from pathlib import Path
import csv
import json
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'benchmark'))
from protocol import NAMES, FIELDS, WORDS


def report():
    with (ROOT/'benchmark/traces.csv').open(encoding='utf8',newline='') as f:
        rows = list(csv.DictReader(f))
    with (ROOT/'evaluation/overlap.json').open(encoding='utf8') as f:
        overlap = json.load(f)
    with (ROOT/'evaluation/results.json').open(encoding='utf8') as f:
        study = json.load(f)
    records=[q for q in study['audit']['rows'] if not q.get('control')]
    unseen=[]
    for row, meta in zip(records,overlap['rows'],strict=True):
        assert row['input']==meta['question']
        if (meta['training'] or meta['validation'] or meta['previousStudy']
                or meta['prompt'] in overlap['priorModelPrompts']):
            continue
        unseen.append([row['input'],row['steps'],row['got']['answer'],row['success'],meta['baselinePass']])
    assert len(rows)==2880 and len(unseen)==37
    grid=json.loads((ROOT/'memory/results.json').read_text(encoding='utf8'))
    grid.pop('runs')
    links=json.loads((ROOT/'association/followup.json').read_text(encoding='utf8'))
    discovery,writer,text=(json.loads((ROOT/folder/'results.json').read_text(encoding='utf8'))
                           for folder in ('discovery','writer','text'))
    discovery.pop('runs')
    writing=dict(parameters=writer['config']['parameters'],facts=writer['uniqueFacts'],
                 frames=writer['config']['examples'],totals=writer['totals'],misses=writer['rawMisses'])
    assert len(writing['misses'])==writing['totals']['literal']==writing['totals']['rawMisses']
    assert writing['totals']['attempts']==writing['facts']*16
    assert text['context']==3 and all(len(set(r['long']))==1 for r in text['rows'])
    assert text['total']==8*len(text['rows'])
    text['fits']=len(text.pop('rows'))
    text['example'].pop('summaries')
    story=json.loads((ROOT/'story/results.json').read_text(encoding='utf8'))
    story_rows=story.pop('rows')
    assert len(story_rows)==story['worlds']*len(story['groups'])
    for key,group in story['groups'].items():
        trials=[r for r in story_rows if r['id']==key]
        assert len(trials)==group['n']==story['worlds']
        for stage in ('alone','supplied','checked'):
            for grade in ('right','wrong','wait'):
                assert sum(r['grades'][stage]==grade for r in trials)==group[stage][grade]
        # Keep just one example per challenge, prioritising a draft that needed checking.
        example=next((r for r in trials if r['grades']['supplied']=='wrong'),
                     next((r for r in trials if r['grades']['alone']!='right'),trials[0]))
        group['example']=example
    assert all(row['grid']==row['target'] for row in rows)
    data = dict(grid=grid,links=links,words=WORDS+['Unknown'],fields=FIELDS,trials=rows,unseen=unseen,
                forecasts=discovery,writing=writing,training=text,storyStudy=story)
    payload = json.dumps(data,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')
    source = (ROOT/'tools/study.html').read_text(encoding='utf8')
    return source.replace('/*MEASUREMENTS*/',payload).encode('utf8')


if __name__=='__main__':
    filename=ROOT/'study.html'
    if '--check' not in sys.argv:
        filename.write_bytes(report())
    assert filename.read_bytes()==report(), "Run python -B tools/report.py"
    print('Viewer matches Story, discovery, writer, browser training, 2,880 paths and 37 new phrasings.')
