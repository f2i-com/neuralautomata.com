"""Adapt the bundled SoftN storage adapter without changing the SDK."""
from pathlib import Path
root=Path(__file__).resolve().parent
src=(root.parent/'language-nca-2.1/viewer/saved.js').read_text('utf8')
for old,new in [('lnca20-reading','lnca22-reading'),('reading-2.0','reading-2.2'),
                ('"reading20"','"reading22"'),
                ('let r=Reader20.read(o.text,{id:o.id,revision:o.revision});',
                 'let r=Semantic22.apply(Reader20.read(o.text,{id:o.id,revision:o.revision}));')]:
    assert old in src
    src=src.replace(old,new)
(root/'viewer/saved.js').write_text(src,encoding='utf8',newline='\n')
