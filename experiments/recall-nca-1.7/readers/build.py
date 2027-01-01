"""Package only the frozen scoring heads in the self-contained viewer."""
from pathlib import Path
import json
from base.frozen.recall import Network

ROOT=Path(__file__).resolve().parent
def build():
    weights={i:{k:v.tolist() for k,v in Network(i).m.items() if k.startswith(('status.','candidate.'))}
             for i in range(1,6)}
    js=(ROOT/'engine.template.js').read_text(encoding='utf8')
    models=json.loads((ROOT/'results'/'models.json').read_text())
    js=js.replace('__DIAGNOSTIC__',json.dumps(models[models['chosen']]['state'],separators=(',',':')))
    (ROOT/'engine.js').write_text(js.replace('__WEIGHTS__',json.dumps(weights,separators=(',',':'))),
                                  encoding='utf8',newline='\n')

if __name__=='__main__':build()
