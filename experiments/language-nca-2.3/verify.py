"""Check the standalone readers, studies, traces and regression reports."""
import argparse,hashlib,json,subprocess,sys,os,tempfile
from pathlib import Path
import pack,study
from routed import lock,pack_routed,study_routed
root=Path(__file__).resolve().parent
def command(*args,env=None):
    subprocess.run(args,check=True,cwd=root,env=env)
def digest(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--replay',action='store_true',help='Requires the sibling 2.2 Preview build')
    parser.add_argument('--browser',action='store_true')
    parser.add_argument('--torch',action='store_true')
    args=parser.parse_args()
    manifest=root/'checksums.sha256'
    lines=manifest.read_text().splitlines()
    for line in lines:
        h,f=line.split('  ',1)
        assert digest(root/f)==h,f
    print('Verified',len(lines),'files')
    lock.verify()
    assert pack.OUT.read_bytes()==pack.assemble()
    assert pack_routed.OUT.read_bytes()==pack_routed.assemble()
    for k in ('chromium','firefox','webkit'):
        base=json.loads((root/'results/browser.json').read_text())[k]
        routed=json.loads((root/f'routed/results/{k}.json').read_text())
        for f,check in ((pack.OUT,base),(pack_routed.OUT,routed)):
            assert check['standalone_sha256']==digest(f) and check['offline'] and check['transfer_bytes']==0
    with tempfile.TemporaryDirectory() as folder:
        for stud,dest in ((study,root),(study_routed,root/'routed')):
            p=Path(folder)/'study.html'
            stud.build(output=p)
            assert p.read_bytes()==(dest/'study.html').read_bytes()
    command(sys.executable,'-B','independent/validate.py')
    command('node','--test','events.test.cjs','viewer/replies.test.cjs',env={**os.environ,'ROUTED':''})
    command('node','--test','events.test.cjs',env={**os.environ,'ROUTED':'1'})
    command('node','probe/score.cjs','--verify')
    command('node','routed/annotate.cjs','--verify')
    command(sys.executable,'-B','score.py','--verify')
    for flags in [[],['--routed']]:
        command('node','regression.cjs',*flags,'--verify')
        if args.replay:command('node','evaluate.cjs',*flags,'--verify')
    if args.torch:command(sys.executable,'-B','parity.py')
    if args.browser:
        for b in ('chromium','firefox','webkit'):
            for f in [pack.OUT,pack_routed.OUT]:
                command(sys.executable,'-B','viewer/test_viewer.py','--browser',b,'--html',str(f),'--no-bench')
    print('Reader, studies, evidence and reports verified.')
if __name__=='__main__':main()
