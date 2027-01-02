"""Build the public 2.2 package from the frozen manifest, without private review keys."""
import hashlib
from io import BytesIO
from pathlib import Path
import sys
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1] / 'experiments/language-nca-2.2'
manifest = root / 'checksums.sha256'
files = {}
lines = []
for line in manifest.read_text(encoding='utf8').splitlines():
    digest, name = line.split('  ', 1)
    if name == 'review/coordinator-key.json':
        continue
    path = (root / name).resolve()
    if not path.is_relative_to(root) or name != path.relative_to(root).as_posix() or name in files or 'runs' in path.parts or 'coordinator-key' in name:
        raise ValueError('Private or invalid archive entry ' + name)
    data = path.read_bytes()
    if digest != hashlib.sha256(data).hexdigest():
        raise ValueError('Frozen file changed ' + name)
    files[name] = data
    lines.append(line)
files[manifest.name] = ('\n'.join(lines)+'\n').encode('utf8')
# Preserve the local packer's timestamps, directory layout and compression.
out = BytesIO()
with ZipFile(out, 'w') as z:
    for name, data in sorted(files.items()):
        entry = ZipInfo('language-nca-2.2/' + name, (2027, 1, 2, 0, 0, 0))
        entry.create_system = 3
        entry.external_attr = 0o100644 << 16
        z.writestr(entry, data, compress_type=ZIP_DEFLATED, compresslevel=8)
sys.stdout.buffer.write(out.getvalue())
