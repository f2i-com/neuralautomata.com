"""Reproduce pre-revision multi-hop scores in a clean, temporary directory."""
from pathlib import Path
import tempfile,subprocess,shutil,json,sys
from evaluate import ROOT,check

def main():
    check()
    archive=ROOT/'first_path'
    with tempfile.TemporaryDirectory(prefix='original-hop-') as d:
        tmp=Path(d)
        (tmp/'viewer').mkdir()
        shutil.copytree(ROOT/'chainblind',tmp/'chainblind')
        shutil.copytree(ROOT/'holdout',tmp/'holdout')
        for name in ['freeze.json',*json.loads((archive/'freeze.json').read_text())]:
            if name=='viewer/engine.js':continue
            dst=tmp/name
            dst.parent.mkdir(exist_ok=True,parents=True)
            shutil.copyfile(archive/name if (archive/name).exists() else ROOT/name,dst)
        for cmd in ['export.py','chain_evaluate.py']:
            subprocess.run([sys.executable,'-X','utf8','-B',cmd],cwd=tmp,check=True)
        for file in ['multi_hop.json','multi_hop.csv']:
            assert (tmp/'results'/file).read_bytes()==(archive/'results'/file).read_bytes(),file
        print('First multi-hop result files reproduced byte for byte.')

if __name__=='__main__':main()
