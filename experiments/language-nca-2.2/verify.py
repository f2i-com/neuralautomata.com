"""Integrity, behavioural tests, benchmark checks and optional offline browser verification."""
from pathlib import Path
from hashlib import sha256
import json,gzip,subprocess,sys
import pack,preview,report
ROOT=Path(__file__).resolve().parent
def digest(path):return sha256((ROOT/path).read_bytes()).hexdigest()
def check(files):
    for name,want in files.items():assert digest(name)==want,name
def verify(manifest=True):
    if not __debug__:raise RuntimeError('Enable Python assertions.')
    if manifest:
        entries=(ROOT/'checksums.sha256').read_text('utf8').splitlines()
        check({line[66:]:line[:64] for line in entries})
    r=report.result
    check(r('freeze')['files'])
    assert pack.assemble()==pack.OUT.read_bytes()
    assert pack.assemble(mini=True)==pack.MINI.read_bytes()
    assert report.render().encode('utf8')==(ROOT/'study.html').read_bytes()
    ext=r('extension')
    assert digest(preview.OUT)==ext['preview']==r('preview-build')['sha']
    assert digest('preview.py')==r('preview-build')['script']
    for prefix,app in [('mini',pack.MINI),('browser',pack.OUT),('preview',preview.OUT)]:
        for engine in ('chromium','webkit','firefox'):
            record=r(prefix+'-'+engine)
            assert record['offline'] and record['transfer_bytes']==0 and record['n']==100
            assert record['standalone_sha256']==digest(app),(prefix,engine)
    for k,rec in r('sizes-browser').items():
        weights=ROOT.parent/'language-nca-2.0'/'runs/main'/(k+'-11')/'int8.bin'
        if weights.is_file():
            b=pack.assemble(weights)
            assert len(b)==rec['package_bytes'] and sha256(b).hexdigest()==rec['package_sha256'],k
    assert r('semantic-training')['runs']['matchedFoils']['sha']==digest('viewer/semantic-weights.js')
    assert r('semantic-training')['runs']['supervised']['sha']==digest('results/supervised.js')
    assert digest('roles.cjs')==r('roles')['script'] and r('roles')['parity']['disagreements']==0
    assert digest('evaluate.cjs')==r('dialogues')['script']
    assert digest('extension.cjs')==ext['script']
    total=0
    for prefix,summary in [('',r('dialogues')),('extra-',ext)]:
        for name,panel in summary['panels'].items():
            file='results/'+prefix+name+'.jsonl.gz'
            assert digest(file)==panel['trace'],file
            traces=report.trace(prefix+name)
            total+=len(traces)
            if name in ('blind','stress'):assert panel['source']==digest(name+'/panel.json')
            if not prefix:
                assert all(t['full']==t['mini'] for t in traces)
                if name=='blind':
                    assert all(t['full'][k]==t['template'][k]==t['decoder'][k] for t in traces for k in ['values','evidence','action','state'])
            for variant,run in panel['runs'].items():
                assert len(traces)==run['turns']
                assert sum(t[variant]['exact'] for t in traces)==run['exact']
                assert sum(t[variant]['action']=='ANSWER' for t in traces)==run['answered']
                assert len({t['story'] for t in traces}-{t['story'] for t in traces if not t[variant]['exact']})==run['complete']
    assert total==2452
    assert digest('results/generated.jsonl.gz')==r('generated')['traceSha256']
    print('Frozen models, three apps, 9 browser records, 10 trace archives, report and Mini parity verified.',flush=True)
def tests():
    py=[sys.executable,'-B','-X','utf8']
    for command in [py+['blind/verify.py'],py+['review.py','--verify'],py+['sweep22.py','verify'],
                    ['node','generated.cjs','--verify'],['node','--test','reader.test.cjs','viewer/replies.test.cjs']]:
        subprocess.run(command,cwd=ROOT,check=True)
if __name__=='__main__':
    verify()
    if '--test' in sys.argv:tests()
    if '--browser' in sys.argv:subprocess.run([sys.executable,'-B','-X','utf8','test_study.py',str(ROOT)],cwd=ROOT,check=True)
