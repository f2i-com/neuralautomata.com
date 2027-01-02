"""Rebuild the offline Language NCA 2.8 research archive without touching the source tree."""
from io import BytesIO
import hashlib
from pathlib import Path
import sys
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

root=Path(__file__).resolve().parents[1]/'experiments/language-nca-2.8'
manifest=root/'checksums.sha256'
files={}
for line in manifest.read_text('utf8').splitlines():
    digest,name=line.split('  ',1)
    path=(root/name).resolve()
    if not path.is_relative_to(root) or name!=path.relative_to(root).as_posix() or name in files or 'runs' in path.parts:
        raise ValueError('Invalid archive entry '+name)
    data=path.read_bytes()
    if digest!=hashlib.sha256(data).hexdigest():
        raise ValueError('Frozen file changed '+name)
    files[name]=data
files[manifest.name]=manifest.read_bytes()
out=BytesIO()
with ZipFile(out,'w',compression=ZIP_DEFLATED) as archive:
    for name,data in files.items():
        entry=ZipInfo('Language-NCA-2.8/'+name,(2027,1,2,0,0,0))
        entry.create_system=3
        entry.external_attr=0o100644<<16
        archive.writestr(entry,data,compress_type=ZIP_DEFLATED,compresslevel=9)
sys.stdout.buffer.write(out.getvalue())
