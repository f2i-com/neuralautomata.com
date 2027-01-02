"""Package the second reader with shared assets, worker and five frozen weight sets."""
import sys,hashlib
from pathlib import Path
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent))
import pack
OUT=HERE/'Language NCA 2.4 Precision.html'
def assemble():
    original=pack.inline
    def inline(name):
        if name=='attribution.js':return (HERE/name).read_text('utf8')
        s=original(name)
        if name in ('worker.js','index.html'):s=s.replace('Language NCA 2.4','Language NCA 2.4 Precision')
        return s
    try:
        pack.inline=inline
        return pack.assemble()
    finally:pack.inline=original
if __name__=='__main__':
    data=assemble()
    OUT.write_bytes(data)
    print(OUT.name,len(data),hashlib.sha256(data).hexdigest())
