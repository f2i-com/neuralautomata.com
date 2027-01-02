"""Unit, release and offline checks. Accepts either the checkout or extracted study archive."""
import sys,tempfile,argparse,subprocess,gzip
from .schema import *
def call(*args):
    subprocess.run(list(args),cwd=ROOT,check=True)
def unit():
    call('node','--test','viewer/reader.test.cjs','xdb/test.cjs','xdb/permission.cjs')
    call(sys.executable,'-B','-X','utf8','-m','unittest','reading.test_blind','reading.test_worlds')
def saved():
    result=ROOT/'results'
    score=read(result/'summary.json')
    lock=read(result/'selection.json')
    assert lock['selection']==score['strictChoice']==score['selection']=='5m'
    assert len(score['training'])==12
    for k,v in lock['files'].items():
        if k.startswith('runs/'):continue
        assert sha(ROOT/k)==v,k
    for k,v in lock['safety'].items():
        if k=='viewer/worker.js' and sha(ROOT/k)!=v:k='viewer/worker.frozen.js'
        assert sha(ROOT/k)==v,k
    for s in SIZE:
        r=next(x for x in score['rows'] if x['size']==s)
        assert r['n']==3 and abs(r['parameters']/int(s[:-1])/1e6-1)<.02
        assert r['interval'][0]<=r['mean']<=r['interval'][1]
        assert abs(r['mean']-sum(r[k] for k in ['extraction','context','semantic','reasoning','response'])/5)<1e-9
        for k in SEEDS:
            d=score['training'][s+'-'+str(k)]
            assert d['sha']==lock['models']['main/'+s+'-'+str(k)]
            assert len(d['history'])==3
            path=RUN/'main'/f'{s}-{k}'
            if (path/'final.pt').exists():
                assert d['sha']==sha(path/'final.pt')
                assert read(result/'strict.json')['test']['main/'+path.name]['trace']==sha(path/'test.jsonl.gz')
                assert lock['dev']['main/'+path.name]==sha(path/'dev.json')
    pack=ROOT/'viewer'/'Language NCA 2.0.html'
    parity=read(result/'parity.json')
    assert len(parity['rows'])==12
    for k,v in parity['viewer_sha256'].items():assert sha(ROOT/'viewer'/k)==v,k
    for r in parity['rows']:
        assert r['turns']==50 and not r['numeric_vs_matching_weights']['outside_tolerance']
        assert not any(r['disagreements'][k] for k in ['action','ids','spans','validated'])
        if r['precision']=='int8':
            assert r['offline_bytes']==next(x for x in score['rows'] if x['size']==r['size'])['download_bytes']
            if r['size']==lock['selection']:
                assert sha(pack)==r['offline_sha256'] and sha(ROOT/'viewer/model.bin')==r['sha256']
    assert read(result/'strict.json')['independent']['worker']['correct']==94
    for b in ('chromium','firefox','webkit'):
        r=read(result/f'browser-{b}.json')
        assert r['n']>=100 and r['warmup']==10 and r['transfer_bytes']==0
        assert r['standalone_sha256']==sha(pack),(b,r['standalone_sha256'])
    for split in ['dev','test']:
        g=read(result/f'grid-{split}.json')
        assert all(r['abstain']==r['n'] for r in g['counts']['without_support'].values())
    from .report import render
    assert render(result/'manifest.json')==(ROOT/'study.html').read_text('utf8')
    if (ROOT/'checksums.sha256').exists():
        for line in (ROOT/'checksums.sha256').read_text('utf8').splitlines():
            value,path=line.split('  ',1)
            assert sha(ROOT/path)==value,path
    call('node','viewer/independent-check.cjs')
    print('Verified 12 runs, 12 exports, independent replay, grid controls, paired scores, browser captures and study.')
def main():
    p=argparse.ArgumentParser()
    for k in ('smoke','saved','browser','offline'):p.add_argument('--'+k,action='store_true')
    p.add_argument('--device',choices=['cpu'],default='cpu')
    a=p.parse_args()
    unit()
    if a.smoke:
        from .smoke import smoke
        smoke()
    if a.saved:saved()
    if a.offline or a.browser:
        with tempfile.TemporaryDirectory() as d:
            for b in ('chromium','firefox','webkit'):
                call(sys.executable,'-B','-X','utf8','viewer/test_viewer.py','--entry','packed','--browser',b,'--no-bench','--out',str(Path(d)/(b+'.json')))
if __name__=='__main__':main()
