"""Offline reproduction of Language NCA 2.9 from the supplied files."""
import json
from pathlib import Path
import subprocess
import sys
import bundle

ROOT=bundle.root
sys.path.insert(0,str(ROOT/'book'))
from book import pack as book_pack
from chat import pack as chat_pack

def check_files():
    if bundle.manifest.exists():
        for row in bundle.manifest.read_text('utf8').splitlines():
            sha, name=row.split('  ',1)
            assert bundle.digest(ROOT/name)==sha,name
    for folder, app in [('book',book_pack),('chat',chat_pack)]:
        assert app.assemble()==app.OUT.read_bytes(),folder
        reports=json.loads((ROOT/folder/'browser.json').read_bytes())
        assert set(reports)=={'chromium','firefox','webkit'}
        for r in reports.values():
            assert r['standalone_sha256']==bundle.digest(app.OUT)
            assert not r['remote_requests'] and not r['errors']
    ui=json.loads((ROOT/'results/browser.json').read_bytes())
    assert ui['sha256']==bundle.digest(chat_pack.OUT)
    assert {r['engine'] for r in ui['runs']}==set(reports)
    assert all(not r['errors'] for r in ui['runs'])
    print('Files, both offline builds and browser report fingerprints match.',flush=True)

def run(*cmd):
    print('Running',' '.join(cmd),flush=True)
    subprocess.run(cmd,cwd=ROOT,check=True)

if __name__=='__main__':
    check_files()
    run('node','--test','chat/controller-test.cjs','tests/learning.cjs','book/controls.cjs','chat/store-test.cjs')
    run('node','book/store-test.cjs')
    run('node','chat/dialogue/run.cjs','--verify')
    run('node','chat/dialogue/score.cjs','chat/dialogue/predictions.json')
    run('node','tests/context.cjs')
    run('node','tests/semantic.cjs')
    run('node','meaning/embed.cjs','eval/holdout','eval/legacy')
    run('node','eval/study.cjs','--verify')
    run('node','eval/transfer.cjs','--verify')
    py=[sys.executable,'-B','-X','utf8']
    run(*py,'study.py','--verify')
    if '--models' in sys.argv:
        run(*py,'meaning/train.py','--verify')
    check_files()
    print('Language NCA 2.9 verified.')
