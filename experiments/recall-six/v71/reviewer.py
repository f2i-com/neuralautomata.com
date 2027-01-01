"""Ship blind transcripts and a local ratings form without labels or model keys."""
import sys, json
from pathlib import Path

def build(root,dest):
    sets={}
    for group,count in [('thread',64),('tip',96),('social',1696)]:
        source=root/('tips' if group=='tip' else 'eval')/'release'/(group+'-pairs.jsonl')
        rows=list(map(json.loads,source.read_text(encoding='utf8').splitlines()))
        expected={'id','left','right','notes'}
        if group!='thread':expected.update(('history','question'))
        fields=('specific','practical','overall') if group=='tip' else ('relevance','context','repetition','preference')
        assert len(rows)==count
        for i,r in enumerate(rows):
            assert r['id']==i and set(r)==expected.union(fields) and not r['notes']
            assert all(r[x] is None for x in fields)
            if group=='thread':
                assert 14<=len(r['left'])==len(r['right'])<=26
                assert all(l[0]==s[0] for l,s in zip(r['left'],r['right']))
        sets[group]=rows
    html=Path(__file__).with_suffix('.html').read_text(encoding='utf8')
    assert html.count('/*CASES*/')==1
    html=html.replace('/*CASES*/',json.dumps(sets,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c'))
    dest.write_text(html,encoding='utf8',newline='\n')
    print('Anonymous comparisons',sum(map(len,sets.values())))
if __name__=='__main__':build(*map(Path,sys.argv[1:]))
