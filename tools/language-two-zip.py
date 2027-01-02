"""Recreate the portable 2.0 release from its verified public files, without training data."""
from hashlib import sha256
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

root = Path(__file__).resolve().parents[1] / 'experiments/language-nca-2.0'
sys.path.insert(0, str(root))
from reading.bundle import save

manifest = root / 'checksums.sha256'
files = []
for line in manifest.read_text(encoding='utf8').splitlines():
    digest, name = line.split('  ', 1)
    path = (root / name).resolve()
    if not path.is_relative_to(root) or 'runs' in path.parts or 'coordinator-key' in name:
        raise ValueError('Private or invalid archive entry ' + name)
    if digest != sha256(path.read_bytes()).hexdigest():
        raise ValueError('Frozen file changed ' + name)
    files.append((name, path))

# Use the original packer, including its frozen timestamps and entry order.
with TemporaryDirectory() as temp:
    out = Path(temp) / 'release'
    from contextlib import redirect_stdout
    with redirect_stdout(sys.stderr):
        save(str(out), [*files, (manifest.name, manifest)])
    sys.stdout.buffer.write(out.with_suffix('.zip').read_bytes())
