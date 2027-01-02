"""Build deterministic cross-platform offline research ZIPs for Language NCA 2.10+ labs."""
from io import BytesIO
from pathlib import Path
import re
import sys
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

if len(sys.argv) != 2 or not re.fullmatch(r'2\.\d+', sys.argv[1]):
    raise SystemExit('Usage: language-lab-zip.py <version> (e.g. 2.10)')

version = sys.argv[1]
root = Path(__file__).resolve().parents[1] / f'experiments/language-nca-{version}'
if not root.is_dir():
    raise FileNotFoundError(f'Missing lab directory: {root}')

SKIP_DIRS = {'runs', '__pycache__'}
SKIP_NAMES = {'.DS_Store', '.gitignore'}
SKIP_SUFFIXES = {'.pyc', '.tmp'}

entries = []
for path in root.rglob('*'):
    rel = path.relative_to(root)
    if any(part in SKIP_DIRS for part in rel.parts):
        continue
    if path.is_symlink():
        raise ValueError(f'Symlink not allowed in archive: {rel.as_posix()}')
    if not path.is_file():
        continue
    if path.name in SKIP_NAMES or path.suffix in SKIP_SUFFIXES:
        continue
    resolved = path.resolve()
    if not resolved.is_relative_to(root.resolve()):
        raise ValueError(f'Path escapes lab root: {rel.as_posix()}')
    entries.append((rel.as_posix(), path))

entries.sort(key=lambda item: item[0])
if not entries:
    raise RuntimeError(f'No archivable files found in {root}')

out = BytesIO()
with ZipFile(out, 'w', compression=ZIP_DEFLATED) as archive:
    for rel_posix, path in entries:
        info = ZipInfo(f'Language-NCA-{version}/{rel_posix}', (2027, 1, 2, 0, 0, 0))
        info.create_system = 3
        info.external_attr = 0o100644 << 16
        archive.writestr(info, path.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=9)

sys.stdout.buffer.write(out.getvalue())
