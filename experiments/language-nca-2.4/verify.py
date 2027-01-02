"""Portable offline checks. Full replay additionally uses the local 2.2 and 2.3 archives."""
import argparse,hashlib,json,subprocess,sys,tempfile
from pathlib import Path
import pack,build,study
from precision import lock,pack_precision
from precision import study as strict_study
root=Path(__file__).resolve().parent
def command(*args):
    print('Running',' '.join(map(str,args)),flush=True)
    subprocess.run(args,check=True,cwd=root)
def digest(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--test',action='store_true',help='Accepted for compatibility. Tests are always run.')
    parser.add_argument('--offline',action='store_true',help='The default verification has no network dependency.')
    parser.add_argument('--replay',action='store_true',help='Requires the sibling 2.2 and 2.3 builds')
    parser.add_argument('--browser',action='store_true')
    args=parser.parse_args()
    py=sys.executable
    manifest=root/'checksums.sha256'
    lines=manifest.read_text().splitlines()
    for line in lines:
        h,f=line.split('  ',1)
        assert digest(root/f)==h,f
    print('Verified',len(lines),'files')
    lock.verify()
    for module in (pack,build,pack_precision):
        assert module.OUT.read_bytes()==module.assemble(),module.OUT
    for k in ('chromium','firefox','webkit'):
        base=json.loads((root/'results/browser.json').read_text())[k]
        other=json.loads((root/f'precision/results/{k}.json').read_text())
        final=json.loads((root/f'results/main-{k}.json').read_text())
        for f,check in ((pack.OUT,base),(pack_precision.OUT,other),(build.OUT,final)):
            assert check['standalone_sha256']==digest(f) and check['offline'] and check['transfer_bytes']==0,f
    with tempfile.TemporaryDirectory() as folder:
        for stud,dest in ((study,root),(strict_study,root/'precision')):
            p=Path(folder)/'study.html'
            stud.build(output=p)
            assert p.read_bytes()==(dest/'study.html').read_bytes()
    command(py,'-B','independent/validate.py')
    command('node','--test','tests/worker.test.cjs')
    command('node','tests/replay.cjs','runtime.cjs','--strict')
    for k in ['demos','main_replay','operators','glossary/generate','glossary/run','glossary/isolation','regression']:
        command('node',k+'.cjs','--verify')
    command('node','memory/verify.cjs')
    command('node','time/run.cjs','--replay')
    for prefix in ['','precision/']:
        command(py,'-B',prefix+'score.py','--verify')
    if args.replay:
        for k in ['evaluate','precision/evaluate']:command('node',k+'.cjs','--verify')
        command('node','regression.cjs','--replay')
        command('node','memory/run.cjs')
    if args.browser:
        command(py,'-B','-X','utf8','tests/browser.py')
        for b in ('chromium','firefox','webkit'):
            command(py,'-B','-X','utf8','viewer/test_viewer.py','--browser',b,'--html',str(build.OUT),'--no-bench')
    print('Verified the readers, studies, event proofs, timing artifacts, controls and regression scores.')
if __name__=='__main__':main()
