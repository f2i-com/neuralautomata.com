"""Build book inference on the same frozen passage modules as 2.5."""
from pathlib import Path
import sys
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent))
import passage
def worker_source():
    return passage.worker()+"\n;\n"+'\n;\n'.join((here/name).read_text('utf8') for name in ['store.js','antecedent.js','identity.js','query.js','worker.js'])
