"""Gather only synthetic passage IDs and text for the offline explorer."""
from pathlib import Path
import json
here=Path(__file__).resolve().parent
(here/'passages').mkdir(exist_ok=True)
for name,src in {'blind':'blind','stress':'stress','conversation':'../language-nca-2.1/independent','travel':'../language-nca-2.1/movement-heldout','archive':'../language-nca-2.0/independent'}.items():
    stories=[dict(id=s['id'],text=s['text']) for s in json.loads((here/src/'panel.json').read_bytes())]
    (here/'passages'/(name+'.json')).write_text(json.dumps(stories,ensure_ascii=False,indent=2)+'\n','utf8',newline='\n')
