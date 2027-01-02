"""Recreate the initial locked study in isolation. No edits to the working tree."""
import tempfile,shutil,sys,subprocess
from pathlib import Path
import bundle

def run(full=False):
    with tempfile.TemporaryDirectory(prefix="lnca26-") as workspace:
        dest=Path(workspace)
        for p in bundle.files():
            relative=p.relative_to(bundle.root)
            if relative.parts[0] in ('chat','runs') or p.suffix in ['.html','.png']:continue
            (dest/relative).parent.mkdir(exist_ok=True,parents=True)
            shutil.copyfile(p,dest/relative)
        shutil.copyfile(dest/'results/frozen/identity.js',dest/'book/identity.js')
        subprocess.run([sys.executable,'-B','freeze.py'],cwd=dest,check=True)
        if full:
            subprocess.run(['node','evaluate.cjs','--verify'],cwd=dest,check=True)
if __name__=='__main__':run(True)
