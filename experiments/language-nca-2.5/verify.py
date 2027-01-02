"""Verify a checkout or the extracted ZIP. No web service required."""
import argparse,hashlib,json,subprocess,sys,tempfile
from pathlib import Path
import bundle,freeze,pack,build,study
from paths import lock
from paths import pack as paths_pack
from paths import study as paths_study
from book import freeze as book_lock
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root/'book'))
from book import pack as book_pack
def cmd(*args):
    print('>',*args,flush=True)
    subprocess.run(list(args),check=True,cwd=root)
def read(path):return json.loads((root/path).read_text('utf8'))
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--replay',action='store_true',help='Repeat all non-novel controls, including the frozen speech benchmarks.')
    parser.add_argument('--novels',action='store_true',help='Requires the two external editions in kit/runs/.')
    parser.add_argument('--browser',action='store_true',help='Run Chromium acceptance on both main readers.')
    args=parser.parse_args()
    for line in bundle.manifest.read_text('utf8').splitlines():
        h,p=line.split('  ',1)
        assert sha(root/p)==h,p
    freeze.verify();lock.verify();book_lock.check()
    for seed in (11,23,47):
        record=read(f'results/fit-{seed}.json')
        assert sha(root/'fit.py')==record['source']
        assert sha(root/('viewer/speech-weights.js' if seed==11 else f'results/speech-{seed}.js'))==record['sha256']
    frozen=root/'paths/Language NCA 2.5 Paths.html'
    for module,path,report in [(pack,pack.OUT,'results/browser.json'),(build,build.OUT,'results/main-browser.json'),
          (paths_pack,frozen,'paths/browser.json'),(book_pack,book_pack.OUT,'book/browser.json')]:
        assert module.assemble()==path.read_bytes(),path
        banks=read(report)
        for browser in ('chromium','firefox','webkit'):
            entry=banks[browser]
            assert entry['standalone_sha256']==sha(path),(browser,path)
            assert not entry.get('remote_requests',0) and not entry.get('transfer_bytes',0)
    assert read('book/austen-browser.json')['standalone_sha256']==sha(book_pack.OUT)
    py=sys.executable
    with tempfile.TemporaryDirectory() as folder:
        p=Path(folder)/'study.html'
        for module,base in ((study,root),(paths_study,root/'paths')):
            module.build(output=p)
            assert p.read_bytes()==(base/'study.html').read_bytes()
    for script in ('independent/validate.py','reserve/validate.py','score.py','paths/score_paths.py'):
        cmd(py,'-B','-X','utf8',script,'--verify')
    cmd('node','--test','tests/reader.cjs','book/controls.cjs','kit/guards.cjs')
    cmd('node','book/store-test.cjs')
    cmd('node','kit/replay.cjs','--verify')
    cmd('node','book/full.cjs','--verify')
    cmd(py,'-B','-X','utf8','book/study.py','--verify')
    if args.replay:
        for script in ('evaluate.cjs','paths/evaluate.cjs','reader/study.cjs','regression.cjs','paths/regression.cjs','reader/regression.cjs'):
            cmd('node',script,'--verify')
    if args.novels:
        cmd('node','kit/books.cjs')
        cmd('node','kit/natural.cjs','--verify')
        cmd('node','kit/replay.cjs','--markers','--verify')
        cmd('node','book/evaluate.cjs','--verify','--novels')
    if args.browser:
        cmd(py,'-B','-X','utf8','viewer/test_viewer.py','--no-bench','--html',str(build.OUT))
        cmd(py,'-B','-X','utf8','book/test_browser.py','--browser','chromium')
    print('Verified Language NCA 2.5.')
if __name__=='__main__':main()
