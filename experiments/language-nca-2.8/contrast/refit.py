"""Optional CPU refit in a temporary folder. Original checkpoint files stay untouched."""
from pathlib import Path
import hashlib, json, shutil, subprocess, sys, tempfile

here = Path(__file__).resolve().parent
with tempfile.TemporaryDirectory() as d:
    work = Path(d)/'contrast'
    work.mkdir()
    (work.parent/'chat').mkdir()
    for name in ['PROTOCOL.md','train.py','families.py','features.cjs','calibrate.cjs',
                 '../chat/continual.js','../chat/contrast.js','../chat/vectors.js']:
        shutil.copyfile(here/name,work/name)
    subprocess.run([sys.executable,'-X','utf8','-B','train.py'],cwd=work,check=True)
    subprocess.run(['node','calibrate.cjs'],cwd=work,check=True)
    expected=json.loads((here/'fit-report.json').read_bytes())
    observed=json.loads((work/'fit-report.json').read_bytes())
    for name,digest in expected['sha256'].items():
        assert digest==hashlib.sha256((work/name).read_bytes()).hexdigest(),name
    assert expected['scores']==observed['scores']
    assert (here/'cutoffs.json').read_bytes()==(work/'cutoffs.json').read_bytes()
    print('Byte-identical projections, training inputs, transferred examples and validation checks.')
