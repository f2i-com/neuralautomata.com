"""Reproduce a release from the extracted directory with Node 24 and Python 3.11."""
import json,sys,subprocess,hashlib
from pathlib import Path
import bundle
root=bundle.root
sys.path.insert(0,str(root/'book'))
from book import pack as book_pack
from chat import pack as chat_pack

def read(path):return json.loads((root/path).read_bytes())
def run(*args):
    print('>',*args,flush=True)
    p=subprocess.run(args,cwd=root,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
    if p.returncode:
        print(p.stdout[:2150].decode('utf8','replace'))
        if len(p.stdout)>2150:print(p.stdout[-1000:].decode('utf8','replace'))
        p.check_returncode()

def verify():
    for line in bundle.manifest.read_text('utf8').splitlines():
        h,p=line.split('  ',1)
        assert bundle.digest(root/p)==h,p
    for path,digest in read('frozen/hashes.json').items():
        assert bundle.digest(root/'frozen'/path)==digest,path
    assert bundle.digest(root/'chat/vectors.js')==read('results/encoder.json')['sha256']
    for folder,pack in [('chat',chat_pack),('book',book_pack)]:
        assert pack.OUT.read_bytes()==pack.assemble(),folder
        for browser,r in read(folder+'/browser.json').items():
            assert r['standalone_sha256']==bundle.digest(pack.OUT),(folder,browser)
            assert r['remote_requests']==0 and not r['errors'],browser
    assert read('results/browser.json')['sha256']==read('response/browser.json')['bundle']==bundle.digest(chat_pack.OUT)
    for net in read('controls/models.json'):
        path='controls/'+net['kind']+'-'+str(net['seed'])+'.json'
        assert net['sha256']==bundle.digest(root/path),path
        for key in ['raw','guarded']:
            y=[r['expected'] for r in read('controls/cases.json')['controlled']]
            pred=net[key]['predictions']
            assert len(pred)==len(y)
            assert sum((a=='1')==b for a,b in zip(pred,y))==net[key]['correct']
            assert sum(a=='1' and not b for a,b in zip(pred,y))==net[key]['falseFires']
    run('node','--test','chat/controller-test.cjs','tests/learning.cjs','book/controls.cjs','response/test.cjs','chat/store-test.cjs')
    for cmd in [
        'book/store-test.cjs','chat/dialogue/run.cjs --verify','chat/dialogue/score.cjs chat/dialogue/predictions.json',
        'kit28/condition/replay.cjs','kit28/condition/invariants.cjs','kit28/condition/mutation-test.cjs',
        'kit28/learning/score.cjs --self-test','kit28/learning/stream.cjs 11 --check',
        'kit28/condition/replay.cjs tests/adapter.cjs','tests/base.cjs --verify','tests/conditions.cjs --verify',
        'controls/cases.cjs --first --verify','controls/cases.cjs --second --verify','controls/cases.cjs --verify',
        'controls/reserve.cjs --verify','controls/reserve.cjs --reused --verify','controls/reserve.cjs --final --verify',
        'controls/reserve.cjs --final --once --verify','controls/reserve.cjs --final --modified --verify',
        'optional/run.cjs --verify','contrast/calibrate.cjs --verify','contrast/guards.cjs','contrast/sequence.cjs --verify',
        'contrast/roles.cjs --verify','contrast/run.cjs --verify','retention/report.cjs check',
        'response/evaluate.cjs --verify','response/score-review.cjs --self-test']:
        run('node',*cmd.split())
    run(sys.executable,'-B','-X','utf8','study.py','--verify')
    if '--models' in sys.argv:run(sys.executable,'-B','controls/train.py','--verify')
    if '--long' in sys.argv:run('node','retention/run.cjs','verify')
    print('Language NCA 2.8 verified.')
if __name__=='__main__':verify()
