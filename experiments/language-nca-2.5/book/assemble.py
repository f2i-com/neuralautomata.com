"""Use exactly the main reader weights and worker definitions in Book Mode."""
from pathlib import Path
import json,sys
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent))
import build
def worker_source():
    packed=build.assemble().decode('utf8')
    script,_=json.JSONDecoder().raw_decode(packed.split('new Blob([',1)[1])
    script=script.split("if(typeof module!=='undefined'&&module.exports)module.exports={createDispatch};")[0]
    assert 'function createDispatch(' in script and 'self.onmessage=' not in script
    return script+"\n;\n"+'\n;\n'.join((here/name).read_text('utf8') for name in ['store.js','query.js','worker.js'])
