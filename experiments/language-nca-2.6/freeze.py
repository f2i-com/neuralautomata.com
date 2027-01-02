"""Freeze identity inference, not UI or conversational experiments."""
from pathlib import Path
import json,sys,hashlib
root=Path(__file__).resolve().parent
def verify(lock=False):
 files=[root/f for f in ['fit.py','runtime.cjs','evaluate.cjs','passage.py','tests/previous.json','kit/events.js','reader/conversation.js','paths/discourse.js']]
 for folder in ['baseline','book','viewer','independent']:
    files.extend(p for p in (root/folder).iterdir() if p.is_file() and (folder=='independent' or p.suffix in ('.js','.cjs') and p.name not in ['app.js','store-test.cjs','controls.cjs']))
 files.extend((root/'results').glob('antecedent-*.js'))
 data={p.relative_to(root).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(files)}
 assert data['independent/panel.json']=='1cb2f0aeff2461874312b91c6111a676365a3933d661835e4ccedc66d2ec0d0d'
 assert data['independent/stress.json']=='f4aa775580c63073f54bf2de0ecde6cbc46e99bbc597cd85c969bb41ebb70825'
 target=root/'results/freeze.json'
 if lock:
    with target.open('x',encoding='utf8',newline='\n') as f:
        json.dump(dict(primary='current',seed=11,secondary=[23,47],controls=['previous','literal','names','rules'],metric='Exact action, normalized unordered values and supporting sentence set. Non-answers need empty proof. Separate fresh sets and exposed previous stories. Paired family bootstrap 10,000 resamples.',sha256=data),f,indent=2);f.write('\n')
 assert data==json.loads(target.read_text())['sha256']
if __name__=='__main__':verify('--lock' in sys.argv)
