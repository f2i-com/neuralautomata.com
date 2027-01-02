"""Verify the distributable without training, networking or changing the package."""
import argparse
import json
from pathlib import Path
import subprocess
import sys

import bundle
import replicate
root=bundle.root
sys.path.insert(0,str(root/'book'))
from book import pack as book_pack
from chat import pack as chat_pack

def read(path):
    return json.loads((root/path).read_bytes())

def cmd(*args):
    print('>',*args,flush=True)
    subprocess.run(args,check=True,cwd=root)

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--replay',action='store_true',help='Also run the full seven-way locked reader comparison.')
    parser.add_argument('--novels',action='store_true',help='Requires the two pinned external text files.')
    args=parser.parse_args()
    for line in bundle.manifest.read_text(encoding='utf8').splitlines():
        h,p=line.split('  ',1)
        assert bundle.digest(root/p)==h,p
    for seed in (11,23,47):
        fit=read(f'results/fit-{seed}.json')
        assert fit['source']==bundle.digest(root/'fit.py')
        assert fit['sha256']==bundle.digest(root/('book/antecedent.js' if seed==11 else f'results/antecedent-{seed}.js'))
    for folder,pack in [('book',book_pack),('chat',chat_pack)]:
        assert pack.OUT.read_bytes()==pack.assemble(),folder
        report=read(folder+'/browser.json')
        for engine in ['chromium','firefox','webkit']:
            row=report[engine]
            assert row['standalone_sha256']==bundle.digest(pack.OUT),engine
            assert row['remote_requests']==0 and not row['errors']
    assert read('book/austen-browser.json')['standalone_sha256']==bundle.digest(book_pack.OUT)
    for script in ['independent/validate.py','score.py','study.py','chat/study.py','chat/compare.py']:
        cmd(sys.executable,'-B','-X','utf8',script,'--verify')
    cmd('node','--test','book/controls.cjs','tests/identity.cjs','chat/controller-test.cjs','chat/integration-test.cjs')
    cmd('node','book/store-test.cjs')
    cmd('node','chat/store-test.cjs')
    cmd('node','chat/dialogue/score.cjs','--self-test')
    cmd('node','chat/dialogue/score.cjs','chat/dialogue/predictions.json')
    for file in ['tests/legacy/check','chat/dialogue/run','chat/writer-test','chat/benchmark','chat/adaptation','tests/revised']:
        cmd('node',file+'.cjs','--verify')
    cmd('node','tests/revised.cjs','--first','--verify')
    if args.novels:
        cmd('node','tests/novels.cjs','--verify')
    replicate.run(args.replay)
    print('Verified Language NCA 2.6', 'including full replay.' if args.replay else 'including frozen hashes.')

if __name__=='__main__':main()
